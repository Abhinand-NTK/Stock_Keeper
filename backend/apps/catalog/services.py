"""Stock operations. Every function here runs inside a database transaction."""

from django.db import transaction

from apps.common.exceptions import InvalidStockAdjustment

from .models import Product, StockAdjustment


@transaction.atomic
def adjust_stock(*, product_id: int, change: int, reason: str, user) -> StockAdjustment:
    """Apply a signed manual adjustment to one product's stock.

    The product row is locked with SELECT ... FOR UPDATE, so the quantity read
    here cannot be changed by a concurrent confirmation or adjustment before we
    write it back; the negative-stock check is therefore race-free.
    """
    product = Product.objects.select_for_update().get(pk=product_id)
    previous = product.stock_quantity
    new_quantity = previous + change
    if new_quantity < 0:
        raise InvalidStockAdjustment(
            f"Adjustment of {change} would make stock of {product.sku} negative "
            f"(currently {previous}).",
            code="negative_stock",
            details={"product": product.sku, "available": previous, "change": change},
        )
    product.stock_quantity = new_quantity
    product.save(update_fields=["stock_quantity", "updated_at"])
    return StockAdjustment.objects.create(
        product=product,
        previous_quantity=previous,
        change_quantity=change,
        new_quantity=new_quantity,
        reason=reason,
        changed_by=user,
    )


@transaction.atomic
def create_product(*, data: dict, user) -> Product:
    """Create a product; opening stock is recorded in the adjustment ledger."""
    opening_stock = data.pop("stock_quantity", 0) or 0
    product = Product.objects.create(stock_quantity=0, **data)
    if opening_stock:
        adjust_stock(product_id=product.pk, change=opening_stock, reason="Opening stock", user=user)
        product.refresh_from_db()
    return product


def set_active(*, product: Product, active: bool) -> Product:
    if product.is_active != active:
        product.is_active = active
        product.save(update_fields=["is_active", "updated_at"])
    return product
