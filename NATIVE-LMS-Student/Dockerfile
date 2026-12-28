FROM php:8.4-cli

RUN docker-php-ext-install pdo_mysql mysqli

WORKDIR /app/NATIVE-LMS-Student

ENV PHP_CLI_SERVER_WORKERS=1024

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

RUN mkdir -p /app/NATIVE-LMS-Student/public/uploads && chown -R www-data:www-data /app/NATIVE-LMS-Student/public/uploads

USER www-data

EXPOSE 8082

CMD ["php", "-d", "memory_limit=256M", "-d", "opcache.enable_cli=1", "-d", "opcache.memory_consumption=192", "-d", "opcache.max_accelerated_files=20000", "-d", "opcache.interned_strings_buffer=16", "-S", "0.0.0.0:8082", "-t", "public", "public/router.php"]
