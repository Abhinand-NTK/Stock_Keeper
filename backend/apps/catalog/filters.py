import django_filters
from django.db.models import F

from .models import Product, StockAdjustment


class ProductFilter(django_filters.FilterSet):
    category = django_filters.CharFilter(field_name="category", lookup_expr="iexact")
    is_active = django_filters.BooleanFilter()
    low_stock = django_filters.BooleanFilter(method="filter_low_stock")

    class Meta:
        model = Product
        fields = ["is_active", "category", "low_stock"]

    def filter_low_stock(self, queryset, name, value):
        if value is None:
            return queryset
        condition = {"stock_quantity__lte": F("reorder_level")}
        return queryset.filter(**condition) if value else queryset.exclude(**condition)


class StockAdjustmentFilter(django_filters.FilterSet):
    date_from = django_filters.DateFilter(field_name="changed_at", lookup_expr="date__gte")
    date_to = django_filters.DateFilter(field_name="changed_at", lookup_expr="date__lte")

    class Meta:
        model = StockAdjustment
        fields = ["product", "changed_by", "date_from", "date_to"]
