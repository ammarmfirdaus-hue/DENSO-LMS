// Reads automated encrypted backup vault archives, restore drill state, and cron logs.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const env = require('../config/env');
const { isObjectStorageEnabled } = require('./media/object-storage');

const ALLOWED_DB_TYPES = new Set(['sqlserver', 'mysql']);
const ARCHIVE_NAME_REGEX = /^[A-Za-z0-9._-]+\.enc(?:\.sha256)?$/;

function resolveBackupRootDir() {
  const candidates = [
    process.env.BACKUP_ROOT_DIR,
    '/app/deploy/backup',
    path.resolve(__dirname, '../../../deploy/backup'),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return candidates.at(-1);
}

async function readJsonSafe(filePath) {
  try {
    const raw = await fsp.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function readLogTail(filePath, maxLines = 6) {
  try {
    const raw = await fsp.readFile(filePath, 'utf8');
    const lines = raw.split(/\r?\n/).filter(Boolean);
    return lines.slice(-maxLines).join('\n').slice(0, 1200);
  } catch {
    return '';
  }
}

async function listVaultArchives(backupRoot) {
  const vaultRoot = path.join(backupRoot, 'vault');
  const perDb = await Promise.all(
    Array.from(ALLOWED_DB_TYPES).map(async (dbType) => {
      const dir = path.join(vaultRoot, dbType);
      let entries = [];
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        return [];
      }
      const namesSet = new Set(entries.map((entry) => entry.name));
      const archiveEntries = entries.filter(
        (entry) => entry.isFile() && entry.name.endsWith('.enc') && ARCHIVE_NAME_REGEX.test(entry.name)
      );
      const stats = await Promise.all(
        archiveEntries.map(async (entry) => {
          try {
            const stat = await fsp.stat(path.join(dir, entry.name));
            return {
              dbType,
              filename: entry.name,
              sizeBytes: stat.size,
              modifiedAt: stat.mtime.toISOString(),
              hasSha256: namesSet.has(`${entry.name}.sha256`),
            };
          } catch {
            return null;
          }
        })
      );
      return stats.filter(Boolean);
    })
  );
  const results = perDb.flat();
  results.sort((a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime());
  return results.slice(0, 40);
}

async function getAutomatedBackupStatus() {
  const backupRoot = resolveBackupRootDir();
  const [lastDrill, archives, cronLogTail] = await Promise.all([
    readJsonSafe(path.join(backupRoot, 'last-restore-drill.json')),
    listVaultArchives(backupRoot),
    readLogTail(path.join(backupRoot, 'vault', 'cron.log')),
  ]);

  return {
    schedule: {
      dailyBackup: '02:00 UTC (Harian)',
      weeklyDrill: 'Minggu 03:30 UTC (Uji Restore)',
      retentionDays: Math.max(1, Number(process.env.BACKUP_RETENTION_DAYS || 30) || 30),
    },
    encryptionKeyConfigured: Boolean(
      process.env.BACKUP_ENCRYPTION_KEY && String(process.env.BACKUP_ENCRYPTION_KEY).trim().length >= 12
    ),
    offsite: {
      enabled: isObjectStorageEnabled(),
      bucket: env.S3_BUCKET || null,
      endpointConfigured: Boolean(env.S3_ENDPOINT),
    },
    lastDrill,
    archives,
    cronLogTail,
  };
}

function resolveVaultArchivePath(dbType, filename) {
  const cleanDb = String(dbType || '').toLowerCase();
  const cleanName = String(filename || '');
  if (!ALLOWED_DB_TYPES.has(cleanDb) || !ARCHIVE_NAME_REGEX.test(cleanName)) return null;
  if (path.basename(cleanName) !== cleanName) return null;
  const baseDir = path.resolve(resolveBackupRootDir(), 'vault', cleanDb);
  const fullPath = path.resolve(baseDir, cleanName);
  if (!fullPath.startsWith(`${baseDir}${path.sep}`)) return null;
  return { fullPath, filename: cleanName, dbType: cleanDb };
}

module.exports = {
  getAutomatedBackupStatus,
  resolveVaultArchivePath,
};
