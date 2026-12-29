FROM php:8.4-fpm

RUN apt-get update && apt-get install -y --no-install-recommends nginx \
    && docker-php-ext-install pdo_mysql mysqli \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app/NATIVE-LMS-Student

COPY docker/opcache.ini /usr/local/etc/php/conf.d/zz-denso-opcache.ini
COPY docker/php-fpm.conf /usr/local/etc/php-fpm.d/zz-denso.conf
COPY docker/nginx.conf /etc/nginx/denso-nginx.conf
COPY docker/entrypoint.sh /usr/local/bin/denso-student-entrypoint.sh

COPY composer.json index.php ./
COPY api ./api
COPY Controllers ./Controllers
COPY Core ./Core
COPY Models ./Models
COPY Views ./Views
COPY includes ./includes
COPY lang ./lang
COPY database ./database
COPY public ./public

RUN chmod 755 /usr/local/bin/denso-student-entrypoint.sh \
    && mkdir -p /app/NATIVE-LMS-Student/public/uploads \
    && chown -R www-data:www-data /app/NATIVE-LMS-Student/public/uploads

USER www-data

EXPOSE 8082

CMD ["/usr/local/bin/denso-student-entrypoint.sh"]
