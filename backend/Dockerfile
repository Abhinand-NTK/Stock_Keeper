FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
# collectstatic only reads settings, so a throwaway key is enough at build time.
RUN DJANGO_SECRET_KEY=build-only-collectstatic-key python manage.py collectstatic --noinput \
    && useradd --create-home --uid 10001 app \
    && chown -R app /app
USER app

EXPOSE 8000
# Apply migrations, load demo data only when SEED_DEMO=true, then serve with gunicorn.
# Required at runtime: DJANGO_SECRET_KEY, DJANGO_ALLOWED_HOSTS, DATABASE_URL.
CMD ["sh", "-c", "python manage.py migrate --noinput && if [ \"$SEED_DEMO\" = \"true\" ]; then python manage.py seed_demo; fi && exec gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers ${GUNICORN_WORKERS:-3} --access-logfile -"]
