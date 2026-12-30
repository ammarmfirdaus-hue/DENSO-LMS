<?php

declare(strict_types=1);

require_once __DIR__ . '/Config.php';
/**
 * Returns the shared UTC-pinned PDO MySQL connection with native prepared statements.
 */
if (!function_exists('dbMysqlAttr')) {
    function dbMysqlAttr(string $pdoMysqlConst, int $legacyAttr): int
    {
        return defined($pdoMysqlConst) ? (int) constant($pdoMysqlConst) : $legacyAttr;
    }
}

if (!function_exists('dbConnectionOptions')) {
    function dbConnectionOptions(): array
    {
        $initCommandAttr = dbMysqlAttr('Pdo\\Mysql::ATTR_INIT_COMMAND', PDO::MYSQL_ATTR_INIT_COMMAND);
        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            $initCommandAttr => "SET time_zone = '+00:00'",
        ];
        if (PHP_SAPI !== 'cli' && strtolower((string) (getenv('DB_PERSISTENT') ?: '')) === 'true') {
            $options[PDO::ATTR_PERSISTENT] = true;
        }
        if (!defined('DB_SSL') || DB_SSL !== 'true') {
            return $options;
        }
        $sslCaAttr = dbMysqlAttr('Pdo\\Mysql::ATTR_SSL_CA', PDO::MYSQL_ATTR_SSL_CA);
        $sslVerifyAttr = dbMysqlAttr('Pdo\\Mysql::ATTR_SSL_VERIFY_SERVER_CERT', PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT);
        if (defined('DB_SSL_CA') && DB_SSL_CA !== '') {
            $options[$sslCaAttr] = DB_SSL_CA;
        }
        $options[$sslVerifyAttr] = !defined('DB_SSL_VERIFY') || DB_SSL_VERIFY !== 'false';
        return $options;
    }
}

if (!function_exists('db')) {
    function db(): PDO
    {
        static $pdo = null;
        if (!($pdo instanceof PDO)) {
            $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);
            $pdo = new PDO($dsn, DB_USER, DB_PASSWORD, dbConnectionOptions());
        }
        return $pdo;
    }
}
