from decimal import Decimal

from rest_framework import serializers

from apps.accounts.serializers import UserSummarySerializer

from .models import Product, StockAdjustment


class ProductSerializer(serializers.ModelSerializer):
    # CharField trims surrounding whitespace and rejects blanks by default.
    name = serializers.CharField(max_length=200)
    sku = serializers.CharField(max_length=64)
    unit_price = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        error_messages={"max_decimal_places": "Unit price can have at most 2 decimal places."},
    )
    stock_quantity = serializers.IntegerField(
        min_value=0,
        required=False,
        error_messages={
            "min_value": "Stock quantity cannot be negative.",
            "invalid": "Stock quantity must be a whole number.",
        },
    )
    reorder_level = serializers.IntegerField(
        min_value=0,
        required=False,
        error_messages={
            "min_value": "Reorder level cannot be negative.",
            "invalid": "Reorder level must be a whole number.",
        },
    )
    is_low_stock = serializers.BooleanField(read_only=True)

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "sku",
            "description",
            "category",
            "unit_price",
            "stock_quantity",
            "reorder_level",
            "is_active",
            "is_low_stock",
            "created_at",
            "updated_at",
        ]
        # Activation state changes only through the deactivate/activate actions.
        read_only_fields = ["is_active", "created_at", "updated_at"]

    def validate_sku(self, value: str) -> str:
        qs = Product.objects.filter(sku__iexact=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                f"A product with SKU '{value}' already exists (SKUs are case-insensitive)."
            )
        return value

    def validate_unit_price(self, value: Decimal) -> Decimal:
        if value <= 0:
            raise serializers.ValidationError("Unit price must be greater than zero.")
        return value

    def validate_category(self, value: str) -> str:
        return value.strip()

    def validate_stock_quantity(self, value: int) -> int:
        # After creation, stock moves only via adjustments and orders so that
        # every change is recorded in the ledger.
        if self.instance is not None and value != self.instance.stock_quantity:
            raise serializers.ValidationError(
                "Stock cannot be edited directly. Use the adjust-stock action."
            )
        return value


class StockAdjustmentInputSerializer(serializers.Serializer):
    change_quantity = serializers.IntegerField(
        error_messages={
            "required": "change_quantity is required.",
            "invalid": "change_quantity must be a whole number.",
        }
    )
    reason = serializers.CharField(
        max_length=255,
        error_messages={
            "required": "A reason is required for every stock adjustment.",
            "blank": "A reason is required for every stock adjustment.",
        },
    )

    def validate_change_quantity(self, value: int) -> int:
        if value == 0:
            raise serializers.ValidationError("change_quantity must not be zero.")
        return value


class StockAdjustmentSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    changed_by = UserSummarySerializer(read_only=True)

    class Meta:
        model = StockAdjustment
        fields = [
            "id",
            "product",
            "product_sku",
            "product_name",
            "previous_quantity",
            "change_quantity",
            "new_quantity",
            "reason",
            "changed_by",
            "changed_at",
        ]
        read_only_fields = fields
