import itertools

import pytest

from apps.orders.models import Order, OrderHistory, OrderStatus
from apps.orders.state import ALLOWED_TRANSITIONS

from .conftest import make_order, make_product

S = OrderStatus
ACTION_URL = {
    S.CONFIRMED: "confirm",
    S.SHIPPED: "ship",
    S.DELIVERED: "deliver",
    S.CANCELLED: "cancel",
}


def act(client, order, target):
    return client.post(f"/api/orders/{order.pk}/{ACTION_URL[target]}/")


def stock(product) -> int:
    product.refresh_from_db()
    return product.stock_quantity


# Every (from, to) pair reachable through an action endpoint that is neither
# allowed nor an idempotent repeat. DRAFT is never a target (no endpoint),
# which also covers "CANCELLED to DRAFT".
INVALID_TRANSITIONS = [
    (src, dst)
    for src, dst in itertools.product(S, ACTION_URL)
    if src != dst and dst not in ALLOWED_TRANSITIONS[src]
]


@pytest.mark.django_db
class TestConfirmation:
    def test_confirm_deducts_stock_exactly_once(self, admin_client, admin_user):
        p1, p2 = make_product(stock_quantity=10), make_product(stock_quantity=7)
        order = make_order(admin_user, lines=[(p1, 4), (p2, 7)])

        first = act(admin_client, order, S.CONFIRMED)
        assert first.status_code == 200
        assert first.data["status"] == "CONFIRMED"
        assert first["X-Idempotent-Replay"] == "false"
        assert (stock(p1), stock(p2)) == (6, 0)

        repeat = act(admin_client, order, S.CONFIRMED)
        assert repeat.status_code == 200
        assert repeat.data["status"] == "CONFIRMED"
        assert repeat["X-Idempotent-Replay"] == "true"
        assert (stock(p1), stock(p2)) == (6, 0)
        assert order.history.filter(action="confirmed").count() == 1

    def test_insufficient_stock_names_every_short_product_and_changes_nothing(self, admin_client, admin_user):
        ok = make_product(sku="OK-1", stock_quantity=50)
        short_a = make_product(sku="AB-100", stock_quantity=10)
        short_b = make_product(sku="CD-200", stock_quantity=0)
        order = make_order(admin_user, lines=[(ok, 5), (short_a, 15), (short_b, 1)])

        res = act(admin_client, order, S.CONFIRMED)

        assert res.status_code == 409
        assert res.data["code"] == "insufficient_stock"
        assert "AB-100" in res.data["message"] and "CD-200" in res.data["message"]
        details = {d["product"]: (d["requested"], d["available"]) for d in res.data["details"]}
        assert details == {"AB-100": (15, 10), "CD-200": (1, 0)}
        # Whole confirmation rejected: nothing deducted, status and history untouched.
        assert (stock(ok), stock(short_a), stock(short_b)) == (50, 10, 0)
        order.refresh_from_db()
        assert order.status == S.DRAFT
        assert not order.history.filter(action="confirmed").exists()

    def test_confirm_rejects_product_deactivated_after_drafting(self, admin_client, admin_user):
        product = make_product(stock_quantity=10)
        order = make_order(admin_user, lines=[(product, 1)])
        product.is_active = False
        product.save()
        res = act(admin_client, order, S.CONFIRMED)
        assert res.status_code == 400
        assert res.data["code"] == "inactive_product"
        assert stock(product) == 10


@pytest.mark.django_db
class TestCancellation:
    def test_cancel_confirmed_restores_stock_once(self, admin_client, admin_user):
        product = make_product(stock_quantity=10)
        order = make_order(admin_user, lines=[(product, 4)])
        act(admin_client, order, S.CONFIRMED)
        assert stock(product) == 6

        assert act(admin_client, order, S.CANCELLED).status_code == 200
        assert stock(product) == 10

        repeat = act(admin_client, order, S.CANCELLED)
        assert repeat.status_code == 200
        assert repeat["X-Idempotent-Replay"] == "true"
        assert stock(product) == 10
        assert order.history.filter(action="cancelled").count() == 1

    def test_cancel_draft_does_not_touch_stock(self, admin_client, admin_user):
        product = make_product(stock_quantity=10)
        order = make_order(admin_user, lines=[(product, 4)])
        assert act(admin_client, order, S.CANCELLED).status_code == 200
        assert stock(product) == 10

    def test_cannot_cancel_after_shipping(self, admin_client, admin_user):
        product = make_product(stock_quantity=10)
        order = make_order(admin_user, lines=[(product, 4)])
        act(admin_client, order, S.CONFIRMED)
        act(admin_client, order, S.SHIPPED)
        res = act(admin_client, order, S.CANCELLED)
        assert res.status_code == 409
        assert res.data["code"] == "invalid_status_transition"
        assert stock(product) == 6


@pytest.mark.django_db
class TestTransitions:
    def test_full_happy_path(self, admin_client, admin_user):
        order = make_order(admin_user)
        for target in (S.CONFIRMED, S.SHIPPED, S.DELIVERED):
            res = act(admin_client, order, target)
            assert res.status_code == 200, res.data
            assert res.data["status"] == target
        assert res.data["allowed_transitions"] == []
        actions = list(order.history.values_list("action", "from_status", "to_status"))
        assert actions == [
            ("created", None, "DRAFT"),
            ("confirmed", "DRAFT", "CONFIRMED"),
            ("shipped", "CONFIRMED", "SHIPPED"),
            ("delivered", "SHIPPED", "DELIVERED"),
        ]

    @pytest.mark.parametrize(
        "current, target", INVALID_TRANSITIONS, ids=[f"{a}->{b}" for a, b in INVALID_TRANSITIONS]
    )
    def test_invalid_transition_rejected(self, admin_client, admin_user, current, target):
        product = make_product(stock_quantity=10)
        order = make_order(admin_user, lines=[(product, 2)])
        Order.objects.filter(pk=order.pk).update(status=current)
        history_before = order.history.count()

        res = act(admin_client, order, target)

        assert res.status_code == 409
        assert res.data["code"] == "invalid_status_transition"
        assert current in res.data["message"] and target in res.data["message"]
        assert res.data["details"]["from"] == current
        order.refresh_from_db()
        assert order.status == current
        assert stock(product) == 10
        assert order.history.count() == history_before

    def test_brief_examples_are_covered(self):
        for pair in [(S.DRAFT, S.DELIVERED), (S.SHIPPED, S.CONFIRMED), (S.DELIVERED, S.CONFIRMED)]:
            assert pair in INVALID_TRANSITIONS
        # CANCELLED -> DRAFT: DRAFT is not reachable from any status.
        assert all(S.DRAFT not in targets for targets in ALLOWED_TRANSITIONS.values())


@pytest.mark.django_db
class TestAuditHistory:
    def test_only_real_changes_are_recorded(self, admin_client, admin_user):
        product = make_product(stock_quantity=1)
        order = make_order(admin_user, lines=[(product, 5)])  # more than available

        act(admin_client, order, S.CONFIRMED)  # rejected: insufficient stock
        act(admin_client, order, S.DELIVERED)  # rejected: invalid transition
        assert list(order.history.values_list("action", flat=True)) == ["created"]

        act(admin_client, order, S.CANCELLED)  # real change
        act(admin_client, order, S.CANCELLED)  # repeat
        entries = list(order.history.values_list("action", "from_status", "to_status", "performed_by"))
        assert entries == [
            ("created", None, "DRAFT", admin_user.pk),
            ("cancelled", "DRAFT", "CANCELLED", admin_user.pk),
        ]

    def test_history_endpoint_is_read_only(self, admin_client, admin_user):
        order = make_order(admin_user)
        url = f"/api/orders/{order.pk}/history/"
        res = admin_client.get(url)
        assert res.status_code == 200
        assert res.data[0]["action"] == "created"
        assert res.data[0]["performed_by"]["username"] == "admin"
        assert admin_client.post(url, {}).status_code == 405
        assert admin_client.delete(url).status_code == 405

    def test_history_rows_are_append_only(self, admin_user):
        order = make_order(admin_user)
        entry = order.history.get()
        with pytest.raises(TypeError):
            entry.save()
        with pytest.raises(TypeError):
            entry.delete()
        with pytest.raises(TypeError):
            OrderHistory.objects.filter(pk=entry.pk).update(action="x")
