#!/usr/bin/env node
'use strict';

// Idempotent SQL Server bootstrap runner for local/Docker development.
// Uses database/init-sqlserver.sql to ensure DB_NAME, MIGRATION_DB_USER, and DB_USER exist.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const root = __dirname;
const repoRoot = path.join(root, '..');
const backend = path.join(repoRoot, 'Backend-LMS-Admin-Teacher');
require(path.join(backend, 'node_modules', 'dotenv')).config({ path: path.join(backend, '.env') });
const localRequire = createRequire(path.join(backend, 'package.json'));
const sql = localRequire('mssql');

function readComposeSaDefault() {
  const composePath = path.join(repoRoot, 'docker-compose.yml');
  if (!fs.existsSync(composePath)) return '';
  const content = fs.readFileSync(composePath, 'utf8');
  const match = content.match(/MSSQL_SA_PASSWORD:\s*["']?\$\{MSSQL_SA_PASSWORD:-([^}"'\r\n]+)\}["']?/);
  return match ? match[1] : '';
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

function escapeSqlLiteral(val) {
  return String(val ?? '').replaceAll("'", "''");
}

async function main() {
  const server = process.env.DB_SERVER || 'localhost';
  const port = Number(process.env.DB_PORT || 1433);
  const dbName = process.env.DB_NAME || 'DX_LMS_AdminTeacher';
  const appUser = process.env.DB_USER || '';
  const appPassword = process.env.DB_PASSWORD || '';
  const migratorUser = process.env.MIGRATION_DB_USER || appUser;
  const migratorPassword = process.env.MIGRATION_DB_PASSWORD ?? appPassword;

  if (/(^|[_-])(prod|production|live)([_-]|$)/i.test(dbName)) {
    console.log('Melewati auto-init SQL Server karena target terindikasi PRODUCTION.');
    return;
  }

  const isLocalHost = ['localhost', '127.0.0.1', 'sqlserver'].includes(server.toLowerCase());
  const saPassword = process.env.MSSQL_SA_PASSWORD || (isLocalHost ? readComposeSaDefault() : '');
  if (!saPassword) {
    throw new Error(
      'MSSQL_SA_PASSWORD tidak ditemukan. Set environment variable MSSQL_SA_PASSWORD untuk inisialisasi otomatis.'
    );
  }

  const template = fs.readFileSync(path.join(root, 'init-sqlserver.sql'), 'utf8').replace(/^\uFEFF/, '');
  const rendered = template
    .replaceAll('$(DB_NAME)', dbName)
    .replaceAll('$(APP_USER)', escapeSqlLiteral(appUser))
    .replaceAll('$(APP_PASSWORD)', escapeSqlLiteral(appPassword))
    .replaceAll('$(MIGRATOR_USER)', escapeSqlLiteral(migratorUser))
    .replaceAll('$(MIGRATOR_PASSWORD)', escapeSqlLiteral(migratorPassword));

  const pool = new sql.ConnectionPool({
    server,
    port,
    database: 'master',
    user: 'sa',
    password: saPassword,
    pool: { max: 1, min: 1 },
    options: {
      encrypt: process.env.DB_ENCRYPT === 'true',
      trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false',
      enableArithAbort: true,
    },
    connectionTimeout: 10000,
    requestTimeout: 15000,
  });

  try {
    await pool.connect();
    for (const batch of sqlServerBatches(rendered)) {
      await pool.request().batch(batch);
    }
    console.log(`SQL Server bootstrap siap: database '${dbName}', migrator '${migratorUser}', app '${appUser}'.`);
  } finally {
    await pool.close();
  }
}

main().catch((error) => {
  console.error(`Gagal auto-init SQL Server: ${error.message}`);
  process.exit(1);
});
