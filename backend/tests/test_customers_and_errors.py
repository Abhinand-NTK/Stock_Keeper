import pytest

from .conftest import make_customer

URL = "/api/customers/"


@pytest.mark.django_db
class TestCustomers:
    def test_crud_without_delete(self, sales_client):
        res = sales_client.post(URL, {"name": "Acme", "email": "Buy@Acme.test"}, format="json")
        assert res.status_code == 201
        cid = res.data["id"]
        assert sales_client.patch(f"{URL}{cid}/", {"is_active": False}, format="json").data["is_active"] is False
        assert sales_client.delete(f"{URL}{cid}/").status_code == 405

    def test_email_unique_ignoring_case(self, sales_client):
        make_customer(email="buy@acme.test")
        res = sales_client.post(URL, {"name": "Other", "email": "BUY@ACME.TEST"}, format="json")
        assert res.status_code == 400
        assert "already exists" in res.data["message"]

    @pytest.mark.parametrize("body, field", [
        ({"email": "x@y.test"}, "name"),
        ({"name": "  ", "email": "x@y.test"}, "name"),
        ({"name": "A", "email": "not-an-email"}, "email"),
    ])
    def test_validation(self, sales_client, body, field):
        res = sales_client.post(URL, body, format="json")
        assert res.status_code == 400
        assert field in res.data["details"]

    def test_search_and_filter(self, sales_client):
        make_customer(name="Acme", is_active=True)
        make_customer(name="Acme Old", is_active=False)
        res = sales_client.get(URL, {"search": "acme", "is_active": "true"})
        assert [c["name"] for c in res.data["results"]] == ["Acme"]


@pytest.mark.django_db
class TestErrorShape:
    def test_404_shape(self, admin_client):
        res = admin_client.get("/api/orders/999999/")
        assert res.status_code == 404
        assert set(res.data) == {"code", "message", "details"}
        assert res.data["code"] == "not_found"

    def test_validation_shape(self, admin_client):
        res = admin_client.post("/api/products/", {}, format="json")
        assert res.status_code == 400
        assert set(res.data) == {"code", "message", "details"}
        assert res.data["code"] == "validation_error"
        assert {"name", "sku", "unit_price"} <= set(res.data["details"])

    def test_unhandled_errors_do_not_leak_details(self, admin_client, monkeypatch):
        from apps.catalog import views

        def boom(*args, **kwargs):
            raise RuntimeError("secret internal detail")

        monkeypatch.setattr(views.ProductViewSet, "list", boom)
        res = admin_client.get("/api/products/")
        assert res.status_code == 500
        assert res.data["code"] == "server_error"
        assert "secret" not in str(res.data)
