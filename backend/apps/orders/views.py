from django.db.models import Count, Prefetch
from drf_spectacular.utils import OpenApiResponse, extend_schema, extend_schema_view
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import ActionCapability
from apps.accounts.roles import Cap, scope_orders

from . import services
from .filters import OrderFilter
from .models import Order, OrderItem
from .serializers import (
    OrderDetailSerializer,
    OrderHistorySerializer,
    OrderListSerializer,
    OrderWriteSerializer,
)

_transition_schema = extend_schema(
    request=None,
    responses={
        200: OrderDetailSerializer,
        409: OpenApiResponse(description="Invalid status transition or insufficient stock"),
    },
)


@extend_schema_view(
    create=extend_schema(request=OrderWriteSerializer, responses={201: OrderDetailSerializer}),
    update=extend_schema(request=OrderWriteSerializer, responses=OrderDetailSerializer),
    partial_update=extend_schema(request=OrderWriteSerializer, responses=OrderDetailSerializer),
)
class OrderViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    permission_classes = [ActionCapability]
    action_capabilities = {
        "list": Cap.ORDER_VIEW,
        "retrieve": Cap.ORDER_VIEW,
        "history": Cap.ORDER_VIEW,
        "create": Cap.ORDER_EDIT,
        "update": Cap.ORDER_EDIT,
        "partial_update": Cap.ORDER_EDIT,
        "confirm": Cap.ORDER_CONFIRM,
        "ship": Cap.ORDER_SHIP,
        "deliver": Cap.ORDER_DELIVER,
        "cancel": Cap.ORDER_CANCEL,
    }
    filterset_class = OrderFilter
    search_fields = ["order_number", "customer__name", "customer__email"]
    ordering_fields = ["order_date", "created_at", "total_amount", "order_number", "status"]
    ordering = ["-created_at"]

    def get_queryset(self):
        queryset = Order.objects.select_related("customer", "created_by").annotate(
            item_count=Count("items")
        )
        if self.action != "list":
            queryset = queryset.prefetch_related(
                Prefetch("items", queryset=OrderItem.objects.select_related("product"))
            )
        # Sales users only ever see (and therefore act on) their own orders;
        # other orders return 404 rather than leaking their existence.
        return scope_orders(queryset, self.request.user)

    def get_serializer_class(self):
        if self.action == "list":
            return OrderListSerializer
        if self.action in {"create", "update", "partial_update"}:
            return OrderWriteSerializer
        return OrderDetailSerializer

    def _detail(self, order_id: int, http_status: int = status.HTTP_200_OK, **headers) -> Response:
        order = self.get_queryset().get(pk=order_id)
        return Response(OrderDetailSerializer(order).data, status=http_status, headers=headers)

    # -- draft create / edit --------------------------------------------------

    def create(self, request, *args, **kwargs):
        serializer = OrderWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = services.create_order(
            customer=serializer.validated_data["customer"],
            items=serializer.validated_data["items"],
            user=request.user,
        )
        return self._detail(order.pk, status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        order = self.get_object()
        serializer = OrderWriteSerializer(data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        services.update_draft_order(
            order_id=order.pk,
            user=request.user,
            customer=serializer.validated_data.get("customer"),
            items=serializer.validated_data.get("items"),
        )
        return self._detail(order.pk)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, partial=True, **kwargs)

    # -- lifecycle actions ------------------------------------------------------

    def _transition(self, service) -> Response:
        order = self.get_object()  # 404 for orders outside the user's scope
        result = service(order_id=order.pk, user=self.request.user)
        # The header lets clients tell an idempotent repeat from a real change.
        return self._detail(order.pk, **{"X-Idempotent-Replay": str(not result.changed).lower()})

    @_transition_schema
    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        return self._transition(services.confirm_order)

    @_transition_schema
    @action(detail=True, methods=["post"])
    def ship(self, request, pk=None):
        return self._transition(services.ship_order)

    @_transition_schema
    @action(detail=True, methods=["post"])
    def deliver(self, request, pk=None):
        return self._transition(services.deliver_order)

    @_transition_schema
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(services.cancel_order)

    @extend_schema(responses=OrderHistorySerializer(many=True))
    @action(detail=True, methods=["get"], pagination_class=None, filter_backends=[])
    def history(self, request, pk=None):
        order = self.get_object()
        entries = order.history.select_related("performed_by").order_by("performed_at", "id")
        return Response(OrderHistorySerializer(entries, many=True).data)
