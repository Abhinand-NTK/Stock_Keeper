"""
Load demo data: one user per role, products, customers and a few orders in
different lifecycle states (created through the real services so stock,
history and order numbers are consistent).

    python manage.py seed_demo

Refuses to run when DEBUG is off (the demo users share a published password
and include a superuser) unless --allow-production is passed.

Safe to run repeatedly: existing users/products/customers are left alone, and
sample orders are only created when the database has no orders yet.
"""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.roles import Role
from apps.catalog.models import Product
from apps.catalog.services import create_product
from apps.customers.models import Customer
from apps.orders import services as order_services
from apps.orders.models import Order
from apps.orders.services import ItemInput

DEMO_PASSWORD = "Passw0rd!"

USERS = [
    # username, first, last, role, is_staff/superuser
    ("admin", "Alice", "Admin", Role.ADMIN, True),
    ("sales", "Sam", "Seller", Role.SALES, False),
    ("sales2", "Sara", "Second", Role.SALES, False),
    ("inventory", "Ivan", "Stock", Role.INVENTORY, False),
]

PRODUCTS = [
    # sku, name, category, price, stock, reorder
    ("AB-100", "Steel Bolt M8 (box of 100)", "Hardware", "12.50", 120, 20),
    ("AB-200", "Steel Nut M8 (box of 100)", "Hardware", "8.75", 90, 20),
    ("AB-300", "Washer M8 (box of 200)", "Hardware", "6.20", 15, 25),
    ("EL-010", "LED Panel 60x60 40W", "Electrical", "34.99", 40, 10),
    ("EL-020", "Cable 2.5mm 100m Roll", "Electrical", "79.00", 8, 10),
    ("EL-030", "Circuit Breaker 16A", "Electrical", "11.40", 60, 15),
    ("PL-001", "PVC Pipe 50mm 3m", "Plumbing", "9.90", 200, 40),
    ("PL-002", "Ball Valve 1/2\"", "Plumbing", "7.35", 5, 10),
    ("PT-500", "Interior Paint White 10L", "Paint", "45.00", 30, 5),
    ("PT-510", "Primer 5L", "Paint", "22.80", 0, 5),
    ("TL-900", "Cordless Drill 18V", "Tools", "129.00", 12, 3),
    ("TL-910", "Legacy Hand Saw", "Tools", "15.00", 4, 0),
]

CUSTOMERS = [
    ("Acme Construction", "orders@acme-construction.test", "+1 555 0100", "1 Builder Way, Springfield"),
    ("Brightline Electrical", "purchasing@brightline.test", "+1 555 0101", "22 Volt Street, Shelbyville"),
    ("City Plumbing Co", "accounts@cityplumbing.test", "+1 555 0102", "9 Pipe Lane, Capital City"),
    ("Delta Interiors", "hello@deltainteriors.test", "+1 555 0103", "300 Design Ave, Ogdenville"),
    ("Old Mill Hardware", "info@oldmill.test", "+1 555 0104", "5 Mill Road, North Haverbrook"),
]


class Command(BaseCommand):
    help = "Load demo users (one per role), products, customers and sample orders."

    def add_arguments(self, parser):
        parser.add_argument(
            "--allow-production",
            action="store_true",
            help="Seed even though DEBUG is off. Never use on a real deployment.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG and not options["allow_production"]:
            raise CommandError(
                "Refusing to load demo data with DEBUG off: the demo users share a known "
                "password and include a superuser. Pass --allow-production to override."
            )
        users = self._users()
        admin = users["admin"]
        products = self._products(admin)
        customers = self._customers()
        self._orders(users, products, customers)

        self.stdout.write(self.style.SUCCESS("Demo data ready."))
        self.stdout.write(f"Users (password for all: {DEMO_PASSWORD}):")
        for username, *_rest, role, _staff in USERS:
            self.stdout.write(f"  {username:<10} {role.value}")

    def _users(self):
        User = get_user_model()
        users = {}
        for username, first, last, role, staff in USERS:
            user, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "first_name": first,
                    "last_name": last,
                    "email": f"{username}@example.test",
                    "is_staff": staff,
                    "is_superuser": staff,
                },
            )
            if created:
                user.set_password(DEMO_PASSWORD)
                user.save()
            group, _ = Group.objects.get_or_create(name=role.value)
            user.groups.add(group)
            users[username] = user
        return users

    def _products(self, admin):
        products = {}
        for sku, name, category, price, stock, reorder in PRODUCTS:
            product = Product.objects.filter(sku__iexact=sku).first()
            if product is None:
                product = create_product(
                    data={
                        "sku": sku,
                        "name": name,
                        "category": category,
                        "unit_price": Decimal(price),
                        "stock_quantity": stock,
                        "reorder_level": reorder,
                        "description": f"{name} - demo product.",
                    },
                    user=admin,
                )
            products[sku] = product
        legacy = products["TL-910"]
        if legacy.is_active:
            legacy.is_active = False
            legacy.save(update_fields=["is_active", "updated_at"])
        return products

    def _customers(self):
        customers = []
        for name, email, phone, address in CUSTOMERS:
            customer, _ = Customer.objects.get_or_create(
                email=email,
                defaults={"name": name, "phone": phone, "billing_address": address},
            )
            customers.append(customer)
        inactive, _ = Customer.objects.get_or_create(
            email="closed@formerclient.test",
            defaults={"name": "Former Client Ltd", "is_active": False},
        )
        return customers

    def _orders(self, users, products, customers):
        if Order.objects.exists():
            self.stdout.write("Orders already present - skipping sample orders.")
            return
        sales, sales2, admin, inventory = users["sales"], users["sales2"], users["admin"], users["inventory"]
        p = products

        def new(customer, user, lines):
            return order_services.create_order(
                customer=customer,
                items=[ItemInput(product=p[sku], quantity=qty) for sku, qty in lines],
                user=user,
            )

        # Draft, still editable.
        new(customers[0], sales, [("AB-100", 10), ("AB-200", 10)])
        # Draft that would fail confirmation (insufficient stock) - good for demos.
        new(customers[1], sales, [("EL-020", 25), ("EL-010", 2)])
        # Confirmed.
        o = new(customers[2], sales, [("PL-001", 30), ("PL-002", 2)])
        order_services.confirm_order(order_id=o.pk, user=sales)
        # Shipped.
        o = new(customers[3], sales2, [("PT-500", 4), ("TL-900", 1)])
        order_services.confirm_order(order_id=o.pk, user=sales2)
        order_services.ship_order(order_id=o.pk, user=inventory)
        # Delivered.
        o = new(customers[4], admin, [("EL-030", 6)])
        order_services.confirm_order(order_id=o.pk, user=admin)
        order_services.ship_order(order_id=o.pk, user=inventory)
        order_services.deliver_order(order_id=o.pk, user=admin)
        # Cancelled after confirmation (stock returned).
        o = new(customers[0], sales2, [("AB-300", 5)])
        order_services.confirm_order(order_id=o.pk, user=sales2)
        order_services.cancel_order(order_id=o.pk, user=sales2)
