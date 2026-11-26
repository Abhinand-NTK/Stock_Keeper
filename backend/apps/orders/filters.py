import django_filters
from django.db.models import Exists, OuterRef

from .models import Order, OrderItem, OrderStatus


class OrderFilter(django_filters.FilterSet):
    """All filters combine with AND, and with ?search= and ?ordering=."""

    status = django_filters.MultipleChoiceFilter(choices=OrderStatus.choices)
    customer = django_filters.NumberFilter(field_name="customer_id")
    product = django_filters.NumberFilter(method="filter_product")
    date_from = django_filters.DateFilter(field_name="order_date", lookup_expr="gte")
    date_to = django_filters.DateFilter(field_name="order_date", lookup_expr="lte")
    created_by = django_filters.NumberFilter(field_name="created_by_id")

    class Meta:
        model = Order
        fields = ["status", "customer", "product", "date_from", "date_to", "created_by"]

    def filter_product(self, queryset, name, value):
        # EXISTS instead of a JOIN: no duplicate rows, so pagination counts
        # and the item_count annotation stay correct.
        return queryset.filter(
            Exists(OrderItem.objects.filter(order=OuterRef("pk"), product_id=value))
        )
