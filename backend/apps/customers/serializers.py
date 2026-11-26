from rest_framework import serializers

from .models import Customer


class CustomerSerializer(serializers.ModelSerializer):
    name = serializers.CharField(
        max_length=200,
        error_messages={"required": "Customer name is required.", "blank": "Customer name is required."},
    )
    email = serializers.EmailField(
        max_length=254,
        error_messages={"invalid": "Enter a valid email address."},
    )

    class Meta:
        model = Customer
        fields = [
            "id",
            "name",
            "email",
            "phone",
            "billing_address",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def validate_email(self, value: str) -> str:
        value = value.strip()
        qs = Customer.objects.filter(email__iexact=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                f"A customer with email '{value}' already exists (emails are case-insensitive)."
            )
        return value


class CustomerSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ["id", "name", "email", "is_active"]
