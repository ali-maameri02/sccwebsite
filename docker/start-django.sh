#!/bin/sh
set -eu

python manage.py migrate --noinput
python manage.py bootstrap_superuser
unset DJANGO_SUPERUSER_PASSWORD
exec gunicorn config.wsgi:application \
  --bind "0.0.0.0:${PORT:-10000}" \
  --workers "${WEB_CONCURRENCY:-2}" \
  --threads 2 \
  --access-logfile -
