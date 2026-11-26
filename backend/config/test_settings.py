"""Settings for the test suite: production settings with test-only values filled in."""

import os

os.environ.setdefault("DJANGO_SECRET_KEY", "test-only-secret-key-not-used-anywhere-else-0123456789")
# The test client speaks plain HTTP; HTTPS redirects are covered by `manage.py check --deploy`.
os.environ.setdefault("DJANGO_SECURE_SSL_REDIRECT", "false")

from .settings import *  # noqa: E402,F403
