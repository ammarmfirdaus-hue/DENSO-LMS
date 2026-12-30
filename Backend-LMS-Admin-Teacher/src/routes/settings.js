const crypto = require('node:crypto');
const express = require('express');
const { z } = require('zod');
const env = require('../config/env');
const { pool } = require('../config/database');
const { authenticate, requirePermission } = require('../middleware/auth');
const { getApiBaseUrl, saveApiBaseUrl } = require('../services/system-settings');
const { syncStudentNow, getStudentSyncStatus } = require('../services/student-sync');
const { getStudentManagementPool } = require('../services/student-auth');
const { createJob } = require('../services/jobs/admin-jobs');
const fs = require('node:fs');
const { BACKUP_DATASETS, quoteBackupIdentifier } = require('../constants/backup-datasets');
const { getAutomatedBackupStatus, resolveVaultArchivePath } = require('../services/backup-status');
const multer = require('multer');

const router = express.Router();

// Only allowlisted tables may be exported; table names are never accepted directly from clients.
const backupUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8_000_000, files: 1 } });

function getBackupCryptoKey() {
  return crypto
    .createHash('sha256')
    .update(String(env.JWT_SECRET || ''))
    .digest();
}

// Encrypts sensitive backup fields (password/token hashes) with AES-256-GCM using a key derived from JWT_SECRET.
function encryptBackupField(value) {
  if (value === null || value === undefined || value === '') return value;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getBackupCryptoKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

// Computes an HMAC-SHA256 integrity signature over the serialized datasets object.
function signBackupDatasets(datasets) {
  return crypto.createHmac('sha256', getBackupCryptoKey()).update(JSON.stringify(datasets)).digest('hex');
}

// Replaces password_hash and token_hash values with encrypted envelopes prior to export.
function sanitizeBackupRows(table, rows) {
  if (!Array.isArray(rows)) return [];
  if (table === 'employee_accounts' || table === 'student_accounts') {
    return rows.map((row) => ({ ...row, password_hash: encryptBackupField(row.password_hash) }));
  }
  if (table === 'material_review_links') {
    return rows.map((row) => ({ ...row, token_hash: encryptBackupField(row.token_hash) }));
  }
  return rows;
}

// Bootstrap endpoint lets the admin frontend discover its database-persisted API URL.
router.get('/runtime-config', (req, res) => {
  const configured = getApiBaseUrl();
  const host = String(req.get('x-forwarded-host') || req.get('host') || '')
    .split(',')[0]
    .trim();
  const proto = String(req.get('x-forwarded-proto') || req.protocol || 'http')
    .split(',')[0]
    .trim();
  const hostnameOnly = host.replace(/:\d+$/, '');
  const isLoopbackConfigured = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(configured);
  const isExternalPublicHost =
    Boolean(hostnameOnly) && hostnameOnly.includes('.') && !/^(127\.0\.0\.1|localhost)$/i.test(hostnameOnly);
  const apiBaseUrl = isLoopbackConfigured && isExternalPublicHost ? `${proto}://${host}/api/v1` : configured;
  res.json({ apiBaseUrl });
});

router.use(authenticate, requirePermission('settings.api'));

router.get('/api', (_req, res) =>
  res.json({
    apiBaseUrl: getApiBaseUrl(),
    studentSync: {
      enabled: env.STUDENT_SYNC_ENABLED === 'true',
      configured: getStudentSyncStatus().connected,
      host: env.STUDENT_DB_HOST,
      database: env.STUDENT_DB_NAME,
      intervalMs: env.STUDENT_SYNC_INTERVAL_MS,
      ...getStudentSyncStatus(),
    },
  })
);

router.put('/api', async (req, res, _next) => {
  const parsed = z
    .object({ apiBaseUrl: z.string().trim().pipe(z.url().max(500)) })
    .strict()
    .safeParse(req.body);
  if (!parsed.success)
    return res
      .status(400)
      .json({ error: { code: 'INVALID_API_URL', message: 'Masukkan URL API backend yang valid.' } });
  try {
    const saved = await saveApiBaseUrl(parsed.data.apiBaseUrl, req.user.sub);
    res.json({ saved: true, ...saved });
  } catch (error) {
    res.status(400).json({ error: { code: 'INVALID_API_URL', message: error.message } });
  }
});

router.post('/api/student-sync', async (_req, res, next) => {
  try {
    const started = await syncStudentNow();
    if (!started)
      return res.status(409).json({
        error: {
          code: 'STUDENT_SYNC_UNAVAILABLE',
          message:
            'Sinkronisasi sedang berjalan atau koneksi MySQL Student belum dikonfigurasi. Periksa STUDENT_DB_* di .env backend.',
        },
      });
    res.json({ synced: true, status: getStudentSyncStatus() });
  } catch (error) {
    next(error);
  }
});

async function exportSingleDataset(key, scope) {
  const def = BACKUP_DATASETS[key];
  const table = def.table;
  if (def.source === 'mysql') {
    const sp = typeof getStudentManagementPool === 'function' ? getStudentManagementPool() : null;
    if (!sp) {
      if (scope === 'selected') {
        return {
          error: {
            status: 503,
            code: 'STUDENT_DB_UNAVAILABLE',
            message: 'Database Student belum tersedia untuk membackup akun Student.',
          },
        };
      }
      return { entry: null };
    }
    const [rows] = await sp.query(
      `SELECT npk,fullname,email,password_hash,status,account_type,department,position_name,phone_number,birth_date,birth_place,plant,avatar_path,created_at,updated_at
       FROM student_accounts WHERE account_type = 'student'`
    );
    const safeRows = sanitizeBackupRows(table, rows);
    return { entry: { table, count: safeRows.length, rows: safeRows } };
  }
  // SQL Server cannot parameterize table names.  The table still comes
  // exclusively from the server-side allowlist and is quoted/validated by
  // the shared helper before being included in the statement.
  const result = await pool.request().query(`SELECT * FROM dbo.${quoteBackupIdentifier(table)}`);
  const safeRows = sanitizeBackupRows(table, result.recordset);
  return { entry: { table, count: safeRows.length, rows: safeRows } };
}

router.get('/backup/status', async (_req, res, next) => {
  try {
    const status = await getAutomatedBackupStatus();
    return res.json(status);
  } catch (error) {
    return next(error);
  }
});

router.get('/backup/vault/:dbType/:filename', (req, res, next) => {
  const target = resolveVaultArchivePath(req.params.dbType, req.params.filename);
  if (!target || !fs.existsSync(target.fullPath)) {
    return res.status(404).json({ error: { code: 'BACKUP_NOT_FOUND', message: 'Arsip backup tidak ditemukan.' } });
  }
  res.setHeader(
    'Content-Type',
    target.filename.endsWith('.sha256') ? 'text/plain; charset=utf-8' : 'application/octet-stream'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${target.filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.sendFile(target.fullPath, (err) => {
    if (err && !res.headersSent) next(err);
  });
});

router.post('/backup', async (req, res, next) => {
  const parsed = z
    .object({
      scope: z.enum(['all', 'selected']).default('all'),
      datasets: z.array(z.string().trim().max(40)).max(Object.keys(BACKUP_DATASETS).length).default([]),
    })
    .strict()
    .safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: { code: 'INVALID_BACKUP_REQUEST', message: 'Pilihan backup tidak valid.' } });
  const keys =
    parsed.data.scope === 'all'
      ? Object.keys(BACKUP_DATASETS)
      : [...new Set(parsed.data.datasets)].filter((key) => Object.hasOwn(BACKUP_DATASETS, key));
  if (!keys.length)
    return res
      .status(400)
      .json({ error: { code: 'BACKUP_DATASET_REQUIRED', message: 'Pilih minimal satu data untuk dibackup.' } });

  try {
    const datasets = {};
    for (const key of keys) {
      const exported = await exportSingleDataset(key, parsed.data.scope);
      if (exported.error)
        return res
          .status(exported.error.status)
          .json({ error: { code: exported.error.code, message: exported.error.message } });
      if (exported.entry) datasets[key] = exported.entry;
    }
    const payload = JSON.stringify({
      format: 'dls-lms-json-backup',
      version: 2,
      exportedAt: new Date().toISOString(),
      exportedBy: req.user.sub,
      scope: parsed.data.scope,
      datasets,
      signature: signBackupDatasets(datasets),
    });
    const stamp = new Date().toISOString().replaceAll(/[:.]/g, '-');
    res
      .status(200)
      .set({
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="dls-lms-backup-${stamp}.json"`,
        'Cache-Control': 'no-store',
      })
      .send(payload);
  } catch (error) {
    return next(error);
  }
});

function buildBackupRestoreItems(datasets) {
  const items = [];
  for (const [dataset, value] of Object.entries(datasets)) {
    if (!Object.hasOwn(BACKUP_DATASETS, dataset) || !Array.isArray(value?.rows)) continue;
    if (value.rows.length > 100000) {
      return { error: { status: 413, code: 'BACKUP_TOO_LARGE', message: 'Jumlah baris backup terlalu besar.' } };
    }
    for (let index = 0; index < value.rows.length; index += 50) {
      const rows = value.rows.slice(index, index + 50);
      if (rows.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
        return { error: { status: 400, code: 'INVALID_BACKUP_ROWS', message: 'Isi baris backup tidak valid.' } };
      }
      items.push({ dataset, rows, label: `${dataset} · ${index + 1}-${index + rows.length}` });
    }
  }
  if (!items.length || items.length > 5000) {
    return {
      error: {
        status: 400,
        code: 'BACKUP_JOB_SIZE_INVALID',
        message: 'Backup tidak memiliki data yang dapat dipulihkan atau terlalu besar.',
      },
    };
  }
  return { items };
}

// Accepts a signed backup JSON file, verifies its HMAC signature in constant time, and queues 50-row restore batches.
router.post('/backup/restore', backupUpload.single('backup'), async (req, res, next) => {
  if (!req.file)
    return res.status(400).json({ error: { code: 'BACKUP_FILE_REQUIRED', message: 'Pilih file backup JSON.' } });
  let parsed;
  try {
    parsed = JSON.parse(req.file.buffer.toString('utf8'));
  } catch {
    return res
      .status(400)
      .json({ error: { code: 'INVALID_BACKUP_FILE', message: 'File backup bukan JSON yang valid.' } });
  }
  if (
    !parsed?.format ||
    parsed.format !== 'dls-lms-json-backup' ||
    !parsed.datasets ||
    typeof parsed.datasets !== 'object'
  ) {
    return res
      .status(400)
      .json({ error: { code: 'INVALID_BACKUP_FILE', message: 'Format file backup tidak dikenali.' } });
  }
  const expectedSig = signBackupDatasets(parsed.datasets);
  const actualSig = typeof parsed.signature === 'string' ? parsed.signature : '';
  if (
    actualSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(Buffer.from(actualSig, 'utf8'), Buffer.from(expectedSig, 'utf8'))
  ) {
    return res.status(400).json({
      error: {
        code: 'INVALID_BACKUP_SIGNATURE',
        message: 'Tanda tangan integritas backup tidak valid atau file telah dimodifikasi.',
      },
    });
  }
  const batch = buildBackupRestoreItems(parsed.datasets);
  if (batch.error)
    return res.status(batch.error.status).json({ error: { code: batch.error.code, message: batch.error.message } });
  try {
    const jobId = await createJob({
      ownerNpk: req.user.sub,
      ownerRole: req.user.role,
      type: 'backup_restore',
      items: batch.items,
    });
    return res
      .status(202)
      .json({ jobId, status: 'queued', total: batch.items.length, message: 'Restore masuk antrean.' });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
