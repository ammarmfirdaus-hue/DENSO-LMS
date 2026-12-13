#!/usr/bin/env node
'use strict';

// Versioned migrations for the SQL Server staff database and MySQL student database.
// Run from the repository root: node database/migrate.js up|status [all|admin|student]
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const root = __dirname;
const backend = path.join(root, '..', 'Backend-LMS-Admin-Teacher');
require(path.join(backend, 'node_modules', 'dotenv')).config({ path: path.join(backend, '.env') });
const localRequire = createRequire(path.join(backend, 'package.json'));

const command = process.argv[2] || 'status';
const targetArg = process.argv[3] || 'all';
if (!['up', 'status', 'fresh'].includes(command) || !['all', 'admin', 'student'].includes(targetArg)) {
  console.error('Usage: node database/migrate.js <up|status|fresh> [all|admin|student]');
  process.exit(2);
}

function assertSafeFreshDb(dbName) {
  if (/(^|[_-])(prod|production|live)([_-]|$)/i.test(String(dbName || ''))) {
    throw new Error(`Refusing to run migrate fresh on production-like database "${dbName}".`);
  }
}

function migrations(engine) {
  const folder = path.join(root, 'migrations', engine);
  return fs.readdirSync(folder).filter(name => /^\d{4}_\d{2}_\d{2}_\d{6}_[a-z0-9_-]+\.sql$/i.test(name)).sort()
    .map(name => ({ name, sql: fs.readFileSync(path.join(folder, name), 'utf8').replace(/^\uFEFF/, '') }));
}

// Preserve the applied state of the earlier combined migrations after splitting them.
const legacyMigrationNames = {
  sqlserver: {
    '001_initial_schema.sql': [1, 10],
    '002_material_workflow.sql': [11, 13],
    '003_forum_realtime.sql': [7, 10],
    '004_notifications.sql': [14, 17]
  },
  mysql: {
    '001_initial_schema.sql': [1, 8],
    '002_student_sync_columns.sql': [9, 9]
  }
};

function hasLegacyAlias(engine, migration, applied) {
  const match = migration.name.match(/^\d{4}_\d{2}_\d{2}_(\d{6})_/);
  if (!match) return false;
  const sequence = Number(match[1]);
  return Object.entries(legacyMigrationNames[engine]).some(([legacyName, [first, last]]) =>
    sequence >= first && sequence <= last && applied.has(legacyName));
}

function wasApplied(engine, migration, applied) {
  return applied.has(migration.name) || hasLegacyAlias(engine, migration, applied);
}

function sqlServerBatches(source) {
  return source.split(/^\s*GO\s*(?:--.*)?$/im).map(part => part.trim()).filter(Boolean);
}

async function runAdmin() {
  const sql = localRequire('mssql');
  const env = require(path.join(backend, 'src', 'config', 'env'));
  const pool = new sql.ConnectionPool({
    server: env.DB_SERVER,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: process.env.MIGRATION_DB_USER || env.DB_USER,
    password: process.env.MIGRATION_DB_PASSWORD ?? env.DB_PASSWORD,
    options: {
      encrypt: env.DB_ENCRYPT === 'true',
      trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE === 'true',
      enableArithAbort: true
    },
    connectionTimeout: 10000,
    requestTimeout: 15000
  });
  try {
    await pool.connect();
    if (command === 'fresh') {
      assertSafeFreshDb(env.DB_NAME);
      // Drop all foreign keys, views, and user tables cleanly in dbo schema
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
      console.log(`FRESH    admin  dropped all tables in ${env.DB_NAME}`);
    }
    await pool.request().query(`IF OBJECT_ID(N'dbo.schema_migrations',N'U') IS NULL
      CREATE TABLE dbo.schema_migrations (migration_name NVARCHAR(255) NOT NULL PRIMARY KEY, applied_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME());`);
    const applied = new Set((await pool.request().query('SELECT migration_name FROM dbo.schema_migrations')).recordset.map(row => row.migration_name));
    const files = migrations('sqlserver');
    if (command === 'status') {
      for (const file of files) console.log(`${wasApplied('sqlserver', file, applied) ? 'DONE' : 'PENDING'}  admin  ${file.name}`);
      return;
    }
    for (const file of files) {
      if (applied.has(file.name)) continue;
      if (hasLegacyAlias('sqlserver', file, applied)) {
        await pool.request().input('name', sql.NVarChar(255), file.name)
          .query('INSERT INTO dbo.schema_migrations(migration_name) VALUES(@name)');
        applied.add(file.name);
        console.log(`BASELINED  admin  ${file.name}`);
        continue;
      }
      const tx = new sql.Transaction(pool);
      await tx.begin();
      try {
        for (const batch of sqlServerBatches(file.sql)) await tx.request().batch(batch);
        await tx.request().input('name', sql.NVarChar(255), file.name)
          .query('INSERT INTO dbo.schema_migrations(migration_name) VALUES(@name)');
        await tx.commit();
        console.log(`APPLIED  admin  ${file.name}`);
      } catch (error) {
        try { await tx.rollback(); } catch { /* Preserve the SQL error that caused the rollback. */ }
        throw new Error(`admin migration ${file.name} failed: ${error.message}`, { cause: error });
      }
    }
  } finally { await pool.close(); }
}

async function runStudent() {
  const mysql = localRequire('mysql2/promise');
  const connection = await mysql.createConnection({
    host: process.env.STUDENT_DB_HOST || '127.0.0.1',
    port: Number(process.env.STUDENT_DB_PORT || 3306),
    database: process.env.STUDENT_DB_NAME || 'dls_student',
    user: process.env.MIGRATION_STUDENT_DB_USER || process.env.STUDENT_DB_USER,
    password: process.env.MIGRATION_STUDENT_DB_PASSWORD ?? process.env.STUDENT_DB_PASSWORD,
    multipleStatements: true,
    timezone: 'Z'
  });
  try {
    if (command === 'fresh') {
      const dbName = process.env.STUDENT_DB_NAME || 'dls_student';
      assertSafeFreshDb(dbName);
      const [tables] = await connection.query('SHOW FULL TABLES');
      await connection.query('SET FOREIGN_KEY_CHECKS = 0');
      for (const row of tables) {
        const values = Object.values(row);
        const tblName = String(values[0]);
        const tblType = String(values[1] || 'BASE TABLE');
        if (tblType === 'VIEW') {
          await connection.query(`DROP VIEW IF EXISTS \`${tblName.replace(/`/g, '``')}\``);
        } else {
          await connection.query(`DROP TABLE IF EXISTS \`${tblName.replace(/`/g, '``')}\``);
        }
      }
      await connection.query('SET FOREIGN_KEY_CHECKS = 1');
      console.log(`FRESH    student  dropped all tables in ${dbName}`);
    }
    await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      migration_name VARCHAR(255) NOT NULL PRIMARY KEY,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`);
    const [rows] = await connection.query('SELECT migration_name FROM schema_migrations');
    const applied = new Set(rows.map(row => row.migration_name));
    const files = migrations('mysql');
    if (command === 'status') {
      for (const file of files) console.log(`${wasApplied('mysql', file, applied) ? 'DONE' : 'PENDING'}  student  ${file.name}`);
      return;
    }
    for (const file of files) {
      if (applied.has(file.name)) continue;
      if (hasLegacyAlias('mysql', file, applied)) {
        await connection.query('INSERT INTO schema_migrations(migration_name) VALUES(?)', [file.name]);
        applied.add(file.name);
        console.log(`BASELINED  student  ${file.name}`);
        continue;
      }
      try {
        await connection.query(file.sql);
        await connection.query('INSERT INTO schema_migrations(migration_name) VALUES(?)', [file.name]);
        console.log(`APPLIED  student  ${file.name}`);
      } catch (error) { throw new Error(`student migration ${file.name} failed: ${error.message}`, { cause: error }); }
    }
  } finally { await connection.end(); }
}

(async () => {
  if (targetArg === 'all' || targetArg === 'admin') await runAdmin();
  if (targetArg === 'all' || targetArg === 'student') await runStudent();
})().catch(error => { console.error(error.message); process.exitCode = 1; });
