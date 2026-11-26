from decimal import Decimal

import pytest
from django.db import IntegrityError, transaction

from apps.catalog.models import Product, StockAdjustment

from .conftest import make_product

URL = "/api/products/"


def payload(**overrides):
    data = {
        "name": "Hex Bolt",
        "sku": "AB-100",
        "category": "Hardware",
        "unit_price": "12.50",
        "stock_quantity": 10,
        "reorder_level": 2,
    }
    data.update(overrides)
    return data


@pytest.mark.django_db
class TestProductValidation:
    def test_create_trims_whitespace_and_records_opening_stock(self, admin_client):
        res = admin_client.post(URL, payload(name="  Hex Bolt  ", sku="  AB-100 "), format="json")
        assert res.status_code == 201, res.data
        assert res.data["name"] == "Hex Bolt"
        assert res.data["sku"] == "AB-100"
        assert res.data["stock_quantity"] == 10
        adjustment = StockAdjustment.objects.get(product_id=res.data["id"])
        assert (adjustment.previous_quantity, adjustment.change_quantity, adjustment.new_quantity) == (0, 10, 10)

    def test_sku_uniqueness_is_case_insensitive(self, admin_client):
        assert admin_client.post(URL, payload(sku="ab-100"), format="json").status_code == 201
        res = admin_client.post(URL, payload(sku="AB-100"), format="json")
        assert res.status_code == 400
        assert res.data["code"] == "validation_error"
        assert "already exists" in res.data["message"]
        assert "sku" in res.data["details"]

    def test_sku_uniqueness_is_enforced_by_the_database(self, db):
        make_product(sku="xy-1")
        with pytest.raises(IntegrityError), transaction.atomic():
            make_product(sku="XY-1")

    def test_update_to_existing_sku_in_other_case_is_rejected(self, admin_client):
        make_product(sku="KEEP-1")
        other = make_product(sku="OTHER-1")
        res = admin_client.patch(f"{URL}{other.pk}/", {"sku": "keep-1"}, format="json")
        assert res.status_code == 400

    @pytest.mark.parametrize("price", ["0", "0.00", "-1", "12.345", "abc"])
    def test_invalid_price_rejected(self, admin_client, price):
        res = admin_client.post(URL, payload(unit_price=price), format="json")
        assert res.status_code == 400
        assert "unit_price" in res.data["details"]

    @pytest.mark.parametrize("field", ["stock_quantity", "reorder_level"])
    @pytest.mark.parametrize("value", [-1, "1.5", "x"])
    def test_negative_or_fractional_quantities_rejected(self, admin_client, field, value):
        res = admin_client.post(URL, payload(**{field: value}), format="json")
        assert res.status_code == 400
        assert field in res.data["details"]

    @pytest.mark.parametrize("field", ["name", "sku"])
    def test_blank_name_or_sku_rejected(self, admin_client, field):
        res = admin_client.post(URL, payload(**{field: "   "}), format="json")
        assert res.status_code == 400
        assert field in res.data["details"]

    def test_stock_cannot_be_edited_directly(self, admin_client):
        product = make_product(stock_quantity=5)
        res = admin_client.patch(f"{URL}{product.pk}/", {"stock_quantity": 50}, format="json")
        assert res.status_code == 400
        product.refresh_from_db()
        assert product.stock_quantity == 5

    def test_price_update(self, admin_client):
        product = make_product()
        res = admin_client.patch(f"{URL}{product.pk}/", {"unit_price": "15.99"}, format="json")
        assert res.status_code == 200
        product.refresh_from_db()
        assert product.unit_price == Decimal("15.99")


@pytest.mark.django_db
class TestProductLifecycleAndQueries:
    def test_deactivate_and_no_hard_delete(self, admin_client):
        product = make_product()
        res = admin_client.post(f"{URL}{product.pk}/deactivate/")
        assert res.status_code == 200
        assert res.data["is_active"] is False
        assert admin_client.delete(f"{URL}{product.pk}/").status_code == 405
        assert Product.objects.filter(pk=product.pk).exists()

    def test_is_active_not_writable_via_update(self, admin_client):
        product = make_product()
        admin_client.patch(f"{URL}{product.pk}/", {"is_active": False}, format="json")
        product.refresh_from_db()
        assert product.is_active is True

    def test_search_by_partial_name_or_sku_case_insensitive(self, admin_client):
        make_product(name="Copper Wire", sku="CW-1")
        make_product(name="Steel Beam", sku="SB-77")
        names = lambda res: {p["name"] for p in res.data["results"]}  # noqa: E731
        assert names(admin_client.get(URL, {"search": "copp"})) == {"Copper Wire"}
        assert names(admin_client.get(URL, {"search": "sb-7"})) == {"Steel Beam"}

    def test_filters_combine(self, admin_client):
        make_product(name="A", category="Paint", is_active=True)
        make_product(name="B", category="Paint", is_active=False)
        make_product(name="C", category="Tools", is_active=False)
        res = admin_client.get(URL, {"category": "paint", "is_active": "false"})
        assert [p["name"] for p in res.data["results"]] == ["B"]

    def test_sales_user_sees_active_products_only(self, sales_client):
        active = make_product(is_active=True)
        inactive = make_product(is_active=False)
        ids = {p["id"] for p in sales_client.get(URL).data["results"]}
        assert active.pk in ids and inactive.pk not in ids
        assert sales_client.get(f"{URL}{inactive.pk}/").status_code == 404

    def test_inventory_user_sees_all_products(self, inventory_client):
        inactive = make_product(is_active=False)
        assert inventory_client.get(f"{URL}{inactive.pk}/").status_code == 200

    def test_pagination_is_deterministic(self, admin_client):
        # Identical created_at values must still page without repeats or gaps.
        products = [make_product() for _ in range(7)]
        Product.objects.update(created_at=products[0].created_at)
        seen = []
        for page in (1, 2, 3):
            res = admin_client.get(URL, {"page": page, "page_size": 3})
            seen += [p["id"] for p in res.data["results"]]
        assert sorted(seen) == sorted(p.pk for p in products)
        assert len(seen) == len(set(seen))

    def test_low_stock_report(self, admin_client):
        low = make_product(stock_quantity=3, reorder_level=5)
        make_product(stock_quantity=50, reorder_level=5)
        make_product(stock_quantity=0, reorder_level=5, is_active=False)
        res = admin_client.get(f"{URL}low-stock/")
        assert [p["id"] for p in res.data["results"]] == [low.pk]

    def test_list_query_count_is_constant(self, admin_client, django_assert_max_num_queries):
        for _ in range(15):
            make_product()
        with django_assert_max_num_queries(4):
            admin_client.get(URL)
