FROM php:8.4-cli

RUN docker-php-ext-install pdo_mysql mysqli

WORKDIR /app/NATIVE-LMS-Student

COPY . .

EXPOSE 8082

CMD ["php", "-S", "0.0.0.0:8082", "-t", "public", "public/router.php"]
