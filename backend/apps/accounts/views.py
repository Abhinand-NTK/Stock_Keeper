from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenBlacklistView, TokenObtainPairView, TokenRefreshView

from .serializers import MeSerializer


class MeView(APIView):
    """The authenticated user, their role and capability list."""

    @extend_schema(responses=MeSerializer)
    def get(self, request):
        return Response(MeSerializer(request.user).data)


class _AuthEndpoint:
    """Auth endpoints never need a bearer token, and are rate limited per client IP.

    Skipping authentication means a stale access token sent along with the
    request cannot turn a login, refresh or logout into a 401.
    """

    authentication_classes: list = []
    throttle_classes = [ScopedRateThrottle]


class LoginView(_AuthEndpoint, TokenObtainPairView):
    """Exchange username and password for an access and refresh token."""

    throttle_scope = "auth_login"


class RefreshView(_AuthEndpoint, TokenRefreshView):
    """Exchange a refresh token for a new access token and a new refresh token.

    The submitted refresh token is blacklisted, so each one works only once.
    """

    throttle_scope = "auth_token"


class LogoutView(_AuthEndpoint, TokenBlacklistView):
    """Blacklist a refresh token so it can no longer be used."""

    throttle_scope = "auth_token"
