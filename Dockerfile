FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app
COPY requirements.txt .
RUN python -m pip install -r requirements.txt 'gunicorn>=23,<28' \
    && groupadd --system django \
    && useradd --system --gid django django

COPY --chown=django:django backend/ .
COPY docker/start-django.sh /usr/local/bin/start-django
RUN chmod 0755 /usr/local/bin/start-django \
    && python manage.py collectstatic --noinput

USER django
EXPOSE 10000
CMD ["/usr/local/bin/start-django"]
