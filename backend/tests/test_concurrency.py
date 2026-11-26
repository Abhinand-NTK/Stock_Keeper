"""
Real concurrency tests: several threads, each with its own database
connection, hit the service layer at the same moment.

TransactionTestCase is required because the default TestCase wraps every test
in one transaction on one connection, which would hide the locking behaviour.

Designed for PostgreSQL (row locks via SELECT ... FOR UPDATE):

    DATABASE_URL=postgres://stock:stock@localhost:5432/stock pytest tests/test_concurrency.py

They also pass on SQLite, where BEGIN IMMEDIATE serialises writers.
"""

import threading
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import connection, connections
from django.test import TransactionTestCase

from apps.catalog.models import Product, StockAdjustment
from apps.catalog.services import adjust_stock
from apps.common.exceptions import BusinessError, InsufficientStock
from apps.customers.models import Customer
from apps.orders import services
from apps.orders.models import Order, OrderHistory
from apps.orders.services import ItemInput


def run_in_parallel(funcs):
    """Start all callables at the same instant; return (results, errors)."""
    barrier = threading.Barrier(len(funcs))
    results, errors = [None] * len(funcs), [None] * len(funcs)

    def worker(index, func):
        try:
            barrier.wait(timeout=10)
            results[index] = func()
        except Exception as exc:  # noqa: BLE001 - collected for assertions
            errors[index] = exc
        finally:
            connections.close_all()  # each thread owns its own connection

    threads = [threading.Thread(target=worker, args=(i, f)) for i, f in enumerate(funcs)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=60)
    return results, errors


class ConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user("racer", password="pw")
        self.customer = Customer.objects.create(name="Race Co", email="race@example.test")

    def _product(self, stock: int, sku: str) -> Product:
        return Product.objects.create(
            name=sku, sku=sku, unit_price=Decimal("1.00"), stock_quantity=stock
        )

    def _order(self, *lines) -> Order:
        return services.create_order(
            customer=self.customer,
            items=[ItemInput(product=p, quantity=q) for p, q in lines],
            user=self.user,
        )

    def test_two_orders_competing_for_last_units(self):
        """Stock 5, two orders for 4 each: exactly one wins."""
        product = self._product(5, "RACE-1")
        order_a, order_b = self._order((product, 4)), self._order((product, 4))

        results, errors = run_in_parallel([
            lambda: services.confirm_order(order_id=order_a.pk, user=self.user),
            lambda: services.confirm_order(order_id=order_b.pk, user=self.user),
        ])

        successes = [r for r in results if r is not None]
        failures = [e for e in errors if e is not None]
        self.assertEqual(len(successes), 1, f"errors: {errors}")
        self.assertEqual(len(failures), 1)
        self.assertIsInstance(failures[0], InsufficientStock)
        self.assertEqual(failures[0].details[0]["available"], 1)

        product.refresh_from_db()
        self.assertEqual(product.stock_quantity, 1)
        statuses = sorted(Order.objects.values_list("status", flat=True))
        self.assertEqual(statuses, ["CONFIRMED", "DRAFT"])

    def test_same_order_confirmed_twice_simultaneously_deducts_once(self):
        product = self._product(10, "RACE-2")
        order = self._order((product, 3))

        results, errors = run_in_parallel(
            [lambda: services.confirm_order(order_id=order.pk, user=self.user)] * 2
        )

        self.assertEqual(errors, [None, None])
        self.assertEqual(sorted(r.changed for r in results), [False, True])
        product.refresh_from_db()
        self.assertEqual(product.stock_quantity, 7)
        self.assertEqual(OrderHistory.objects.filter(order=order, action="confirmed").count(), 1)

    def test_many_orders_sharing_products_in_opposite_order_do_not_deadlock(self):
        """Lines listed in different orders still lock products by primary key."""
        p1, p2 = self._product(100, "RACE-3"), self._product(100, "RACE-4")
        orders = [self._order((p1, 1), (p2, 1)) if i % 2 else self._order((p2, 1), (p1, 1)) for i in range(8)]

        results, errors = run_in_parallel(
            [lambda o=o: services.confirm_order(order_id=o.pk, user=self.user) for o in orders]
        )

        self.assertEqual(errors, [None] * 8)
        p1.refresh_from_db()
        p2.refresh_from_db()
        self.assertEqual((p1.stock_quantity, p2.stock_quantity), (92, 92))

    def test_concurrent_adjustments_and_confirmation_never_go_negative(self):
        product = self._product(5, "RACE-5")
        order = self._order((product, 5))

        results, errors = run_in_parallel([
            lambda: services.confirm_order(order_id=order.pk, user=self.user),
            lambda: adjust_stock(product_id=product.pk, change=-5, reason="write-off", user=self.user),
            lambda: adjust_stock(product_id=product.pk, change=-5, reason="write-off", user=self.user),
        ])

        failures = [e for e in errors if e is not None]
        self.assertEqual(len(failures), 2, errors)
        self.assertTrue(all(isinstance(e, BusinessError) for e in failures))
        product.refresh_from_db()
        self.assertEqual(product.stock_quantity, 0)
        # Ledger and stock agree.
        adjustments = sum(StockAdjustment.objects.values_list("change_quantity", flat=True))
        confirmed = Order.objects.filter(status="CONFIRMED").count() * 5
        self.assertEqual(5 + adjustments - confirmed, 0)

    def test_database_vendor_is_reported(self):
        # Makes the backend used for this run visible in verbose output.
        self.assertIn(connection.vendor, {"postgresql", "sqlite"})
