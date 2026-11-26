from django.contrib import admin

from apps.common.admin_mixins import ReadOnlyAdminMixin

from .models import Order, OrderHistory, OrderItem


class OrderItemInline(ReadOnlyAdminMixin, admin.TabularInline):
    model = OrderItem
    extra = 0


@admin.register(Order)
class OrderAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    """Read-only: status and stock changes must go through the API services."""

    list_display = ["order_number", "customer", "status", "total_amount", "order_date", "created_by"]
    list_filter = ["status"]
    search_fields = ["order_number", "customer__name", "customer__email"]
    list_select_related = ["customer", "created_by"]
    inlines = [OrderItemInline]


@admin.register(OrderHistory)
class OrderHistoryAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    list_display = ["order", "action", "from_status", "to_status", "performed_by", "performed_at"]
    list_select_related = ["order", "performed_by"]
