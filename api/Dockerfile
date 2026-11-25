# syntax=docker/dockerfile:1
#
# AssignGuard API: one container running nginx + php-fpm + queue worker + scheduler (supervisord).
# Build:  docker build -t assignguard-api ./api
# Run:    docker run --env-file api/.env.production -p 8080:8080 assignguard-api
#
# Debian (not Alpine) on purpose: glibc iconv is what smalot/pdfparser expects; musl iconv breaks some PDFs.

ARG PHP_VERSION=8.4

############################
# base: PHP + extensions
############################
FROM php:${PHP_VERSION}-fpm-bookworm AS base

RUN set -eux; \
    savedAptMark="$(apt-mark showmanual)"; \
    apt-get update; \
    apt-get install -y --no-install-recommends libpq-dev libzip-dev libicu-dev; \
    docker-php-ext-configure intl; \
    docker-php-ext-install -j"$(nproc)" pdo_pgsql pgsql zip intl bcmath pcntl opcache; \
    # keep only the runtime libraries the compiled extensions link against
    apt-mark auto '.*' > /dev/null; \
    [ -z "$savedAptMark" ] || apt-mark manual $savedAptMark; \
    find /usr/local/lib/php/extensions -type f -name '*.so' -exec ldd '{}' ';' \
      | awk '/=>/ { so = $(NF-1); if (index(so, "/usr/local/") == 1) { next }; gsub("^/(usr/)?", "", so); print so }' \
      | sort -u | xargs -r dpkg-query --search | cut -d: -f1 | sort -u | xargs -r apt-mark manual; \
    apt-get purge -y --auto-remove -o APT::AutoRemove::RecommendsImportant=false; \
    rm -rf /var/lib/apt/lists/*; \
    php -m | grep -qiE '^pdo_pgsql$'; php -m | grep -qiE '^intl$'; php -m | grep -qiE '^zip$'

############################
# vendor: composer install (no dev) on the same PHP build, so platform checks match production
############################
FROM base AS vendor

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
ENV COMPOSER_ALLOW_SUPERUSER=1 COMPOSER_NO_INTERACTION=1

RUN apt-get update && apt-get install -y --no-install-recommends git unzip && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-progress

COPY . .
RUN mkdir -p bootstrap/cache storage/framework/cache storage/framework/sessions storage/framework/views storage/logs \
    && composer dump-autoload --no-dev --optimize \
    && composer check-platform-reqs --no-dev

############################
# runtime
############################
FROM base AS runtime

RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends nginx supervisor; \
    rm -rf /var/lib/apt/lists/*; \
    rm -f /etc/nginx/sites-enabled/default; \
    # the official image's pool config sets user/group, which only root may do; ours replaces it
    rm -f /usr/local/etc/php-fpm.d/www.conf.default /usr/local/etc/php-fpm.d/zz-docker.conf

ENV APP_ENV=production \
    APP_DEBUG=false \
    LOG_CHANNEL=stderr \
    PORT=8080 \
    UPLOAD_MAX_MB=25 \
    POST_MAX_MB=26 \
    PHP_MEMORY_LIMIT=512M

COPY docker/php/php.ini        /usr/local/etc/php/conf.d/zz-assignguard.ini
COPY docker/php/opcache.ini    /usr/local/etc/php/conf.d/zz-opcache.ini
COPY docker/php/www.conf       /usr/local/etc/php-fpm.d/www.conf
COPY docker/nginx/nginx.conf.template /etc/nginx/nginx.conf.template
COPY docker/supervisord.conf   /etc/supervisor/supervisord.conf
COPY docker/entrypoint.sh      /usr/local/bin/entrypoint
COPY docker/wait-for-db.php    /usr/local/bin/wait-for-db.php

WORKDIR /var/www/html
COPY --from=vendor --chown=www-data:www-data /app /var/www/html

RUN set -eux; \
    chmod +x /usr/local/bin/entrypoint; \
    sed -i 's/\r$//' /usr/local/bin/entrypoint; \
    mkdir -p storage/app/private storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache /tmp/nginx; \
    chown -R www-data:www-data storage bootstrap/cache /tmp/nginx; \
    chmod -R ug+rwX storage bootstrap/cache

USER www-data

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD curl -fsS "http://127.0.0.1:${PORT:-8080}/up" > /dev/null || exit 1

ENTRYPOINT ["/usr/local/bin/entrypoint"]
CMD ["/usr/bin/supervisord", "-c", "/etc/supervisor/supervisord.conf"]
