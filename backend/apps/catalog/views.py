from django.db.models import F
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import ActionCapability
from apps.accounts.roles import Cap, scope_products

from . import services
from .filters import ProductFilter, StockAdjustmentFilter
from .models import Product, StockAdjustment
from .serializers import (
    ProductSerializer,
    StockAdjustmentInputSerializer,
    StockAdjustmentSerializer,
)


class ProductViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Product catalogue. Products are never hard-deleted through the API."""

    serializer_class = ProductSerializer
    permission_classes = [ActionCapability]
    action_capabilities = {
        "list": Cap.PRODUCT_VIEW,
        "retrieve": Cap.PRODUCT_VIEW,
        "categories": Cap.PRODUCT_VIEW,
        "low_stock": Cap.PRODUCT_VIEW,
        "create": Cap.PRODUCT_MANAGE,
        "update": Cap.PRODUCT_MANAGE,
        "partial_update": Cap.PRODUCT_MANAGE,
        "deactivate": Cap.PRODUCT_MANAGE,
        "activate": Cap.PRODUCT_MANAGE,
        "adjust_stock": Cap.STOCK_ADJUST,
    }
    filterset_class = ProductFilter
    search_fields = ["name", "sku"]  # icontains => partial, case-insensitive
    ordering_fields = ["name", "sku", "category", "unit_price", "stock_quantity", "created_at"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return scope_products(Product.objects.all(), self.request.user)

    def perform_create(self, serializer):
        serializer.instance = services.create_product(
            data=dict(serializer.validated_data), user=self.request.user
        )

    @extend_schema(request=None, responses=ProductSerializer)
    @action(detail=True, methods=["post"])
    def deactivate(self, request, pk=None):
        product = services.set_active(product=self.get_object(), active=False)
        return Response(self.get_serializer(product).data)

    @extend_schema(request=None, responses=ProductSerializer)
    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        product = services.set_active(product=self.get_object(), active=True)
        return Response(self.get_serializer(product).data)

    @extend_schema(request=StockAdjustmentInputSerializer, responses={201: StockAdjustmentSerializer})
    @action(detail=True, methods=["post"], url_path="adjust-stock")
    def adjust_stock(self, request, pk=None):
        product = self.get_object()
        payload = StockAdjustmentInputSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        adjustment = services.adjust_stock(
            product_id=product.pk,
            change=payload.validated_data["change_quantity"],
            reason=payload.validated_data["reason"],
            user=request.user,
        )
        return Response(StockAdjustmentSerializer(adjustment).data, status=status.HTTP_201_CREATED)

    @extend_schema(responses={200: {"type": "array", "items": {"type": "string"}}})
    @action(detail=False, methods=["get"], pagination_class=None, filter_backends=[])
    def categories(self, request):
        values = (
            self.get_queryset()
            .exclude(category="")
            .order_by("category")
            .values_list("category", flat=True)
            .distinct()
        )
        return Response(list(values))

    @action(detail=False, methods=["get"], url_path="low-stock")
    def low_stock(self, request):
        """Active products at or below their reorder level, most urgent first."""
        queryset = (
            self.get_queryset()
            .filter(is_active=True, stock_quantity__lte=F("reorder_level"))
            .order_by(F("stock_quantity") - F("reorder_level"), "id")
        )
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(self.get_serializer(page, many=True).data)


class StockAdjustmentViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only stock adjustment ledger."""

    serializer_class = StockAdjustmentSerializer
    permission_classes = [ActionCapability]
    action_capabilities = {"list": Cap.STOCK_VIEW, "retrieve": Cap.STOCK_VIEW}
    queryset = StockAdjustment.objects.select_related("product", "changed_by")
    filterset_class = StockAdjustmentFilter
    search_fields = ["product__sku", "product__name", "reason"]
    ordering_fields = ["changed_at"]
    ordering = ["-changed_at"]
