"""
Single source of truth for roles and what each role may do.

Roles are Django groups. Capabilities are coarse-grained permission names used
by the reusable permission classes in ``permissions.py`` and returned to the
frontend by ``/api/auth/me/`` so the UI can hide controls the user cannot use.
Row-level visibility (Sales users only see their own orders and only active
products) is expressed by the ``scope_*`` helpers below, so no view or
serializer ever checks a role directly.
"""

from __future__ import annotations

from enum import Enum

from django.db.models import QuerySet


class Role(str, Enum):
    ADMIN = "Admin"
    SALES = "Sales User"
    INVENTORY = "Inventory Manager"


class Cap(str, Enum):
    PRODUCT_VIEW = "product.view"
    PRODUCT_MANAGE = "product.manage"  # create / edit / deactivate
    STOCK_ADJUST = "stock.adjust"
    STOCK_VIEW = "stock.view"  # view the stock adjustment ledger
    CUSTOMER_MANAGE = "customer.manage"
    ORDER_VIEW = "order.view"
    ORDER_EDIT = "order.edit"  # create and edit DRAFT orders
    ORDER_CONFIRM = "order.confirm"
    ORDER_SHIP = "order.ship"
    ORDER_DELIVER = "order.deliver"
    ORDER_CANCEL = "order.cancel"


ALL_ROLES = frozenset(Role)

# Mirrors the capability table in the assessment brief (section 6).
CAPABILITIES: dict[Cap, frozenset[Role]] = {
    Cap.PRODUCT_VIEW: ALL_ROLES,
    Cap.PRODUCT_MANAGE: frozenset({Role.ADMIN}),
    Cap.STOCK_ADJUST: frozenset({Role.ADMIN, Role.INVENTORY}),
    Cap.STOCK_VIEW: frozenset({Role.ADMIN, Role.INVENTORY}),
    Cap.CUSTOMER_MANAGE: frozenset({Role.ADMIN, Role.SALES}),
    Cap.ORDER_VIEW: ALL_ROLES,
    Cap.ORDER_EDIT: frozenset({Role.ADMIN, Role.SALES}),
    Cap.ORDER_CONFIRM: frozenset({Role.ADMIN, Role.SALES}),
    Cap.ORDER_SHIP: frozenset({Role.ADMIN, Role.INVENTORY}),
    Cap.ORDER_DELIVER: frozenset({Role.ADMIN}),
    Cap.ORDER_CANCEL: frozenset({Role.ADMIN, Role.SALES}),
}

# Roles whose access to orders is limited to orders they created.
OWN_ORDERS_ONLY: frozenset[Role] = frozenset({Role.SALES})
# Roles that only see active products.
ACTIVE_PRODUCTS_ONLY: frozenset[Role] = frozenset({Role.SALES})

# Highest privilege first: a user in several groups gets the strongest role.
_PRECEDENCE = (Role.ADMIN, Role.INVENTORY, Role.SALES)


def get_role(user) -> Role | None:
    """Resolve the single effective role of a user (cached on the instance)."""
    if user is None or not user.is_authenticated:
        return None
    cached = getattr(user, "_cached_role", "__unset__")
    if cached != "__unset__":
        return cached
    if user.is_superuser:
        role: Role | None = Role.ADMIN
    else:
        names = set(user.groups.values_list("name", flat=True))
        role = next((r for r in _PRECEDENCE if r.value in names), None)
    user._cached_role = role
    return role


def has_capability(user, capability: Cap | str) -> bool:
    role = get_role(user)
    return role is not None and role in CAPABILITIES[Cap(capability)]


def capabilities_for(user) -> list[str]:
    role = get_role(user)
    return sorted(cap.value for cap, roles in CAPABILITIES.items() if role in roles)


def scope_orders(queryset: QuerySet, user) -> QuerySet:
    if get_role(user) in OWN_ORDERS_ONLY:
        return queryset.filter(created_by=user)
    return queryset


def scope_products(queryset: QuerySet, user) -> QuerySet:
    if get_role(user) in ACTIVE_PRODUCTS_ONLY:
        return queryset.filter(is_active=True)
    return queryset
