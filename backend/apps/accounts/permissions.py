"""
Reusable DRF permission classes built on the capability matrix in ``roles.py``.

Views declare *what* an action needs, never *who* may do it::

    class OrderViewSet(...):
        permission_classes = [ActionCapability]
        action_capabilities = {"list": Cap.ORDER_VIEW, "confirm": Cap.ORDER_CONFIRM}

Unauthenticated requests are rejected by ``IsAuthenticated`` first (401);
authenticated users lacking the capability get 403.
"""

from rest_framework.permissions import BasePermission, IsAuthenticated

from .roles import Cap, has_capability


class ActionCapability(IsAuthenticated):
    """Looks up the capability for the current viewset action.

    An action missing from ``action_capabilities`` is denied, so a newly added
    endpoint is closed by default until someone decides who may use it.
    """

    message = "You do not have permission to perform this action."

    def has_permission(self, request, view) -> bool:
        if not super().has_permission(request, view):
            return False
        action = getattr(view, "action", None)
        if action is None:
            # The HTTP method is not routed to any action on this viewset
            # (e.g. DELETE). Let DRF answer 405 Method Not Allowed.
            return True
        mapping: dict[str, Cap] = getattr(view, "action_capabilities", {})
        capability = mapping.get(action)
        if capability is None:
            return False
        return has_capability(request.user, capability)


def require(capability: Cap) -> type[BasePermission]:
    """Build a permission class for views that need a single capability."""

    class _RequiresCapability(IsAuthenticated):
        message = "You do not have permission to perform this action."

        def has_permission(self, request, view) -> bool:
            return super().has_permission(request, view) and has_capability(
                request.user, capability
            )

    _RequiresCapability.__name__ = f"Requires_{capability.value.replace('.', '_')}"
    return _RequiresCapability
