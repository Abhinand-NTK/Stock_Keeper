"""Role matrix checks (section 6 of the brief)."""

import pytest

from apps.orders.models import Order, OrderStatus

from .conftest import make_customer, make_order, make_product

ROLES = ["admin", "sales", "inventory"]


def order_in(status, owner):
    order = make_order(owner, lines=[(make_product(stock_quantity=100), 1)])
    Order.objects.filter(pk=order.pk).update(status=status)
    return order


@pytest.mark.django_db
class TestOrderActionPermissions:
    # (action, starting status, expected status code per role)
    MATRIX = [
        ("confirm", OrderStatus.DRAFT, {"admin": 200, "sales": 200, "inventory": 403}),
        ("ship", OrderStatus.CONFIRMED, {"admin": 200, "sales": 403, "inventory": 200}),
        ("deliver", OrderStatus.SHIPPED, {"admin": 200, "sales": 403, "inventory": 403}),
        ("cancel", OrderStatus.DRAFT, {"admin": 200, "sales": 200, "inventory": 403}),
    ]

    @pytest.mark.parametrize("role", ROLES)
    @pytest.mark.parametrize("action, status, expected", MATRIX, ids=[m[0] for m in MATRIX])
    def test_role_matrix(self, client_for, users, role, action, status, expected):
        order = order_in(status, owner=users["sales"])  # sales user owns it
        res = client_for(users[role]).post(f"/api/orders/{order.pk}/{action}/")
        assert res.status_code == expected[role], res.data
        if expected[role] == 403:
            assert res.data["code"] == "permission_denied"
            order.refresh_from_db()
            assert order.status == status

    def test_sales_cannot_confirm_or_cancel_someone_elses_order(self, client_for, sales_user, other_sales_user):
        order = order_in(OrderStatus.DRAFT, owner=other_sales_user)
        client = client_for(sales_user)
        assert client.post(f"/api/orders/{order.pk}/confirm/").status_code == 404
        assert client.post(f"/api/orders/{order.pk}/cancel/").status_code == 404

    @pytest.mark.parametrize("role, expected", [("admin", 201), ("sales", 201), ("inventory", 403)])
    def test_create_order(self, client_for, users, role, expected):
        body = {"customer": make_customer().pk, "items": [{"product": make_product().pk, "quantity": 1}]}
        assert client_for(users[role]).post("/api/orders/", body, format="json").status_code == expected

    @pytest.mark.parametrize("role", ROLES)
    def test_view_orders(self, client_for, users, role):
        assert client_for(users[role]).get("/api/orders/").status_code == 200


@pytest.mark.django_db
class TestCatalogPermissions:
    @pytest.mark.parametrize("role, expected", [("admin", 201), ("sales", 403), ("inventory", 201)])
    def test_adjust_stock(self, client_for, users, role, expected):
        product = make_product(stock_quantity=5)
        res = client_for(users[role]).post(
            f"/api/products/{product.pk}/adjust-stock/", {"change_quantity": 1, "reason": "count"}, format="json"
        )
        assert res.status_code == expected
        product.refresh_from_db()
        assert product.stock_quantity == (6 if expected == 201 else 5)

    @pytest.mark.parametrize("role, expected", [("admin", 201), ("sales", 403), ("inventory", 403)])
    def test_create_product(self, client_for, users, role, expected):
        body = {"name": "X", "sku": f"X-{role}", "unit_price": "1.00"}
        assert client_for(users[role]).post("/api/products/", body, format="json").status_code == expected

    @pytest.mark.parametrize("role, expected", [("admin", 200), ("sales", 403), ("inventory", 403)])
    def test_deactivate_product(self, client_for, users, role, expected):
        product = make_product()
        assert client_for(users[role]).post(f"/api/products/{product.pk}/deactivate/").status_code == expected

    @pytest.mark.parametrize("role", ROLES)
    def test_view_products(self, client_for, users, role):
        assert client_for(users[role]).get("/api/products/").status_code == 200

    @pytest.mark.parametrize("role, expected", [("admin", 200), ("sales", 200), ("inventory", 403)])
    def test_manage_customers(self, client_for, users, role, expected):
        assert client_for(users[role]).get("/api/customers/").status_code == expected


@pytest.mark.django_db
class TestAuthentication:
    @pytest.mark.parametrize(
        "method, url",
        [
            ("get", "/api/products/"),
            ("get", "/api/customers/"),
            ("get", "/api/orders/"),
            ("post", "/api/orders/1/confirm/"),
            ("post", "/api/products/1/adjust-stock/"),
            ("get", "/api/auth/me/"),
        ],
    )
    def test_unauthenticated_gets_401(self, client_for, method, url):
        res = getattr(client_for(None), method)(url)
        assert res.status_code == 401
        assert res.data["code"] == "not_authenticated"

    def test_user_without_role_gets_403(self, client_for, django_user_model):
        user = django_user_model.objects.create_user("nobody", password="pw")
        assert client_for(user).get("/api/products/").status_code == 403

    def test_jwt_login_and_me(self, client_for, sales_user):
        client = client_for(None)
        tokens = client.post("/api/auth/token/", {"username": "sales", "password": "pw"}, format="json")
        assert tokens.status_code == 200
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens.data['access']}")
        me = client.get("/api/auth/me/")
        assert me.status_code == 200
        assert me.data["role"] == "Sales User"
        assert "order.confirm" in me.data["capabilities"]
        assert "order.ship" not in me.data["capabilities"]

    def test_bad_credentials(self, client_for, sales_user):
        res = client_for(None).post("/api/auth/token/", {"username": "sales", "password": "nope"}, format="json")
        assert res.status_code == 401
        assert set(res.data) == {"code", "message", "details"}

    def test_invalid_token(self, client_for, db):
        client = client_for(None)
        client.credentials(HTTP_AUTHORIZATION="Bearer not-a-token")
        res = client.get("/api/products/")
        assert res.status_code == 401
        assert res.data["code"] == "token_not_valid"
