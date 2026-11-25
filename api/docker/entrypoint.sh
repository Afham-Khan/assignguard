#!/bin/sh
# Container start: render nginx config, cache Laravel config/routes/events, wait for PostgreSQL, migrate, then exec CMD.
# Env knobs: PORT (8080), UPLOAD_MAX_MB (25), RUN_MIGRATIONS (true), DB_WAIT_SECONDS (60).
set -eu

cd /var/www/html

PORT="${PORT:-8080}"
UPLOAD_MAX_MB="${UPLOAD_MAX_MB:-25}"
POST_MAX_MB=$((UPLOAD_MAX_MB + 1))
export PORT UPLOAD_MAX_MB POST_MAX_MB

log() { echo "[entrypoint] $*" >&2; }

if [ -z "${APP_KEY:-}" ]; then
    log "APP_KEY is not set. Generate one locally with: php artisan key:generate --show"
    exit 1
fi

mkdir -p /tmp/nginx storage/app/private storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs
sed -e "s/__PORT__/${PORT}/g" -e "s/__BODY_MAX_MB__/${POST_MAX_MB}/g" /etc/nginx/nginx.conf.template > /tmp/nginx/nginx.conf

# Caches are built from the real runtime environment, never baked into the image.
php artisan config:cache
php artisan route:cache
php artisan event:cache
php artisan view:cache >/dev/null 2>&1 || true

php /usr/local/bin/wait-for-db.php "${DB_WAIT_SECONDS:-60}"

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
    php artisan migrate --force --no-interaction
fi

log "ready: nginx on :${PORT}, uploads up to ${UPLOAD_MAX_MB} MB"
exec "$@"
