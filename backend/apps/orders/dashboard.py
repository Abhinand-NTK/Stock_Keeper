"""Aggregated figures for the dashboard, scoped to what the user may see."""

from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, F, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import require
from apps.accounts.roles import Cap, scope_orders, scope_products
from apps.catalog.models import Product

from .models import Order, OrderAction, OrderHistory, OrderStatus

REVENUE_STATUSES = (OrderStatus.CONFIRMED, OrderStatus.SHIPPED, OrderStatus.DELIVERED)
DAYS = 7


class DashboardView(APIView):
    """KPIs, orders by status, 7-day activity, recent orders and low stock."""

    permission_classes = [require(Cap.ORDER_VIEW)]

    @extend_schema(responses={200: {"type": "object"}})
    def get(self, request):
        user = request.user
        orders = scope_orders(Order.objects.all(), user)
        today = timezone.localdate()
        start = today - timedelta(days=DAYS - 1)

        by_status = {s: 0 for s in OrderStatus.values}
        for row in orders.values("status").annotate(n=Count("id")):
            by_status[row["status"]] = row["n"]

        revenue_qs = orders.filter(status__in=REVENUE_STATUSES)
        # Quantize: SQLite's SUM drops the decimal scale ("20" instead of "20.00").
        revenue = (revenue_qs.aggregate(total=Sum("total_amount"))["total"] or Decimal("0")).quantize(Decimal("0.01"))
        revenue_count = revenue_qs.count()

        created = {
            row["day"]: row["n"]
            for row in orders.filter(created_at__date__gte=start)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(n=Count("id"))
        }
        confirmed = {
            row["day"]: row["n"]
            for row in OrderHistory.objects.filter(
                order__in=orders, action=OrderAction.CONFIRMED, performed_at__date__gte=start
            )
            .annotate(day=TruncDate("performed_at"))
            .values("day")
            .annotate(n=Count("id"))
        }
        daily = [
            {
                "date": (start + timedelta(days=i)).isoformat(),
                "created": created.get(start + timedelta(days=i), 0),
                "confirmed": confirmed.get(start + timedelta(days=i), 0),
            }
            for i in range(DAYS)
        ]

        low_stock_qs = scope_products(Product.objects.filter(is_active=True), user).filter(
            stock_quantity__lte=F("reorder_level")
        )
        recent = orders.select_related("customer").order_by("-created_at", "-id")[:5]

        return Response(
            {
                "kpis": {
                    "revenue": str(revenue),
                    "revenue_orders": revenue_count,
                    "average_order_value": str(
                        (revenue / revenue_count).quantize(Decimal("0.01")) if revenue_count else Decimal("0.00")
                    ),
                    "orders_total": sum(by_status.values()),
                    "orders_this_week": sum(d["created"] for d in daily),
                    "open_orders": by_status[OrderStatus.DRAFT] + by_status[OrderStatus.CONFIRMED],
                    "low_stock_count": low_stock_qs.count(),
                },
                "orders_by_status": by_status,
                "daily": daily,
                "recent_orders": [
                    {
                        "id": o.id,
                        "order_number": o.order_number,
                        "customer": o.customer.name,
                        "status": o.status,
                        "total_amount": str(o.total_amount),
                        "created_at": o.created_at.isoformat(),
                    }
                    for o in recent
                ],
                "low_stock": [
                    {
                        "id": p.id,
                        "sku": p.sku,
                        "name": p.name,
                        "stock_quantity": p.stock_quantity,
                        "reorder_level": p.reorder_level,
                    }
                    for p in low_stock_qs.order_by(F("stock_quantity") - F("reorder_level"), "id")[:5]
                ],
            }
        )
