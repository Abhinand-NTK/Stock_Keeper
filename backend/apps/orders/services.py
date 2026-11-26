"""
Order use-cases. All state-changing functions run in a single database
transaction: if any step raises, nothing is saved.

Locking protocol (identical for every operation, which prevents deadlocks):

1. Lock the order row (SELECT ... FOR UPDATE) and *then* read its status.
   A second request for the same order blocks here until the first commits,
   then sees the new status - so two simultaneous confirms cannot both deduct.
2. Lock the order's product rows in ascending primary-key order.
   Two orders sharing products always acquire locks in the same sequence.
3. Validate against the locked (current) quantities, write, append history.

On PostgreSQL these are real row locks. On SQLite ``select_for_update`` is a
no-op, but the connection runs every transaction with BEGIN IMMEDIATE (see
settings), which serialises all writers on the database lock instead.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable

from django.db import transaction
from django.utils import timezone

from apps.catalog.models import Product
from apps.common.exceptions import (
    InactiveEntity,
    InsufficientStock,
    InvalidStatusTransition,
    OrderNotEditable,
)
from apps.customers.models import Customer

from .models import Order, OrderAction, OrderHistory, OrderItem, OrderStatus
from .state import ACTION_FOR_STATUS, EDITABLE_STATUSES, allowed_targets, can_transition


@dataclass(frozen=True)
class ItemInput:
    product: Product
    quantity: int


@dataclass(frozen=True)
class TransitionResult:
    order: Order
    changed: bool  # False when the request was an idempotent repeat


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _ensure_customer_active(customer: Customer) -> None:
    if not customer.is_active:
        raise InactiveEntity(
            f"Customer '{customer.name}' is inactive and cannot be used for an order.",
            code="inactive_customer",
            details={"customer": customer.pk},
        )


def _ensure_products_active(products: Iterable[Product]) -> None:
    inactive = [p for p in products if not p.is_active]
    if inactive:
        skus = ", ".join(p.sku for p in inactive)
        raise InactiveEntity(
            f"Inactive products cannot be added to an order: {skus}.",
            code="inactive_product",
            details=[{"product": p.sku, "product_id": p.pk} for p in inactive],
        )


def _lock_order(order_id: int) -> Order:
    # No select_related here: PostgreSQL refuses FOR UPDATE on the nullable
    # side of an outer join, and we only need the order row itself.
    return Order.objects.select_for_update().get(pk=order_id)


def _lock_products(product_ids: Iterable[int]) -> dict[int, Product]:
    ids = sorted(set(product_ids))
    locked = Product.objects.select_for_update().filter(pk__in=ids).order_by("pk")
    return {p.pk: p for p in locked}


def _record(order: Order, action: str, from_status: str | None, user, note: str = "") -> None:
    OrderHistory.objects.create(
        order=order,
        action=action,
        from_status=from_status,
        to_status=order.status,
        performed_by=user,
        note=note,
    )


def _recalculate_total(order: Order) -> None:
    order.total_amount = sum(
        (item.line_total for item in order.items.all()), start=Decimal("0.00")
    )


def _new_item(order: Order, product: Product, quantity: int) -> OrderItem:
    # Price snapshot: later product price changes never touch this line.
    unit_price = product.unit_price
    return OrderItem(
        order=order,
        product=product,
        quantity=quantity,
        unit_price=unit_price,
        line_total=unit_price * quantity,
    )


# ---------------------------------------------------------------------------
# Draft creation and editing
# ---------------------------------------------------------------------------


@transaction.atomic
def create_order(*, customer: Customer, items: list[ItemInput], user) -> Order:
    _ensure_customer_active(customer)
    _ensure_products_active(item.product for item in items)

    order = Order.objects.create(customer=customer, created_by=user, status=OrderStatus.DRAFT)
    OrderItem.objects.bulk_create(_new_item(order, i.product, i.quantity) for i in items)

    order.order_number = f"ORD-{timezone.localdate().year}-{order.pk:06d}"
    _recalculate_total(order)
    order.save(update_fields=["order_number", "total_amount", "updated_at"])
    _record(order, OrderAction.CREATED, None, user)
    return order


@transaction.atomic
def update_draft_order(
    *, order_id: int, user, customer: Customer | None = None, items: list[ItemInput] | None = None
) -> Order:
    """Edit customer and/or replace the item list of a DRAFT order.

    Lines for products that stay in the order keep their original price
    snapshot; only newly added products take the current catalogue price.
    """
    order = _lock_order(order_id)
    if order.status not in EDITABLE_STATUSES:
        raise OrderNotEditable(
            f"Order {order.order_number} is {order.status}; only DRAFT orders can be modified.",
            details={"status": order.status},
        )

    changes: list[str] = []

    if customer is not None and customer.pk != order.customer_id:
        _ensure_customer_active(customer)
        order.customer = customer
        changes.append("customer")

    if items is not None:
        existing = {item.product_id: item for item in order.items.all()}
        wanted = {i.product.pk: i for i in items}

        added = [wanted[pid].product for pid in wanted.keys() - existing.keys()]
        _ensure_products_active(added)

        removed_ids = [existing[pid].pk for pid in existing.keys() - wanted.keys()]
        if removed_ids:
            OrderItem.objects.filter(pk__in=removed_ids).delete()

        for pid in existing.keys() & wanted.keys():
            line, quantity = existing[pid], wanted[pid].quantity
            if line.quantity != quantity:
                line.quantity = quantity
                line.line_total = line.unit_price * quantity
                line.save(update_fields=["quantity", "line_total"])
                changes.append("items")

        if added:
            OrderItem.objects.bulk_create(_new_item(order, p, wanted[p.pk].quantity) for p in added)
        if added or removed_ids:
            changes.append("items")

    if changes:
        _recalculate_total(order)
        order.save()
        _record(order, OrderAction.UPDATED, order.status, user, note=", ".join(sorted(set(changes))))
    return order


# ---------------------------------------------------------------------------
# Status transitions
# ---------------------------------------------------------------------------


def _reserve_stock(order: Order) -> None:
    items = list(order.items.all())
    products = _lock_products(item.product_id for item in items)

    _ensure_products_active(products.values())

    shortages = [
        {
            "product": products[item.product_id].sku,
            "product_id": item.product_id,
            "name": products[item.product_id].name,
            "requested": item.quantity,
            "available": products[item.product_id].stock_quantity,
        }
        for item in items
        if products[item.product_id].stock_quantity < item.quantity
    ]
    if shortages:
        raise InsufficientStock(
            "Not enough stock to confirm the order: "
            + ", ".join(
                f"{s['product']} (requested {s['requested']}, available {s['available']})"
                for s in shortages
            )
            + ".",
            details=shortages,
        )

    for item in items:
        product = products[item.product_id]
        product.stock_quantity -= item.quantity
        product.save(update_fields=["stock_quantity", "updated_at"])


def _release_stock(order: Order) -> None:
    items = list(order.items.all())
    products = _lock_products(item.product_id for item in items)
    for item in items:
        product = products[item.product_id]
        product.stock_quantity += item.quantity
        product.save(update_fields=["stock_quantity", "updated_at"])


@transaction.atomic
def change_status(*, order_id: int, target: str, user) -> TransitionResult:
    order = _lock_order(order_id)  # status is (re-)read *after* the lock

    if order.status == target:
        # Idempotent repeat: success, but no stock movement and no audit row.
        return TransitionResult(order=order, changed=False)

    if not can_transition(order.status, target):
        allowed = allowed_targets(order.status)
        raise InvalidStatusTransition(
            f"Cannot change order {order.order_number} from {order.status} to {target}. "
            + (f"Allowed next status: {', '.join(allowed)}." if allowed else
               f"{order.status} is a final status."),
            details={"from": order.status, "to": target, "allowed": allowed},
        )

    previous = order.status
    if target == OrderStatus.CONFIRMED:
        _reserve_stock(order)
    elif target == OrderStatus.CANCELLED and previous == OrderStatus.CONFIRMED:
        _release_stock(order)

    order.status = target
    order.save(update_fields=["status", "updated_at"])
    _record(order, ACTION_FOR_STATUS[target], previous, user)
    return TransitionResult(order=order, changed=True)


def confirm_order(*, order_id: int, user) -> TransitionResult:
    return change_status(order_id=order_id, target=OrderStatus.CONFIRMED, user=user)


def ship_order(*, order_id: int, user) -> TransitionResult:
    return change_status(order_id=order_id, target=OrderStatus.SHIPPED, user=user)


def deliver_order(*, order_id: int, user) -> TransitionResult:
    return change_status(order_id=order_id, target=OrderStatus.DELIVERED, user=user)


def cancel_order(*, order_id: int, user) -> TransitionResult:
    return change_status(order_id=order_id, target=OrderStatus.CANCELLED, user=user)
