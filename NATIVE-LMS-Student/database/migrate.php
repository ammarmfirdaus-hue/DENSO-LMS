#!/usr/bin/env php
<?php

declare(strict_types=1);

/**
 * Laravel-style database migration and seeder CLI for the Student Portal (MySQL/MariaDB).
 *
 * Usage:
 *   php database/migrate.php status
 *   php database/migrate.php migrate        (or: up)
 *   php database/migrate.php migrate:fresh  (or: fresh)
 *   php database/migrate.php seed
 *   php database/migrate.php fresh:seed     (drops all tables, migrates, and runs DatabaseSeeder)
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$projectRoot = dirname(__DIR__);
require_once $projectRoot . '/includes/config/Database.php';

$rawCommand = strtolower((string) ($argv[1] ?? 'status'));
$commandMap = [
    'status' => 'status',
    'up' => 'migrate',
    'migrate' => 'migrate',
    'fresh' => 'fresh',
    'migrate:fresh' => 'fresh',
    'seed' => 'seed',
    'db:seed' => 'seed',
    'fresh:seed' => 'fresh:seed',
    'migrate:fresh:seed' => 'fresh:seed',
];

if (!isset($commandMap[$rawCommand])) {
    fwrite(STDERR, "Usage: php database/migrate.php <status|migrate|migrate:fresh|seed|fresh:seed>\n");
    exit(2);
}

$command = $commandMap[$rawCommand];
$dbName = DB_NAME;

function assertSafeFreshDb(string $name): void
{
    if (preg_match('/(^|[_-])(prod|production|live)([_-]|$)/i', $name)) {
        fwrite(STDERR, "Refusing to run destructive command on production-like database '{$name}'.\n");
        exit(2);
    }
}

/** @return array<int, array{name: string, sql: string}> */
function loadMigrations(string $dir): array
{
    $files = array_values(array_filter(
        scandir($dir) ?: [],
        static fn (string $name): bool => (bool) preg_match('/^\d{4}_\d{2}_\d{2}_\d{6}_[a-z0-9_-]+\.sql$/i', $name)
    ));
    sort($files, SORT_STRING);

    $migrations = [];
    foreach ($files as $name) {
        $sql = file_get_contents($dir . '/' . $name);
        if ($sql === false) {
            throw new RuntimeException("Unable to read migration file: {$name}");
        }
        $sql = (string) preg_replace('/^\xEF\xBB\xBF/', '', $sql);
        $migrations[] = ['name' => $name, 'sql' => $sql];
    }
    return $migrations;
}

function connectMigrator(): PDO
{
    $host = (string) (getenv('MIGRATION_STUDENT_DB_HOST') ?: getenv('DB_HOST') ?: DB_HOST);
    $port = (string) (getenv('MIGRATION_STUDENT_DB_PORT') ?: getenv('DB_PORT') ?: DB_PORT);
    $user = (string) (getenv('MIGRATION_STUDENT_DB_USER') ?: getenv('DB_USER') ?: DB_USER);
    $pass = getenv('MIGRATION_STUDENT_DB_PASSWORD');
    if ($pass === false) {
        $pass = getenv('DB_PASSWORD');
    }
    if ($pass === false) {
        $pass = DB_PASSWORD;
    }

    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, DB_NAME);
    return new PDO($dsn, $user, (string) $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => true,
        PDO::MYSQL_ATTR_MULTI_STATEMENTS => true,
    ]);
}

function ensureMigrationsTable(PDO $pdo): void
{
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS schema_migrations (
            migration_name VARCHAR(255) NOT NULL PRIMARY KEY,
            applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );
}

function dropAllTables(PDO $pdo, string $dbName): void
{
    assertSafeFreshDb($dbName);
    $rows = $pdo->query('SHOW FULL TABLES')->fetchAll(PDO::FETCH_NUM);
    $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
    foreach ($rows as $row) {
        $tableName = str_replace('`', '``', (string) $row[0]);
        $tableType = (string) ($row[1] ?? 'BASE TABLE');
        if ($tableType === 'VIEW') {
            $pdo->exec("DROP VIEW IF EXISTS `{$tableName}`");
        } else {
            $pdo->exec("DROP TABLE IF EXISTS `{$tableName}`");
        }
    }
    $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
    echo 'FRESH    student  dropped ' . count($rows) . " objects in {$dbName}\n";
}

function runMigrations(PDO $pdo, string $migrationsDir): void
{
    ensureMigrationsTable($pdo);
    $applied = $pdo->query('SELECT migration_name FROM schema_migrations')->fetchAll(PDO::FETCH_COLUMN);
    $appliedSet = array_flip(array_map('strval', $applied));

    $files = loadMigrations($migrationsDir);
    $count = 0;
    $recordStmt = $pdo->prepare('INSERT INTO schema_migrations (migration_name) VALUES (:name)');

    foreach ($files as $file) {
        if (isset($appliedSet[$file['name']])) {
            continue;
        }
        try {
            $stmt = $pdo->query($file['sql']);
            if ($stmt !== false) {
                while ($stmt->nextRowset()) {
                    // Drain all multi-statement result sets before recording migration.
                }
                $stmt->closeCursor();
            }
            $recordStmt->execute(['name' => $file['name']]);
            echo "APPLIED  student  {$file['name']}\n";
            $count++;
        } catch (Throwable $e) {
            throw new RuntimeException("student migration {$file['name']} failed: " . $e->getMessage(), 0, $e);
        }
    }

    if ($count === 0) {
        echo "NOTHING  student  all migrations already applied\n";
    }
}

function showStatus(PDO $pdo, string $migrationsDir): void
{
    ensureMigrationsTable($pdo);
    $applied = $pdo->query('SELECT migration_name FROM schema_migrations')->fetchAll(PDO::FETCH_COLUMN);
    $appliedSet = array_flip(array_map('strval', $applied));

    foreach (loadMigrations($migrationsDir) as $file) {
        $label = isset($appliedSet[$file['name']]) ? 'DONE' : 'PENDING';
        echo "{$label}\tstudent\t{$file['name']}\n";
    }
}

$migrationsDir = __DIR__ . '/migrations';
$pdo = connectMigrator();

if ($command === 'status') {
    showStatus($pdo, $migrationsDir);
    exit(0);
}

if ($command === 'fresh' || $command === 'fresh:seed') {
    dropAllTables($pdo, $dbName);
    runMigrations($pdo, $migrationsDir);
}

if ($command === 'migrate') {
    runMigrations($pdo, $migrationsDir);
}

if ($command === 'seed' || $command === 'fresh:seed') {
    require_once __DIR__ . '/seeders/DatabaseSeeder.php';
    runStudentDatabaseSeeder($pdo);
}
