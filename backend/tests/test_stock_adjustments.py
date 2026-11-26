import pytest

from apps.catalog.models import StockAdjustment

from .conftest import make_product


def adjust(client, product, **body):
    return client.post(f"/api/products/{product.pk}/adjust-stock/", body, format="json")


@pytest.mark.django_db
class TestStockAdjustments:
    @pytest.mark.parametrize("change, expected", [(5, 15), (-4, 6), (-10, 0)])
    def test_signed_adjustment_recorded(self, inventory_client, inventory_user, change, expected):
        product = make_product(stock_quantity=10)
        res = adjust(inventory_client, product, change_quantity=change, reason="Cycle count")
        assert res.status_code == 201, res.data
        product.refresh_from_db()
        assert product.stock_quantity == expected
        entry = StockAdjustment.objects.get(pk=res.data["id"])
        assert (entry.previous_quantity, entry.change_quantity, entry.new_quantity) == (10, change, expected)
        assert entry.reason == "Cycle count"
        assert entry.changed_by == inventory_user
        assert entry.changed_at is not None

    def test_negative_result_rejected(self, inventory_client):
        product = make_product(stock_quantity=3)
        res = adjust(inventory_client, product, change_quantity=-4, reason="Damaged")
        assert res.status_code == 400
        assert res.data["code"] == "negative_stock"
        assert res.data["details"] == {"product": product.sku, "available": 3, "change": -4}
        product.refresh_from_db()
        assert product.stock_quantity == 3
        assert not StockAdjustment.objects.exists()

    @pytest.mark.parametrize("body", [{"change_quantity": 5}, {"change_quantity": 5, "reason": "   "}])
    def test_reason_is_mandatory(self, inventory_client, body):
        res = adjust(inventory_client, make_product(), **body)
        assert res.status_code == 400
        assert "reason" in res.data["details"]
        assert "reason is required" in res.data["message"]

    @pytest.mark.parametrize("change", [0, 1.5, "abc", None])
    def test_invalid_change_rejected(self, inventory_client, change):
        res = adjust(inventory_client, make_product(), change_quantity=change, reason="x")
        assert res.status_code == 400
        assert "change_quantity" in res.data["details"]

    def test_ledger_listing(self, inventory_client):
        product = make_product(stock_quantity=10)
        adjust(inventory_client, product, change_quantity=2, reason="Found")
        adjust(inventory_client, product, change_quantity=-1, reason="Broken")
        res = inventory_client.get("/api/stock-adjustments/", {"product": product.pk})
        assert [r["reason"] for r in res.data["results"]] == ["Broken", "Found"]

    def test_sales_cannot_view_ledger(self, sales_client):
        assert sales_client.get("/api/stock-adjustments/").status_code == 403
