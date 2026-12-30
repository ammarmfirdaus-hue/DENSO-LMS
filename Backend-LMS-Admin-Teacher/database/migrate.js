#!/usr/bin/env node
'use strict';

/**
 * Laravel-style database migration and seeder CLI for the Admin/Teacher/Reviewer API (SQL Server).
 *
 * Usage:
 *   node database/migrate.js status
 *   node database/migrate.js migrate        (or: up)
 *   node database/migrate.js migrate:fresh  (or: fresh)
 *   node database/migrate.js seed
 *   node database/migrate.js fresh:seed     (drops all tables, migrates, and runs DatabaseSeeder)
 */

const fs = require('node:fs');
const path = require('node:path');

const dbRoot = __dirname;
const backendRoot = path.resolve(dbRoot, '..');
require('dotenv').config({ path: path.join(backendRoot, '.env') });

const sql = require('mssql');
const env = require(path.join(backendRoot, 'src', 'config', 'env'));

const rawCommand = String(process.argv[2] || 'status').toLowerCase();
const COMMAND_MAP = {
  status: 'status',
  up: 'migrate',
  migrate: 'migrate',
  fresh: 'fresh',
  'migrate:fresh': 'fresh',
  seed: 'seed',
  'db:seed': 'seed',
  'fresh:seed': 'fresh:seed',
  'migrate:fresh:seed': 'fresh:seed',
};

const command = COMMAND_MAP[rawCommand];
if (!command) {
  console.error('Usage: node database/migrate.js <status|migrate|migrate:fresh|seed|fresh:seed>');
  process.exit(2);
}

function assertSafeFreshDb(dbName) {
  if (/(^|[_-])(prod|production|live)([_-]|$)/i.test(String(dbName || ''))) {
    throw new Error(`Refusing to run destructive command on production-like database "${dbName}".`);
  }
}

function loadMigrations() {
  const folder = path.join(dbRoot, 'migrations');
  return fs
    .readdirSync(folder)
    .filter((name) => /^\d{4}_\d{2}_\d{2}_\d{6}_[a-z0-9_-]+\.sql$/i.test(name))
    .sort()
    .map((name) => ({
      name,
      sql: fs.readFileSync(path.join(folder, name), 'utf8').replace(/^\uFEFF/, ''),
    }));
}

function sqlServerBatches(source) {
  const batches = [];
  let current = [];
  for (const line of source.split(/\r?\n/)) {
    if (/^[ \t]*GO[ \t]*(?:--[^\r\n]*)?$/i.test(line)) {
      const chunk = current.join('\n').trim();
      if (chunk) batches.push(chunk);
      current = [];
    } else {
      current.push(line);
    }
  }
  const tail = current.join('\n').trim();
  if (tail) batches.push(tail);
  return batches;
}

async function createPool() {
  const pool = new sql.ConnectionPool({
    server: env.DB_SERVER,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: process.env.MIGRATION_DB_USER || env.DB_USER,
    password: process.env.MIGRATION_DB_PASSWORD ?? env.DB_PASSWORD,
    options: {
      encrypt: env.DB_ENCRYPT === 'true',
      trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE === 'true',
      enableArithAbort: true,
    },
    connectionTimeout: 10000,
    requestTimeout: 30000,
  });
  await pool.connect();
  return pool;
}

async function dropAllObjects(pool) {
  assertSafeFreshDb(env.DB_NAME);
  await pool.request().batch(`
    DECLARE @sql NVARCHAR(MAX) = N'';
    SELECT @sql += N'ALTER TABLE ' + QUOTENAME(OBJECT_SCHEMA_NAME(parent_object_id)) + N'.' + QUOTENAME(OBJECT_NAME(parent_object_id)) +
                   N' DROP CONSTRAINT ' + QUOTENAME(name) + N';' + CHAR(10)
    FROM sys.foreign_keys;
    EXEC sp_executesql @sql;

    SET @sql = N'';
    SELECT @sql += N'DROP VIEW ' + QUOTENAME(SCHEMA_NAME(schema_id)) + N'.' + QUOTENAME(name) + N';' + CHAR(10)
    FROM sys.views WHERE is_ms_shipped = 0;
    EXEC sp_executesql @sql;

    SET @sql = N'';
    SELECT @sql += N'DROP TABLE ' + QUOTENAME(SCHEMA_NAME(schema_id)) + N'.' + QUOTENAME(name) + N';' + CHAR(10)
    FROM sys.tables WHERE is_ms_shipped = 0;
    EXEC sp_executesql @sql;
  `);
  console.log(`FRESH    admin  dropped all tables and views in ${env.DB_NAME}`);
}

async function ensureMigrationsTable(pool) {
  await pool.request().query(`
    IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NULL
    CREATE TABLE dbo.schema_migrations (
      migration_name NVARCHAR(255) NOT NULL PRIMARY KEY,
      applied_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
  `);
}

async function runMigrations(pool) {
  await ensureMigrationsTable(pool);
  const applied = new Set(
    (await pool.request().query('SELECT migration_name FROM dbo.schema_migrations')).recordset.map(
      (row) => row.migration_name
    )
  );
  const files = loadMigrations();
  let appliedCount = 0;

  for (const file of files) {
    if (applied.has(file.name)) continue;
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      for (const batch of sqlServerBatches(file.sql)) {
        await tx.request().batch(batch);
      }
      await tx
        .request()
        .input('name', sql.NVarChar(255), file.name)
        .query('INSERT INTO dbo.schema_migrations(migration_name) VALUES(@name)');
      await tx.commit();
      console.log(`APPLIED  admin  ${file.name}`);
      appliedCount += 1;
    } catch (error) {
      await tx.rollback().catch(() => {});
      throw new Error(`admin migration ${file.name} failed: ${error.message}`, { cause: error });
    }
  }

  if (appliedCount === 0) {
    console.log('NOTHING  admin  all migrations already applied');
  }
}

async function showStatus(pool) {
  await ensureMigrationsTable(pool);
  const applied = new Set(
    (await pool.request().query('SELECT migration_name FROM dbo.schema_migrations')).recordset.map(
      (row) => row.migration_name
    )
  );
  for (const file of loadMigrations()) {
    console.log(`${applied.has(file.name) ? 'DONE' : 'PENDING'}\tadmin\t${file.name}`);
  }
}

(async () => {
  const pool = await createPool();
  try {
    if (command === 'status') {
      await showStatus(pool);
      return;
    }
    if (command === 'fresh' || command === 'fresh:seed') {
      await dropAllObjects(pool);
      await runMigrations(pool);
    }
    if (command === 'migrate') {
      await runMigrations(pool);
    }
  } finally {
    await pool.close();
  }

  if (command === 'seed' || command === 'fresh:seed') {
    const { runAdminDatabaseSeeder } = require('./seeders/DatabaseSeeder');
    await runAdminDatabaseSeeder();
  }
})().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
