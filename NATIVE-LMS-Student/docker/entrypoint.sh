#!/bin/sh
set -eu
mkdir -p /tmp/nginx_client_body /tmp/nginx_proxy /tmp/nginx_fastcgi /tmp/nginx_uwsgi /tmp/nginx_scgi
rm -f /tmp/php-fpm.sock
php-fpm -D
exec nginx -c /etc/nginx/denso-nginx.conf -g "daemon off;"
