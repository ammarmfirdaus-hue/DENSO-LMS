'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

describe('backup-status service', () => {
  let tmpRoot;
  let origBackupRoot;
  let origEncKey;
  let origRetention;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dls-backup-status-'));
    origBackupRoot = process.env.BACKUP_ROOT_DIR;
    origEncKey = process.env.BACKUP_ENCRYPTION_KEY;
    origRetention = process.env.BACKUP_RETENTION_DAYS;
    process.env.BACKUP_ROOT_DIR = tmpRoot;
  });

  afterEach(() => {
    if (origBackupRoot === undefined) delete process.env.BACKUP_ROOT_DIR;
    else process.env.BACKUP_ROOT_DIR = origBackupRoot;
    if (origEncKey === undefined) delete process.env.BACKUP_ENCRYPTION_KEY;
    else process.env.BACKUP_ENCRYPTION_KEY = origEncKey;
    if (origRetention === undefined) delete process.env.BACKUP_RETENTION_DAYS;
    else process.env.BACKUP_RETENTION_DAYS = origRetention;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    jest.resetModules();
  });

  test('resolveVaultArchivePath validates dbType, filename, and blocks traversal', () => {
    const { resolveVaultArchivePath } = require('../../src/services/backup-status');

    expect(resolveVaultArchivePath('invalid', 'a.enc')).toBeNull();
    expect(resolveVaultArchivePath('mysql', '../secret.enc')).toBeNull();
    expect(resolveVaultArchivePath('mysql', 'bad name.enc')).toBeNull();
    expect(resolveVaultArchivePath('sqlserver', 'backup.sql.gz')).toBeNull();

    const valid = resolveVaultArchivePath('MYSQL', 'dls_student-20261230.sql.gz.enc');
    expect(valid).not.toBeNull();
    expect(valid.dbType).toBe('mysql');
    expect(valid.filename).toBe('dls_student-20261230.sql.gz.enc');
    expect(valid.fullPath.endsWith(path.join('vault', 'mysql', 'dls_student-20261230.sql.gz.enc'))).toBe(true);
  });

  test('getAutomatedBackupStatus handles empty backup root safely', async () => {
    delete process.env.BACKUP_ENCRYPTION_KEY;
    const { getAutomatedBackupStatus } = require('../../src/services/backup-status');

    const status = await getAutomatedBackupStatus();
    expect(status.encryptionKeyConfigured).toBe(false);
    expect(status.lastDrill).toBeNull();
    expect(status.archives).toEqual([]);
    expect(status.cronLogTail).toBe('');
    expect(status.schedule.retentionDays).toBe(30);
  });

  test('getAutomatedBackupStatus lists encrypted archives, drill json, and cron log tail', async () => {
    process.env.BACKUP_ENCRYPTION_KEY = 'strong-test-key-value';
    process.env.BACKUP_RETENTION_DAYS = '14';

    const mysqlDir = path.join(tmpRoot, 'vault', 'mysql');
    const sqlDir = path.join(tmpRoot, 'vault', 'sqlserver');
    fs.mkdirSync(mysqlDir, { recursive: true });
    fs.mkdirSync(sqlDir, { recursive: true });

    fs.writeFileSync(path.join(tmpRoot, 'last-restore-drill.json'), JSON.stringify({ status: 'passed', tables: 57 }));
    fs.writeFileSync(path.join(tmpRoot, 'vault', 'cron.log'), 'line1\nline2\nline3\n');

    const mysqlArchive = path.join(mysqlDir, 'dls_student-20261230.sql.gz.enc');
    const sqlArchive = path.join(sqlDir, 'DX_LMS-20261230.bak.gz.enc');
    fs.writeFileSync(mysqlArchive, 'encrypted-mysql');
    fs.writeFileSync(`${mysqlArchive}.sha256`, 'abc123');
    fs.writeFileSync(sqlArchive, 'encrypted-sql');
    fs.writeFileSync(path.join(sqlDir, 'ignored.txt'), 'skip');
    fs.writeFileSync(path.join(sqlDir, 'bad name.enc'), 'skip');

    const oldTime = new Date('2026-12-01T00:00:00Z');
    const newTime = new Date('2026-12-30T00:00:00Z');
    fs.utimesSync(sqlArchive, oldTime, oldTime);
    fs.utimesSync(mysqlArchive, newTime, newTime);

    const { getAutomatedBackupStatus } = require('../../src/services/backup-status');
    const status = await getAutomatedBackupStatus();

    expect(status.encryptionKeyConfigured).toBe(true);
    expect(status.schedule.retentionDays).toBe(14);
    expect(status.lastDrill).toEqual({ status: 'passed', tables: 57 });
    expect(status.cronLogTail).toBe('line1\nline2\nline3');
    expect(status.archives).toHaveLength(2);
    expect(status.archives[0].dbType).toBe('mysql');
    expect(status.archives[0].hasSha256).toBe(true);
    expect(status.archives[1].dbType).toBe('sqlserver');
    expect(status.archives[1].hasSha256).toBe(false);
  });
});
