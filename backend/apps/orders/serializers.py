from rest_framework import serializers

from apps.accounts.serializers import UserSummarySerializer
from apps.catalog.models import Product
from apps.customers.models import Customer
from apps.customers.serializers import CustomerSummarySerializer

from .models import Order, OrderHistory, OrderItem
from .services import ItemInput
from .state import allowed_targets

# ---------------------------------------------------------------------------
# Input (write) serializers. Only `customer` and `items[].product/quantity`
# are accepted; anything else the client sends - totals, prices, status,
# order_number, created_by - is ignored because those fields do not exist here.
# ---------------------------------------------------------------------------


class OrderItemInputSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(
        queryset=Product.objects.all(),
        error_messages={
            "required": "Each item needs a product.",
            "does_not_exist": "Product {pk_value} does not exist.",
            "incorrect_type": "Product must be referenced by its numeric id.",
        },
    )
    quantity = serializers.IntegerField(
        min_value=1,
        error_messages={
            "required": "Each item needs a quantity.",
            "min_value": "Quantity must be at least 1.",
            "invalid": "Quantity must be a whole number.",
        },
    )


class OrderWriteSerializer(serializers.Serializer):
    customer = serializers.PrimaryKeyRelatedField(
        queryset=Customer.objects.all(),
        error_messages={
            "required": "A customer is required.",
            "null": "A customer is required.",
            "does_not_exist": "Customer {pk_value} does not exist.",
            "incorrect_type": "Customer must be referenced by its numeric id.",
        },
    )
    items = OrderItemInputSerializer(
        many=True,
        allow_empty=False,
        error_messages={
            "required": "An order needs at least one item.",
            "empty": "An order needs at least one item.",
            "not_a_list": "Items must be a list.",
        },
    )

    def validate_items(self, items: list[dict]) -> list[ItemInput]:
        seen: set[int] = set()
        duplicates: list[str] = []
        for item in items:
            product = item["product"]
            if product.pk in seen:
                duplicates.append(product.sku)
            seen.add(product.pk)
        if duplicates:
            raise serializers.ValidationError(
                f"A product may appear only once per order (duplicated: {', '.join(duplicates)})."
            )
        return [ItemInput(product=i["product"], quantity=i["quantity"]) for i in items]


# ---------------------------------------------------------------------------
# Output (read) serializers
# ---------------------------------------------------------------------------


class OrderItemSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = OrderItem
        fields = ["id", "product", "product_sku", "product_name", "quantity", "unit_price", "line_total"]
        read_only_fields = fields


class OrderListSerializer(serializers.ModelSerializer):
    customer = CustomerSummarySerializer(read_only=True)
    created_by = UserSummarySerializer(read_only=True)
    item_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Order
        fields = [
            "id",
            "order_number",
            "customer",
            "order_date",
            "status",
            "total_amount",
            "item_count",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class OrderDetailSerializer(OrderListSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    allowed_transitions = serializers.SerializerMethodField()
    is_editable = serializers.SerializerMethodField()

    class Meta(OrderListSerializer.Meta):
        fields = OrderListSerializer.Meta.fields + ["items", "allowed_transitions", "is_editable"]
        read_only_fields = fields

    def get_allowed_transitions(self, order: Order) -> list[str]:
        return allowed_targets(order.status)

    def get_is_editable(self, order: Order) -> bool:
        return order.status == "DRAFT"


class OrderHistorySerializer(serializers.ModelSerializer):
    performed_by = UserSummarySerializer(read_only=True)

    class Meta:
        model = OrderHistory
        fields = ["id", "action", "from_status", "to_status", "performed_by", "performed_at", "note"]
        read_only_fields = fields
