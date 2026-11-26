"""Order lifecycle state machine (section 5.4 of the brief)."""

from .models import OrderAction, OrderStatus

S = OrderStatus

ALLOWED_TRANSITIONS: dict[str, frozenset[str]] = {
    S.DRAFT: frozenset({S.CONFIRMED, S.CANCELLED}),
    S.CONFIRMED: frozenset({S.SHIPPED, S.CANCELLED}),
    S.SHIPPED: frozenset({S.DELIVERED}),
    S.DELIVERED: frozenset(),
    S.CANCELLED: frozenset(),
}

# History action recorded when an order enters a status.
ACTION_FOR_STATUS: dict[str, str] = {
    S.CONFIRMED: OrderAction.CONFIRMED,
    S.SHIPPED: OrderAction.SHIPPED,
    S.DELIVERED: OrderAction.DELIVERED,
    S.CANCELLED: OrderAction.CANCELLED,
}

EDITABLE_STATUSES = frozenset({S.DRAFT})


def can_transition(current: str, target: str) -> bool:
    return target in ALLOWED_TRANSITIONS.get(current, frozenset())


def allowed_targets(current: str) -> list[str]:
    # Stable order following the natural lifecycle.
    order = [S.CONFIRMED, S.SHIPPED, S.DELIVERED, S.CANCELLED]
    targets = ALLOWED_TRANSITIONS.get(current, frozenset())
    return [str(s) for s in order if s in targets]
