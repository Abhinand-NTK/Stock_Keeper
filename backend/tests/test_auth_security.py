"""Login rate limiting, refresh-token rotation/blacklisting, logout and safe defaults."""

import os
import subprocess
import sys
from pathlib import Path

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from rest_framework.throttling import ScopedRateThrottle

BACKEND_DIR = Path(__file__).resolve().parent.parent


def clean_env() -> dict[str, str]:
    """Environment without any DJANGO_* settings and without loading backend/.env."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("DJANGO_")}
    env["DJANGO_ENV_FILE"] = os.devnull
    return env


def login(client, password="pw"):
    return client.post("/api/auth/token/", {"username": "sales", "password": password}, format="json")


@pytest.fixture
def low_login_limit(monkeypatch):
    rates = {**ScopedRateThrottle.THROTTLE_RATES, "auth_login": "3/minute"}
    monkeypatch.setattr(ScopedRateThrottle, "THROTTLE_RATES", rates)


class TestLoginRateLimit:
    def test_repeated_attempts_are_throttled(self, client_for, sales_user, low_login_limit):
        client = client_for(None)
        assert [login(client, "wrong").status_code for _ in range(3)] == [401, 401, 401]
        res = login(client)  # even the correct password is refused once throttled
        assert res.status_code == 429
        assert res.data["code"] == "throttled"
        assert "Retry-After" in res.headers

    def test_spoofed_forwarded_for_does_not_reset_the_limit(self, client_for, sales_user, low_login_limit):
        client = client_for(None)
        codes = [
            client.post(
                "/api/auth/token/",
                {"username": "sales", "password": "wrong"},
                format="json",
                HTTP_X_FORWARDED_FOR=f"10.0.0.{i}",
            ).status_code
            for i in range(4)
        ]
        assert codes == [401, 401, 401, 429]

    def test_stale_bearer_token_does_not_block_login(self, client_for, sales_user):
        client = client_for(None)
        client.credentials(HTTP_AUTHORIZATION="Bearer expired-or-garbage")
        assert login(client).status_code == 200


class TestRefreshRotation:
    def test_refresh_rotates_and_old_token_is_rejected(self, client_for, sales_user):
        client = client_for(None)
        first = login(client).data["refresh"]

        res = client.post("/api/auth/token/refresh/", {"refresh": first}, format="json")
        assert res.status_code == 200
        assert {"access", "refresh"} <= set(res.data)
        assert res.data["refresh"] != first

        replay = client.post("/api/auth/token/refresh/", {"refresh": first}, format="json")
        assert replay.status_code == 401

        again = client.post("/api/auth/token/refresh/", {"refresh": res.data["refresh"]}, format="json")
        assert again.status_code == 200

    def test_logout_blacklists_refresh_token(self, client_for, sales_user):
        client = client_for(None)
        refresh = login(client).data["refresh"]

        assert client.post("/api/auth/logout/", {"refresh": refresh}, format="json").status_code == 200
        res = client.post("/api/auth/token/refresh/", {"refresh": refresh}, format="json")
        assert res.status_code == 401


class TestSafeDefaults:
    def test_seed_demo_refuses_when_debug_is_off(self, db, settings):
        settings.DEBUG = False
        with pytest.raises(CommandError, match="DEBUG off"):
            call_command("seed_demo")

    @pytest.mark.parametrize("key", [None, "change-me"])
    def test_settings_refuse_missing_secret_key_without_debug(self, key):
        env = clean_env()
        env["DJANGO_SETTINGS_MODULE"] = "config.settings"
        if key is not None:
            env["DJANGO_SECRET_KEY"] = key
        result = subprocess.run(
            [sys.executable, "-c", "import django; django.setup()"],
            cwd=BACKEND_DIR,
            env=env,
            capture_output=True,
            text=True,
        )
        assert result.returncode != 0
        assert "DJANGO_SECRET_KEY must be set" in result.stderr

    def test_debug_defaults_to_off(self):
        env = clean_env()
        env.update(DJANGO_SETTINGS_MODULE="config.settings", DJANGO_SECRET_KEY="x" * 60)
        result = subprocess.run(
            [sys.executable, "-c", "import django; django.setup(); from django.conf import settings as s; "
             "print(s.DEBUG, s.SECURE_SSL_REDIRECT, s.SECURE_HSTS_SECONDS, s.SESSION_COOKIE_SECURE)"],
            cwd=BACKEND_DIR,
            env=env,
            capture_output=True,
            text=True,
        )
        assert result.stdout.split() == ["False", "True", "31536000", "True"], result.stderr
