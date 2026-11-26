from django.contrib.auth import get_user_model
from rest_framework import serializers

from .roles import capabilities_for, get_role


class MeSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    capabilities = serializers.SerializerMethodField()
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = get_user_model()
        fields = ["id", "username", "email", "full_name", "role", "capabilities"]

    def get_role(self, user) -> str | None:
        role = get_role(user)
        return role.value if role else None

    def get_capabilities(self, user) -> list[str]:
        return capabilities_for(user)

    def get_full_name(self, user) -> str:
        return user.get_full_name() or user.username


class UserSummarySerializer(serializers.ModelSerializer):
    """Compact user reference used inside orders, history and adjustments."""

    full_name = serializers.SerializerMethodField()

    class Meta:
        model = get_user_model()
        fields = ["id", "username", "full_name"]

    def get_full_name(self, user) -> str:
        return user.get_full_name() or user.username
