const crypto = require('node:crypto');
const env = require('../../config/env');
const { sql, pool } = require('../../config/database');
const { BACKUP_DATASETS, quoteBackupIdentifier } = require('../../constants/backup-datasets');
const { getStudentManagementPool } = require('../student-auth');
const { reattachOrphanedStudentHistory } = require('../account-delete');
const { resetLearnerStatsCache } = require('../learner-stats');

const MYSQL_STUDENT_RESTORE_COLS = [
  'npk',
  'fullname',
  'email',
  'password_hash',
  'status',
  'account_type',
  'department',
  'position_name',
  'phone_number',
  'birth_date',
  'birth_place',
  'plant',
  'avatar_path',
];

// Decrypts an AES-256-GCM "enc:v1:<iv>:<tag>:<ciphertext>" backup field using a key derived from JWT_SECRET.
function decryptBackupField(value) {
  if (typeof value !== 'string' || !value.startsWith('enc:v1:')) return value;
  const parts = value.slice(7).split(':');
  if (parts.length !== 3) throw new Error('Format enkripsi field backup tidak valid.');
  const key = crypto
    .createHash('sha256')
    .update(String(env.JWT_SECRET || ''))
    .digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parts[0], 'hex'));
  decipher.setAuthTag(Buffer.from(parts[1], 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(parts[2], 'hex')), decipher.final()]).toString('utf8');
}

// Returns the table's IDENTITY column name so restoreBatch can toggle IDENTITY_INSERT when needed.
async function getIdentityColumn(transaction, rawTableName) {
  const result = await new sql.Request(transaction)
    .input('fullTable', sql.NVarChar(256), `dbo.${rawTableName}`)
    .query('SELECT TOP 1 name FROM sys.columns WHERE object_id = OBJECT_ID(@fullTable) AND is_identity = 1;');
  return result.recordset[0]?.name || null;
}

// Restores allowlisted student_accounts rows into MySQL and reconnects any detached history by NPK.
async function restoreMysqlStudentsBatch(rows) {
  const sp = typeof getStudentManagementPool === 'function' ? getStudentManagementPool() : null;
  if (!sp || typeof sp.getConnection !== 'function') {
    throw new Error('Database Student belum tersedia untuk memulihkan akun Student.');
  }
  const conn = await sp.getConnection();
  try {
    await conn.beginTransaction();
    async function restoreStudentRow(index) {
      if (index >= rows.length) return;
      const row = rows[index];
      const npk = String(row.npk || '').trim();
      if (!npk) throw new Error('Baris backup student tidak memiliki NPK.');
      const colList = MYSQL_STUDENT_RESTORE_COLS.filter((c) => Object.hasOwn(row, c) || c === 'npk');
      if (!colList.includes('npk')) colList.unshift('npk');
      const values = colList.map((col) => {
        if (col === 'npk') return npk;
        const val = row[col] === undefined ? null : row[col];
        if (col === 'password_hash') return decryptBackupField(val);
        if (col === 'birth_date' && typeof val === 'string' && val.length >= 10) return val.slice(0, 10);
        return val;
      });
      const placeholders = colList.map(() => '?').join(',');
      const updates = colList
        .filter((c) => c !== 'npk')
        .map((c) => `\`${c}\`=VALUES(\`${c}\`)`)
        .join(',');
      const updateClause = updates ? `${updates}, ` : '';
      const columnNames = colList.map((c) => `\`${c}\``).join(',');
      const [insRes] = await conn.execute(
        `INSERT INTO student_accounts (${columnNames}) VALUES (${placeholders})
         ON DUPLICATE KEY UPDATE ${updateClause}student_id=LAST_INSERT_ID(student_id)`,
        values
      );
      const restoredId = Number(insRes?.insertId || 0);
      if (restoredId > 0) {
        await reattachOrphanedStudentHistory(conn, restoredId, npk);
      }
      await restoreStudentRow(index + 1);
    }
    await restoreStudentRow(0);
    await conn.commit();
    resetLearnerStatsCache();
    return `${rows.length} akun student dipulihkan dan riwayat disambungkan.`;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    if (typeof conn.release === 'function') conn.release();
  }
}

// Upserts a backup dataset batch via SQL Server MERGE inside a transaction, handling IDENTITY_INSERT and encrypted hash fields.
async function restoreBatch(item) {
  const dataset = BACKUP_DATASETS[item.dataset];
  if (!dataset || !Array.isArray(item.rows) || !item.rows.length) return 'Tidak ada baris untuk dipulihkan.';
  if (dataset.source === 'mysql' && dataset.table === 'student_accounts') {
    return restoreMysqlStudentsBatch(item.rows);
  }
  const table = quoteBackupIdentifier(dataset.table);
  const columns = [...new Set(item.rows.flatMap((row) => Object.keys(row)))].filter((name) =>
    /^[A-Za-z_]\w*$/.test(name)
  );
  if (!columns.length || dataset.keys.some((key) => !columns.includes(key)))
    throw new Error('Struktur backup tidak cocok dengan dataset.');
  const quotedColumns = columns.map(quoteBackupIdentifier).join(',');
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  let identityInsertEnabled = false;
  try {
    const identityColumn = await getIdentityColumn(transaction, dataset.table);
    const updates = columns
      .filter((column) => !dataset.keys.includes(column) && column !== identityColumn)
      .map((column) => `target.${quoteBackupIdentifier(column)}=source.${quoteBackupIdentifier(column)}`)
      .join(',');

    if (identityColumn && columns.includes(identityColumn)) {
      await new sql.Request(transaction).query(`SET IDENTITY_INSERT dbo.${table} ON;`);
      identityInsertEnabled = true;
    }

    async function mergeNextRow(index) {
      if (index >= item.rows.length) return;
      const row = item.rows[index];
      const request = new sql.Request(transaction);
      const values = columns
        .map((column, colIdx) => {
          const name = `v${colIdx}`;
          const rawVal = row[column] === undefined ? null : row[column];
          const decodedVal =
            column === 'password_hash' || column === 'token_hash' ? decryptBackupField(rawVal) : rawVal;
          request.input(name, decodedVal);
          return `@${name}`;
        })
        .join(',');
      const insertValues = columns.map((column) => `source.${quoteBackupIdentifier(column)}`).join(',');
      const updateClause = updates ? `WHEN MATCHED THEN UPDATE SET ${updates}` : '';
      await request.query(`MERGE dbo.${table} AS target USING (VALUES (${values})) AS source (${quotedColumns})
        ON ${dataset.keys.map((key) => `target.${quoteBackupIdentifier(key)}=source.${quoteBackupIdentifier(key)}`).join(' AND ')}
        ${updateClause}
        WHEN NOT MATCHED BY TARGET THEN INSERT (${quotedColumns}) VALUES (${insertValues});`);
      await mergeNextRow(index + 1);
    }
    await mergeNextRow(0);

    if (identityInsertEnabled) {
      await new sql.Request(transaction).query(`SET IDENTITY_INSERT dbo.${table} OFF;`);
      identityInsertEnabled = false;
    }

    await transaction.commit();
    resetLearnerStatsCache();
    return `${item.rows.length} baris dipulihkan.`;
  } catch (error) {
    if (identityInsertEnabled) {
      await new sql.Request(transaction).query(`SET IDENTITY_INSERT dbo.${table} OFF;`).catch(() => {});
    }
    await transaction.rollback().catch(() => {});
    throw error;
  }
}

function registerBackupJobHandler(register) {
  register('backup_restore', restoreBatch);
}

module.exports = { registerBackupJobHandler };
