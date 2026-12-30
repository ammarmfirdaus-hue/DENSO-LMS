'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');

describe('critical backend modules (100% target)', () => {
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
  });

  test('material-workflow-rules covers all role, ownership, and status branches', () => {
    const { getSubmissionEditDecision } = require('../../src/utils/material-workflow-rules');

    expect(getSubmissionEditDecision({ userRole: 'reviewer', isSubmitter: true, status: 'rejected' })).toEqual({
      allowed: false,
      code: 'FORBIDDEN',
    });
    expect(getSubmissionEditDecision({ userRole: 'teacher', isSubmitter: false, status: 'rejected' })).toEqual({
      allowed: false,
      code: 'FORBIDDEN',
    });
    expect(getSubmissionEditDecision({ userRole: 'teacher', isSubmitter: true, status: 'pending_admin' })).toEqual({
      allowed: false,
      code: 'CANNOT_EDIT_PENDING_APPROVAL',
    });
    expect(getSubmissionEditDecision({ userRole: 'teacher', isSubmitter: true, status: 'pending_review' })).toEqual({
      allowed: false,
      code: 'CANNOT_EDIT_IN_REVIEW',
    });
    expect(getSubmissionEditDecision({ userRole: 'teacher', isSubmitter: true, status: 'approved' })).toEqual({
      allowed: false,
      code: 'CANNOT_EDIT_FINAL',
    });
    expect(getSubmissionEditDecision({ userRole: 'teacher', isSubmitter: true, status: 'published' })).toEqual({
      allowed: false,
      code: 'CANNOT_EDIT_FINAL',
    });
    expect(getSubmissionEditDecision({ userRole: 'teacher', isSubmitter: true, status: 'rejected' })).toEqual({
      allowed: true,
    });
    expect(getSubmissionEditDecision({ userRole: 'teacher', isSubmitter: true, status: 'unknown' })).toEqual({
      allowed: false,
      code: 'INVALID_STATUS',
    });

    expect(getSubmissionEditDecision({ userRole: 'admin', isSubmitter: false, status: 'pending_review' })).toEqual({
      allowed: false,
      code: 'CANNOT_EDIT_IN_REVIEW',
    });
    expect(getSubmissionEditDecision({ userRole: 'admin', isSubmitter: false, status: 'approved' })).toEqual({
      allowed: false,
      code: 'CANNOT_EDIT_FINAL',
    });
    expect(getSubmissionEditDecision({ userRole: 'admin', isSubmitter: false, status: 'published' })).toEqual({
      allowed: false,
      code: 'CANNOT_EDIT_FINAL',
    });
    expect(getSubmissionEditDecision({ userRole: 'admin', isSubmitter: false, status: 'pending_admin' })).toEqual({
      allowed: true,
    });
    expect(getSubmissionEditDecision({ userRole: 'admin', isSubmitter: false, status: 'rejected' })).toEqual({
      allowed: true,
    });
    expect(getSubmissionEditDecision({ userRole: 'admin', isSubmitter: false, status: 'weird' })).toEqual({
      allowed: false,
      code: 'INVALID_STATUS',
    });
  });

  test('certificate-qr covers code generation, fallback URL, short/long NPK masking, and QR output', async () => {
    jest.doMock('../../src/config/env', () => ({ PUBLIC_VERIFY_BASE_URL: '', FRONTEND_ORIGIN: '' }));
    const qr = require('../../src/services/certificate-qr');

    expect(qr.generateVerificationCode()).toMatch(/^DLS-[0-9A-F]{12}$/);
    expect(qr.buildVerificationUrl('DLS-ABC')).toBe('http://127.0.0.1:5173/verify/DLS-ABC');
    expect(qr.maskEmployeeNpk('12')).toBe('**');
    expect(qr.maskEmployeeNpk('400001')).toBe('40**01');
    expect(await qr.generateQrSvg('https://example.com')).toContain('<svg');
    expect(await qr.generateQrDataUrl('https://example.com')).toMatch(/^data:image\/png;base64,/);
  });

  test('forum-upload enforces image MIME allowlist with 415 errors', () => {
    const { createImageUpload, forumImageUpload, courseCoverUpload } = require('../../src/middleware/forum-upload');
    expect(forumImageUpload).toBeDefined();
    expect(courseCoverUpload).toBeDefined();

    const custom = createImageUpload();
    const filter = custom.fileFilter;
    const okCb = jest.fn();
    filter({}, { mimetype: 'image/webp' }, okCb);
    expect(okCb).toHaveBeenCalledWith(null, true);

    const badCb = jest.fn();
    filter({}, { mimetype: 'application/pdf' }, badCb);
    const err = badCb.mock.calls[0][0];
    expect(err.status).toBe(415);
    expect(err.message).toContain('JPG, PNG, GIF, atau WebP');
  });

  test('hls-transcoder handles path validation, ffmpeg outcomes, S3 upload, DB updates, and job handler', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dls-hls-test-'));
    const uploadDir = path.join(tmpDir, 'uploads');
    const sourceVideo = path.join(uploadDir, 'demo.mp4');
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(sourceVideo, 'fake-mp4');

    let spawnMode = 'ok';
    let s3Enabled = true;
    const putObjectBuffer = jest.fn(async () => {});
    const mockQuery = jest.fn(async () => ({ recordset: [] }));

    jest.doMock('node:child_process', () => ({
      spawn: jest.fn((_cmd, args) => {
        const proc = new EventEmitter();
        setImmediate(() => {
          if (spawnMode === 'error') {
            proc.emit('error', new Error('ffmpeg missing'));
            return;
          }
          if (spawnMode === 'fail') {
            proc.emit('close', 1);
            return;
          }
          const outArg = args.at(-1);
          const outDir = path.dirname(outArg);
          fs.writeFileSync(path.join(outDir, 'master.m3u8'), '#EXTM3U');
          fs.writeFileSync(path.join(outDir, 'v0_seg_000.ts'), 'ts-bytes');
          proc.emit('close', 0);
        });
        return proc;
      }),
    }));
    jest.doMock('../../src/middleware/material-upload', () => ({ uploadDirectory: uploadDir }));
    jest.doMock('../../src/config/env', () => ({ FFMPEG_PATH: 'ffmpeg' }));
    jest.doMock('../../src/config/database', () => ({
      sql: { BigInt: 'BigInt', NVarChar: () => 'NVarChar' },
      pool: {
        connected: true,
        request() {
          const req = { input: () => req, query: mockQuery };
          return req;
        },
      },
    }));
    jest.doMock('../../src/services/media/object-storage', () => ({
      isObjectStorageEnabled: () => s3Enabled,
      putObjectBuffer,
    }));
    jest.doMock('../../src/services/app-logger', () => ({ logAppEvent: jest.fn() }));

    try {
      const hls = require('../../src/services/media/hls-transcoder');
      expect(hls.safeHlsDir('!!!')).toBeNull();
      expect(hls.safeHlsDir('../evil')).toContain('evil');
      expect(hls.buildFfmpegArgs('/in.mp4', '/out')).toContain('master.m3u8');

      await expect(hls.transcodeVideoToHls({ submissionId: 1, sourceFilePath: '/nonexistent.mp4' })).rejects.toThrow(
        'File sumber video tidak ditemukan'
      );

      // S3 enabled + both submissionId and materialId.
      const manifest = await hls.transcodeVideoToHls({ submissionId: 7, materialId: 9, sourceFilePath: sourceVideo });
      expect(manifest).toBe('/uploads/hls/mat_9/master.m3u8');
      expect(putObjectBuffer).toHaveBeenCalledTimes(2);
      expect(mockQuery).toHaveBeenCalledTimes(2);

      // S3 disabled + submissionId only.
      s3Enabled = false;
      const manifestSub = await hls.transcodeVideoToHls({ submissionId: 5, sourceFilePath: sourceVideo });
      expect(manifestSub).toBe('/uploads/hls/sub_5/master.m3u8');

      // Spawn error and non-zero exit code.
      spawnMode = 'error';
      await expect(hls.transcodeVideoToHls({ submissionId: 5, sourceFilePath: sourceVideo })).rejects.toThrow(
        'ffmpeg missing'
      );
      spawnMode = 'fail';
      await expect(hls.transcodeVideoToHls({ submissionId: 5, sourceFilePath: sourceVideo })).rejects.toThrow('code 1');

      // Job handler registration.
      spawnMode = 'ok';
      let handler;
      hls.registerHlsJobHandler((name, fn) => {
        if (name === 'video_hls_transcode') handler = fn;
      });
      const out = await handler({ materialId: 9, title: 'Demo', sourceFilePath: sourceVideo });
      expect(out.status).toBe('success');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('recertification-job handles disconnected DB, expiring/expired rows, and row failures', async () => {
    const past = new Date(Date.now() - 86400_000).toISOString();
    const soon = new Date(Date.now() + 86400_000 * 5).toISOString();
    const mockPool = {
      connected: false,
      request() {
        const req = {
          input: () => req,
          async query(text) {
            if (text.includes('SELECT TOP 100 sc.certificate_id')) {
              return {
                recordset: [
                  { certificate_id: 1, student_npk: '400001', title: 'ISO', expires_at: past },
                  { certificate_id: 2, student_npk: '400002', title: 'K3', expires_at: soon },
                  { certificate_id: 3, student_npk: '400003', title: 'ERR', expires_at: soon },
                ],
              };
            }
            if (text.includes('INSERT INTO dbo.lms_notifications') && req._fail) {
              throw new Error('insert failed');
            }
            return { recordset: [] };
          },
        };
        return req;
      },
    };
    const origRequest = mockPool.request.bind(mockPool);
    mockPool.request = () => {
      const req = origRequest();
      const origInput = req.input;
      req.input = (k, _t, v) => {
        if (k === 'npk' && v === '400003') req._fail = true;
        return origInput(k, _t, v);
      };
      return req;
    };

    jest.doMock('../../src/config/database', () => ({
      pool: mockPool,
      sql: { Int: 'Int', BigInt: 'BigInt', VarChar: () => 'VarChar', NVarChar: () => 'NVarChar' },
    }));
    jest.doMock('../../src/services/events/notification-events', () => ({ publishNotificationEvent: jest.fn() }));
    jest.doMock('../../src/services/app-logger', () => ({ logAppEvent: jest.fn() }));
    jest.doMock('../../src/services/jobs/mandatory-course-reminder', () => ({
      processMandatoryCourseReminders: jest.fn(),
    }));

    const recert = require('../../src/services/jobs/recertification-job');
    expect(await recert.processExpiringCertificates(30)).toEqual({ processed: 0 });

    mockPool.connected = true;
    const res = await recert.processExpiringCertificates(0);
    expect(res).toEqual({ processed: 3, notified: 2 });
    const stop = recert.startRecertificationWorker(1000);
    expect(typeof stop).toBe('function');
    stop();
  });

  test('backup-job-handler restores SQL Server and MySQL student rows with AES-256-GCM decryption', async () => {
    const secret = 'unit-test-jwt-secret-key';
    const key = crypto.createHash('sha256').update(secret).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update('hashed-pw', 'utf8'), cipher.final()]);
    const encryptedField = `enc:v1:${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc.toString('hex')}`;

    let failSql = false;
    let studentPoolRef = null;
    const tx = {
      begin: jest.fn(async () => {}),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {}),
    };
    const reattach = jest.fn(async () => {});
    const resetCache = jest.fn();

    class MockRequest {
      constructor() {
        this.params = {};
      }
      input(k, v) {
        this.params[k] = v;
        return this;
      }
      async query(text) {
        if (text.includes('sys.columns')) return { recordset: [{ name: 'id' }] };
        if (failSql && text.includes('MERGE')) throw new Error('merge boom');
        return { recordset: [] };
      }
    }
    class MockTransaction {
      begin() {
        return tx.begin();
      }
      commit() {
        return tx.commit();
      }
      rollback() {
        return tx.rollback();
      }
    }

    jest.doMock('../../src/config/env', () => ({ JWT_SECRET: secret }));
    jest.doMock('../../src/config/database', () => ({
      pool: {},
      sql: { Request: MockRequest, Transaction: MockTransaction, NVarChar: () => 'NVarChar' },
    }));
    jest.doMock('../../src/constants/backup-datasets', () => ({
      BACKUP_DATASETS: {
        users: { source: 'mssql', table: 'employee_accounts', keys: ['id'] },
        students: { source: 'mysql', table: 'student_accounts', keys: ['npk'] },
      },
      quoteBackupIdentifier: (n) => `[${n}]`,
    }));
    jest.doMock('../../src/services/student-auth', () => ({
      getStudentManagementPool: () => studentPoolRef,
    }));
    jest.doMock('../../src/services/account-delete', () => ({
      reattachOrphanedStudentHistory: reattach,
    }));
    jest.doMock('../../src/services/learner-stats', () => ({
      resetLearnerStatsCache: resetCache,
    }));

    const { registerBackupJobHandler } = require('../../src/services/jobs/backup-job-handler');
    let handler;
    registerBackupJobHandler((name, fn) => {
      if (name === 'backup_restore') handler = fn;
    });

    expect(await handler({ dataset: 'missing', rows: [] })).toContain('Tidak ada baris');
    await expect(handler({ dataset: 'users', rows: [{ wrong: 1 }] })).rejects.toThrow('Struktur backup');

    // SQL Server restore success with IDENTITY_INSERT ON/OFF and encrypted password_hash.
    expect(
      await handler({ dataset: 'users', rows: [{ id: 1, name: 'Admin', password_hash: encryptedField }] })
    ).toContain('1 baris dipulihkan');
    expect(tx.commit).toHaveBeenCalledTimes(1);

    // SQL Server bad encrypted format triggers rollback & IDENTITY_INSERT OFF cleanup.
    await expect(handler({ dataset: 'users', rows: [{ id: 1, password_hash: 'enc:v1:broken' }] })).rejects.toThrow(
      'Format enkripsi'
    );
    expect(tx.rollback).toHaveBeenCalled();

    failSql = true;
    await expect(handler({ dataset: 'users', rows: [{ id: 1, name: 'Fail' }] })).rejects.toThrow('merge boom');

    // MySQL student restore: unavailable pool first, then missing NPK rollback, then success.
    await expect(handler({ dataset: 'students', rows: [{ npk: '400001' }] })).rejects.toThrow('belum tersedia');

    const myConn = {
      beginTransaction: jest.fn(async () => {}),
      execute: jest.fn(async () => [{ insertId: 77 }]),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {}),
      release: jest.fn(),
    };
    studentPoolRef = { getConnection: jest.fn(async () => myConn) };

    await expect(handler({ dataset: 'students', rows: [{ npk: '' }] })).rejects.toThrow('tidak memiliki NPK');
    expect(myConn.rollback).toHaveBeenCalled();

    const msg = await handler({
      dataset: 'students',
      rows: [{ npk: '400001', fullname: 'Dina', password_hash: encryptedField, birth_date: '2000-05-01T00:00:00Z' }],
    });
    expect(msg).toContain('1 akun student dipulihkan');
    expect(reattach).toHaveBeenCalledWith(myConn, 77, '400001');
    expect(resetCache).toHaveBeenCalled();
  });
});
