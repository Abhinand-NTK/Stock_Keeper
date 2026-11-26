from decimal import Decimal
from itertools import count

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from rest_framework.test import APIClient

from apps.accounts.roles import Role
from apps.catalog.models import Product
from apps.customers.models import Customer
from apps.orders import services
from apps.orders.services import ItemInput

_seq = count(1)


def make_user(username: str, role: Role | None):
    user = get_user_model().objects.create_user(username=username, password="pw")
    if role is not None:
        group, _ = Group.objects.get_or_create(name=role.value)
        user.groups.add(group)
    return user


def make_product(**overrides) -> Product:
    n = next(_seq)
    data = {
        "name": f"Product {n}",
        "sku": f"SKU-{n:04d}",
        "category": "General",
        "unit_price": Decimal("10.00"),
        "stock_quantity": 100,
        "reorder_level": 5,
    }
    data.update(overrides)
    return Product.objects.create(**data)


def make_customer(**overrides) -> Customer:
    n = next(_seq)
    data = {"name": f"Customer {n}", "email": f"customer{n}@example.test"}
    data.update(overrides)
    return Customer.objects.create(**data)


def make_order(user, customer=None, lines=None):
    customer = customer or make_customer()
    lines = lines or [(make_product(), 1)]
    return services.create_order(
        customer=customer,
        items=[ItemInput(product=p, quantity=q) for p, q in lines],
        user=user,
    )


@pytest.fixture
def admin_user(db):
    return make_user("admin", Role.ADMIN)


@pytest.fixture
def sales_user(db):
    return make_user("sales", Role.SALES)


@pytest.fixture
def other_sales_user(db):
    return make_user("sales2", Role.SALES)


@pytest.fixture
def inventory_user(db):
    return make_user("inventory", Role.INVENTORY)


@pytest.fixture
def users(admin_user, sales_user, inventory_user):
    return {"admin": admin_user, "sales": sales_user, "inventory": inventory_user}


@pytest.fixture
def client_for():
    """client_for(user) -> APIClient authenticated as that user (None = anonymous)."""

    def _make(user=None) -> APIClient:
        client = APIClient()
        if user is not None:
            client.force_authenticate(user=user)
        return client

    return _make


@pytest.fixture
def admin_client(client_for, admin_user):
    return client_for(admin_user)


@pytest.fixture
def sales_client(client_for, sales_user):
    return client_for(sales_user)


@pytest.fixture
def inventory_client(client_for, inventory_user):
    return client_for(inventory_user)


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    """Throttle counters live in the cache; start every test with a clean slate."""
    from django.core.cache import cache

    cache.clear()
    yield
    cache.clear()
