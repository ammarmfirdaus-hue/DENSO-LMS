<?php

declare(strict_types=1);

require_once __DIR__ . '/Config.php';
/**
 * Returns the shared UTC-pinned PDO MySQL connection with native prepared statements.
 */
if (!function_exists('db')) {
    function db(): PDO
    {
        static $pdo = null;
        if (!($pdo instanceof PDO)) {
            $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);
            $initCommandAttribute = defined('Pdo\\Mysql::ATTR_INIT_COMMAND')
                ? constant('Pdo\\Mysql::ATTR_INIT_COMMAND')
                : PDO::MYSQL_ATTR_INIT_COMMAND;
            $pdo = new PDO($dsn, DB_USER, DB_PASSWORD, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
                $initCommandAttribute => "SET time_zone = '+00:00'"
            ]);
        }
        return $pdo;
    }

}
