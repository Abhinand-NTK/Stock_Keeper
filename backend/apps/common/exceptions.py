"""
Consistent JSON error responses.

Every error leaving the API has the shape::

    {"code": "<machine_code>", "message": "<human readable>", "details": <any>}

Business-rule violations are raised from the service layer as ``BusinessError``
subclasses; validation errors, auth errors and 404s come from DRF and are
normalised here. Unexpected exceptions are logged and returned as a generic
500 so stack traces and raw exception text never reach the client.
"""

from __future__ import annotations

import logging
from typing import Any

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.serializers import as_serializer_error
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger("apps.errors")


class BusinessError(exceptions.APIException):
    """A request that is well-formed but breaks a business rule."""

    status_code = status.HTTP_409_CONFLICT
    default_code = "business_rule_violation"
    default_detail = "The request violates a business rule."

    def __init__(self, message: str | None = None, *, code: str | None = None, details: Any = None):
        super().__init__(detail=message or self.default_detail, code=code or self.default_code)
        self.error_code = code or self.default_code
        self.details = details


class InsufficientStock(BusinessError):
    default_code = "insufficient_stock"
    default_detail = "Not enough stock to confirm the order."


class InvalidStatusTransition(BusinessError):
    default_code = "invalid_status_transition"
    default_detail = "This status change is not allowed."


class OrderNotEditable(BusinessError):
    default_code = "order_not_editable"
    default_detail = "Only draft orders can be modified."


class InactiveEntity(BusinessError):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "inactive_entity"
    default_detail = "An inactive record cannot be used."


class InvalidStockAdjustment(BusinessError):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "invalid_stock_adjustment"
    default_detail = "The stock adjustment is not valid."


def _first_message(detail: Any, prefix: str = "") -> str | None:
    """Return a readable "field: message" string for the first error found."""
    if isinstance(detail, dict):
        for key, value in detail.items():
            label = "" if key == "non_field_errors" else str(key)
            nested_prefix = f"{prefix}.{label}" if prefix and label else (prefix or label)
            found = _first_message(value, nested_prefix)
            if found:
                return found
    elif isinstance(detail, list):
        for index, value in enumerate(detail):
            # Lists of dicts are nested serializers (e.g. order items).
            nested_prefix = f"{prefix}[{index}]" if isinstance(value, dict) else prefix
            found = _first_message(value, nested_prefix)
            if found:
                return found
    elif detail:
        return f"{prefix}: {detail}" if prefix else str(detail)
    return None


def _payload(code: str, message: str, details: Any = None) -> dict:
    return {"code": code, "message": message, "details": details}


def api_exception_handler(exc: Exception, context: dict) -> Response:
    # Convert Django-level exceptions into DRF equivalents.
    if isinstance(exc, DjangoValidationError):
        exc = exceptions.ValidationError(as_serializer_error(exc))
    elif isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()

    if isinstance(exc, BusinessError):
        return Response(
            _payload(exc.error_code, str(exc.detail), exc.details), status=exc.status_code
        )

    if isinstance(exc, exceptions.ValidationError):
        message = _first_message(exc.detail) or "Invalid input."
        return Response(
            _payload("validation_error", message, exc.detail), status=status.HTTP_400_BAD_REQUEST
        )

    if isinstance(exc, IntegrityError):
        # Usually a unique constraint lost to a concurrent request after the
        # serializer's own uniqueness check passed.
        logger.warning("Integrity error: %s", exc)
        return Response(
            _payload("conflict", "The change conflicts with existing data. Please retry."),
            status=status.HTTP_409_CONFLICT,
        )

    response = drf_exception_handler(exc, context)
    if response is not None and isinstance(exc, exceptions.APIException):
        detail = exc.detail
        if isinstance(detail, dict) and "detail" in detail:
            # SimpleJWT wraps token errors as {"detail": ..., "code": ...}.
            response.data = _payload(
                str(detail.get("code", exc.default_code)), str(detail["detail"])
            )
            return response
        code = exc.get_codes() if not isinstance(detail, (dict, list)) else exc.default_code
        message = str(detail) if not isinstance(detail, (dict, list)) else (
            _first_message(detail) or str(exc.default_detail)
        )
        details = detail if isinstance(detail, (dict, list)) else None
        response.data = _payload(str(code), message, details)
        return response

    logger.exception("Unhandled API error", exc_info=exc)
    return Response(
        _payload("server_error", "An unexpected error occurred. Please try again later."),
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
