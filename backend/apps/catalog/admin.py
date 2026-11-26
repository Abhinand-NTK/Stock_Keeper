from django.contrib import admin

from apps.common.admin_mixins import ReadOnlyAdminMixin

from .models import Product, StockAdjustment


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ["sku", "name", "category", "unit_price", "stock_quantity", "reorder_level", "is_active"]
    list_filter = ["is_active", "category"]
    search_fields = ["sku", "name"]
    readonly_fields = ["stock_quantity", "created_at", "updated_at"]


@admin.register(StockAdjustment)
class StockAdjustmentAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    list_display = ["product", "previous_quantity", "change_quantity", "new_quantity", "reason", "changed_by", "changed_at"]
    list_select_related = ["product", "changed_by"]
