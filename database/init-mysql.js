#!/usr/bin/env node
'use strict';

// Idempotent MySQL/MariaDB bootstrap runner for DENSO-LMS Student database.
const path = require('node:path');
const { createRequire } = require('node:module');

const root = __dirname;
const backend = path.join(root, '..', 'Backend-LMS-Admin-Teacher');
require(path.join(backend, 'node_modules', 'dotenv')).config({ path: path.join(backend, '.env') });
const localRequire = createRequire(path.join(backend, 'package.json'));
const mysql = localRequire('mysql2/promise');

async function main() {
  const host = process.env.STUDENT_DB_HOST || '127.0.0.1';
  const port = Number(process.env.STUDENT_DB_PORT || 3306);
  const dbName = process.env.STUDENT_DB_NAME || 'dls_student';
  const user = process.env.MIGRATION_STUDENT_DB_USER || process.env.STUDENT_DB_USER || 'root';
  const password = process.env.MIGRATION_STUDENT_DB_PASSWORD ?? process.env.STUDENT_DB_PASSWORD ?? '';

  if (/(^|[_-])(prod|production|live)([_-]|$)/i.test(dbName)) {
    console.log('Melewati auto-init MySQL karena target terindikasi PRODUCTION.');
    return;
  }

  if (!/^[A-Za-z0-9_]+$/.test(dbName)) {
    throw new Error(`Nama database MySQL tidak valid: '${dbName}'.`);
  }

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    timezone: 'Z'
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    console.log(`MySQL bootstrap siap: database '${dbName}' pada ${host}:${port} (user '${user}').`);
  } finally {
    await connection.end();
  }
}

main().catch(error => {
  console.error(`Gagal auto-init MySQL: ${error.message}`);
  process.exit(1);
});

