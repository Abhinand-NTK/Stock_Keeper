from decimal import Decimal

import pytest

from apps.orders import services

from .conftest import make_order, make_product

URL = "/api/dashboard/"


@pytest.mark.django_db
class TestDashboard:
    def test_figures_are_scoped_to_the_sales_users_own_orders(self, client_for, sales_user, other_sales_user, admin_user):
        product = make_product(unit_price=Decimal("10.00"), stock_quantity=100)
        own = make_order(sales_user, lines=[(product, 2)])
        services.confirm_order(order_id=own.pk, user=sales_user)
        make_order(sales_user, lines=[(product, 1)])
        make_order(other_sales_user, lines=[(product, 5)])

        data = client_for(sales_user).get(URL).data
        assert data["kpis"]["orders_total"] == 2
        assert data["kpis"]["revenue"] == "20.00"
        assert data["kpis"]["average_order_value"] == "20.00"
        assert data["orders_by_status"]["CONFIRMED"] == 1
        assert data["orders_by_status"]["DRAFT"] == 1
        assert data["daily"][-1]["created"] == 2
        assert data["daily"][-1]["confirmed"] == 1
        assert len(data["daily"]) == 7
        assert {o["id"] for o in data["recent_orders"]} <= {own.pk, own.pk + 1}

        assert client_for(admin_user).get(URL).data["kpis"]["orders_total"] == 3

    def test_low_stock_list(self, admin_client):
        low = make_product(stock_quantity=1, reorder_level=5)
        make_product(stock_quantity=50, reorder_level=5)
        data = admin_client.get(URL).data
        assert data["kpis"]["low_stock_count"] == 1
        assert data["low_stock"][0]["id"] == low.pk

    def test_requires_authentication(self, client_for):
        assert client_for(None).get(URL).status_code == 401
