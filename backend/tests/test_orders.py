from datetime import date, timedelta
from decimal import Decimal

import pytest

from apps.orders.models import Order, OrderHistory, OrderStatus

from .conftest import make_customer, make_order, make_product

URL = "/api/orders/"


@pytest.mark.django_db
class TestOrderCreation:
    def test_create_with_nested_items_snapshots_prices_and_computes_totals(self, sales_client, sales_user):
        customer = make_customer()
        p1 = make_product(unit_price=Decimal("12.50"))
        p2 = make_product(unit_price=Decimal("3.99"))
        res = sales_client.post(
            URL,
            {"customer": customer.pk, "items": [{"product": p1.pk, "quantity": 3}, {"product": p2.pk, "quantity": 1}]},
            format="json",
        )
        assert res.status_code == 201, res.data
        assert res.data["status"] == "DRAFT"
        assert res.data["order_number"].startswith(f"ORD-{date.today().year}-")
        assert res.data["created_by"]["id"] == sales_user.pk
        lines = {i["product"]: i for i in res.data["items"]}
        assert lines[p1.pk]["unit_price"] == "12.50"
        assert lines[p1.pk]["line_total"] == "37.50"
        assert lines[p2.pk]["line_total"] == "3.99"
        assert res.data["total_amount"] == "41.49"

    def test_order_number_format(self, sales_user):
        order = make_order(sales_user)
        assert order.order_number == f"ORD-{date.today().year}-{order.pk:06d}"

    def test_unit_price_not_affected_by_later_price_change(self, sales_client, admin_client):
        product = make_product(unit_price=Decimal("10.00"))
        res = sales_client.post(
            URL, {"customer": make_customer().pk, "items": [{"product": product.pk, "quantity": 2}]}, format="json"
        )
        admin_client.patch(f"/api/products/{product.pk}/", {"unit_price": "99.00"}, format="json")
        detail = sales_client.get(f"{URL}{res.data['id']}/").data
        assert detail["items"][0]["unit_price"] == "10.00"
        assert detail["total_amount"] == "20.00"

    def test_client_supplied_totals_and_system_fields_are_ignored(self, sales_client, other_sales_user):
        product = make_product(unit_price=Decimal("5.00"))
        res = sales_client.post(
            URL,
            {
                "customer": make_customer().pk,
                "total_amount": "0.01",
                "status": "DELIVERED",
                "order_number": "HACK-1",
                "created_by": other_sales_user.pk,
                "items": [{"product": product.pk, "quantity": 4, "unit_price": "0.01", "line_total": "0.01"}],
            },
            format="json",
        )
        assert res.status_code == 201
        assert res.data["total_amount"] == "20.00"
        assert res.data["items"][0]["unit_price"] == "5.00"
        assert res.data["items"][0]["line_total"] == "20.00"
        assert res.data["status"] == "DRAFT"
        assert res.data["order_number"] != "HACK-1"
        assert res.data["created_by"]["username"] == "sales"

    def test_creation_writes_one_history_row(self, sales_client):
        product = make_product()
        res = sales_client.post(URL, {"customer": make_customer().pk, "items": [{"product": product.pk, "quantity": 1}]}, format="json")
        history = OrderHistory.objects.filter(order_id=res.data["id"])
        assert [(h.action, h.from_status, h.to_status) for h in history] == [("created", None, "DRAFT")]

    @pytest.mark.parametrize(
        "items, field_hint",
        [
            ([], "items"),
            ([{"product": "PRODUCT", "quantity": 0}], "items"),
            ([{"product": "PRODUCT", "quantity": -2}], "items"),
            ([{"product": "PRODUCT", "quantity": 1.5}], "items"),
            ([{"product": 999999, "quantity": 1}], "items"),
            ([{"product": "PRODUCT", "quantity": 1}, {"product": "PRODUCT", "quantity": 2}], "items"),
        ],
        ids=["empty", "zero-qty", "negative-qty", "fractional-qty", "unknown-product", "duplicate-product"],
    )
    def test_invalid_items_rejected(self, sales_client, items, field_hint):
        product = make_product()
        items = [{**i, "product": product.pk if i["product"] == "PRODUCT" else i["product"]} for i in items]
        res = sales_client.post(URL, {"customer": make_customer().pk, "items": items}, format="json")
        assert res.status_code == 400
        assert res.data["code"] == "validation_error"
        assert field_hint in res.data["details"]
        assert not Order.objects.exists()

    def test_duplicate_product_message(self, sales_client):
        product = make_product(sku="DUP-1")
        res = sales_client.post(
            URL,
            {"customer": make_customer().pk, "items": [{"product": product.pk, "quantity": 1}, {"product": product.pk, "quantity": 1}]},
            format="json",
        )
        assert "only once" in res.data["message"] and "DUP-1" in res.data["message"]

    @pytest.mark.parametrize("customer", [None, 999999, "abc"])
    def test_invalid_or_unknown_customer(self, sales_client, customer):
        body = {"items": [{"product": make_product().pk, "quantity": 1}]}
        if customer is not None:
            body["customer"] = customer
        res = sales_client.post(URL, body, format="json")
        assert res.status_code == 400
        assert "customer" in res.data["details"]

    def test_inactive_customer_rejected(self, sales_client):
        customer = make_customer(is_active=False)
        res = sales_client.post(URL, {"customer": customer.pk, "items": [{"product": make_product().pk, "quantity": 1}]}, format="json")
        assert res.status_code == 400
        assert res.data["code"] == "inactive_customer"
        assert not Order.objects.exists()

    def test_inactive_product_rejected(self, sales_client):
        product = make_product(is_active=False, sku="OLD-1")
        res = sales_client.post(URL, {"customer": make_customer().pk, "items": [{"product": product.pk, "quantity": 1}]}, format="json")
        assert res.status_code == 400
        assert res.data["code"] == "inactive_product"
        assert "OLD-1" in res.data["message"]


@pytest.mark.django_db
class TestDraftEditing:
    def test_edit_draft_keeps_existing_snapshot_and_prices_new_lines(self, sales_client, sales_user):
        kept = make_product(unit_price=Decimal("10.00"))
        removed = make_product()
        order = make_order(sales_user, lines=[(kept, 1), (removed, 1)])
        kept.unit_price = Decimal("50.00")
        kept.save()
        added = make_product(unit_price=Decimal("2.00"))

        res = sales_client.patch(
            f"{URL}{order.pk}/",
            {"items": [{"product": kept.pk, "quantity": 3}, {"product": added.pk, "quantity": 5}]},
            format="json",
        )
        assert res.status_code == 200, res.data
        lines = {i["product"]: i for i in res.data["items"]}
        assert set(lines) == {kept.pk, added.pk}
        assert lines[kept.pk]["unit_price"] == "10.00"
        assert lines[added.pk]["unit_price"] == "2.00"
        assert res.data["total_amount"] == "40.00"
        assert order.history.filter(action="updated").count() == 1

    def test_noop_edit_writes_no_history(self, sales_client, sales_user):
        product = make_product()
        order = make_order(sales_user, lines=[(product, 2)])
        res = sales_client.patch(f"{URL}{order.pk}/", {"items": [{"product": product.pk, "quantity": 2}]}, format="json")
        assert res.status_code == 200
        assert not order.history.filter(action="updated").exists()

    def test_change_customer_on_draft(self, sales_client, sales_user):
        order = make_order(sales_user)
        new_customer = make_customer()
        res = sales_client.patch(f"{URL}{order.pk}/", {"customer": new_customer.pk}, format="json")
        assert res.status_code == 200
        assert res.data["customer"]["id"] == new_customer.pk

    def test_cannot_add_inactive_product_to_draft(self, sales_client, sales_user):
        order = make_order(sales_user)
        inactive = make_product(is_active=False)
        res = sales_client.patch(f"{URL}{order.pk}/", {"items": [{"product": inactive.pk, "quantity": 1}]}, format="json")
        assert res.status_code == 400
        assert res.data["code"] == "inactive_product"

    @pytest.mark.parametrize("status", [s for s in OrderStatus if s != OrderStatus.DRAFT])
    @pytest.mark.parametrize("change", ["items", "customer"])
    def test_non_draft_order_is_frozen(self, sales_client, sales_user, status, change):
        product = make_product()
        order = make_order(sales_user, lines=[(product, 1)])
        Order.objects.filter(pk=order.pk).update(status=status)
        body = (
            {"items": [{"product": product.pk, "quantity": 5}]}
            if change == "items"
            else {"customer": make_customer().pk}
        )
        res = sales_client.patch(f"{URL}{order.pk}/", body, format="json")
        assert res.status_code == 409
        assert res.data["code"] == "order_not_editable"
        order.refresh_from_db()
        assert order.items.get().quantity == 1
        assert order.history.count() == 1  # only "created"


@pytest.mark.django_db
class TestOrderQueries:
    def test_sales_user_sees_only_own_orders(self, client_for, sales_user, other_sales_user):
        own = make_order(sales_user)
        other = make_order(other_sales_user)
        client = client_for(sales_user)
        ids = {o["id"] for o in client.get(URL).data["results"]}
        assert ids == {own.pk}
        assert client.get(f"{URL}{other.pk}/").status_code == 404
        assert client.post(f"{URL}{other.pk}/cancel/").status_code == 404

    def test_admin_and_inventory_see_all(self, client_for, admin_user, inventory_user, sales_user, other_sales_user):
        make_order(sales_user)
        make_order(other_sales_user)
        for user in (admin_user, inventory_user):
            assert client_for(user).get(URL).data["count"] == 2

    def test_search_and_filters_combine(self, admin_client, sales_user):
        acme = make_customer(name="Acme Corp", email="buy@acme.test")
        other = make_customer(name="Zeta Ltd", email="z@zeta.test")
        widget, gadget = make_product(), make_product()
        target = make_order(sales_user, customer=acme, lines=[(widget, 1)])
        make_order(sales_user, customer=acme, lines=[(gadget, 1)])  # wrong product
        make_order(sales_user, customer=other, lines=[(widget, 1)])  # wrong customer
        old = make_order(sales_user, customer=acme, lines=[(widget, 1)])
        Order.objects.filter(pk=old.pk).update(order_date=date.today() - timedelta(days=30))
        confirmed = make_order(sales_user, customer=acme, lines=[(widget, 1)])
        Order.objects.filter(pk=confirmed.pk).update(status=OrderStatus.CONFIRMED)

        res = admin_client.get(
            URL,
            {
                "search": "acme.test",
                "status": "DRAFT",
                "customer": acme.pk,
                "product": widget.pk,
                "date_from": (date.today() - timedelta(days=1)).isoformat(),
                "date_to": date.today().isoformat(),
            },
        )
        assert [o["id"] for o in res.data["results"]] == [target.pk]

    def test_search_by_order_number(self, admin_client, sales_user):
        order = make_order(sales_user)
        make_order(sales_user)
        res = admin_client.get(URL, {"search": order.order_number})
        assert [o["id"] for o in res.data["results"]] == [order.pk]

    def test_list_has_no_n_plus_one(self, admin_client, sales_user, django_assert_max_num_queries):
        for _ in range(10):
            make_order(sales_user, lines=[(make_product(), 1), (make_product(), 2)])
        with django_assert_max_num_queries(4):
            res = admin_client.get(URL)
        assert res.data["count"] == 10
        assert res.data["results"][0]["item_count"] == 2

    def test_detail_has_no_n_plus_one(self, admin_client, sales_user, django_assert_max_num_queries):
        order = make_order(sales_user, lines=[(make_product(), 1) for _ in range(8)])
        with django_assert_max_num_queries(4):
            admin_client.get(f"{URL}{order.pk}/")
