from rest_framework import mixins, viewsets

from apps.accounts.permissions import ActionCapability
from apps.accounts.roles import Cap

from .models import Customer
from .serializers import CustomerSerializer


class CustomerViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Customer CRUD. Customers are deactivated via `is_active`, never deleted."""

    queryset = Customer.objects.all()
    serializer_class = CustomerSerializer
    permission_classes = [ActionCapability]
    action_capabilities = {
        action: Cap.CUSTOMER_MANAGE
        for action in ("list", "retrieve", "create", "update", "partial_update")
    }
    filterset_fields = ["is_active"]
    search_fields = ["name", "email", "phone"]
    ordering_fields = ["name", "email", "created_at"]
    ordering = ["-created_at"]
