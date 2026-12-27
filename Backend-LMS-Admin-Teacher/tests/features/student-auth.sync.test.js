// Background worker and student portal tests: admin job queue lifecycle, notification mail delivery, and student-auth/student-sync against mocked databases.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const mysql = require('mysql2/promise');
const nodemailer = require('nodemailer');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');

// Admin jobs encrypt payloads, drain queued items via registered handlers, and support stop, resume, and delete transitions.
test('admin-jobs encrypts, enqueues, and edge cases', async () => {
  const origReq = pool.request;
  const jobsPath = require.resolve('../../src/services/admin-jobs');
  let storedRow = null;

  try {
    pool.request = () => ({
      input(k, _t, v) { this[k] = v; return this; },
      async query(q) {
        const s = String(q);
        if (s.includes('INSERT INTO dbo.lms_admin_jobs')) {
          storedRow = {
            job_id: 501,
            job_type: this.type,
            created_by: this.owner,
            created_by_role: this.role,
            payload_ciphertext: this.ciphertext,
            payload_iv: this.iv,
            payload_tag: this.tag,
            processed_items: 0,
            success_count: 0,
            failure_count: 0,
            status: 'queued'
          };
          return { recordset: [{ job_id: 501 }] };
        }
        if (s.includes('UPDATE next_job SET status=\'running\'')) {
          if (storedRow && storedRow.status === 'queued') {
            storedRow.status = 'running';
            return { recordset: [storedRow] };
          }
          return { recordset: [] };
        }
        if (s.includes('SELECT status FROM dbo.lms_admin_jobs')) {
          return { recordset: storedRow ? [{ status: storedRow.status }] : [] };
        }
        if (s.includes("SET status=CASE WHEN status='queued'")) {
          if (storedRow && ['queued', 'running'].includes(storedRow.status)) {
            storedRow.status = 'stopped';
            return { recordset: [{ job_id: 501, status: 'stopped' }] };
          }
          return { recordset: [] };
        }
        if (s.includes("SET status='queued',cancel_requested=0")) {
          if (storedRow) { storedRow.status = 'queued'; return { recordset: [{ job_id: 501 }] }; }
          return { recordset: [] };
        }
        if (s.includes('DELETE FROM dbo.lms_admin_jobs')) {
          const ok = Boolean(storedRow);
          storedRow = null;
          return { recordset: ok ? [{ job_id: 501 }] : [] };
        }
        return { recordset: [] };
      }
    });

    delete require.cache[jobsPath];
    const jobs = require('../../src/services/admin-jobs');
    await assert.rejects(() => jobs.createJob({ ownerNpk: '1', ownerRole: 'admin', type: 'x', items: [] }));
    jobs.registerJobHandler('test_batch', async (item) => {
      if (item.fail) throw new Error('Item fail');
      return `OK ${item.label}`;
    });
    const stopWorker = await jobs.startAdminJobWorker();
    const jobId = await jobs.createJob({
      ownerNpk: '100001',
      ownerRole: 'admin',
      type: 'test_batch',
      items: [{ label: 'One' }, { label: 'Two', fail: true }]
    });
    assert.equal(jobId, 501);
    await new Promise((r) => setTimeout(r, 40));
    await stopWorker();

    storedRow = { job_id: 502, status: 'queued', payload_ciphertext: Buffer.from('x') };
    assert.equal(await jobs.stopJob(502, '100001', 1), true);
    assert.equal(await jobs.resumeJob(502, '100001', 1), true);
    assert.equal(await jobs.deleteJob(502, '100001', 1), true);
    storedRow = { job_id: 503, status: 'completed' };
    assert.equal(await jobs.clearCompletedJobs('100001', 1), 1);
  } finally {
    pool.request = origReq;
    delete require.cache[jobsPath];
  }
});

// The mail worker claims outbox rows, sends through the stubbed SMTP transport, and stops without leaking resources.
test('notification-mail worker claims outbox items and edge cases', async () => {
  const origReq = pool.request;
  const origTransport = nodemailer.createTransport;
  const origEnv = { host: env.SMTP_HOST, user: env.SMTP_USER, pass: env.SMTP_PASSWORD, from: env.SMTP_FROM };
  const nmPath = require.resolve('../../src/services/notification-mail');
  let sentBatch = false;

  try {
    env.SMTP_HOST = 'smtp.example.local';
    env.SMTP_USER = 'mailer';
    env.SMTP_PASSWORD = 'secret';
    env.SMTP_FROM = 'noreply@denso.local';
    nodemailer.createTransport = () => ({
      async sendMail() { return { accepted: ['u@denso.co.id'] }; },
      async close() {}
    });
    pool.request = () => ({
      input() { return this; },
      async query(q) {
        if (String(q).includes('@claimed') && !sentBatch) {
          sentBatch = true;
          return {
            recordset: [{
              email_id: 1,
              recipient_email: 'u@denso.co.id',
              recipient_name: 'Dina',
              attempts: 1,
              notification_title: 'Update Course',
              notification_message: 'Silakan cek materi',
              notification_category: 'info',
              sender_name: 'Admin'
            }]
          };
        }
        return { recordset: [] };
      }
    });

    delete require.cache[nmPath];
    const nm = require('../../src/services/notification-mail');
    assert.equal(nm.isMailConfigured(), true);
    const stopNm = nm.startNotificationMailWorker();
    await new Promise((r) => setTimeout(r, 40));
    await stopNm();
  } finally {
    pool.request = origReq;
    nodemailer.createTransport = origTransport;
    env.SMTP_HOST = origEnv.host;
    env.SMTP_USER = origEnv.user;
    env.SMTP_PASSWORD = origEnv.pass;
    env.SMTP_FROM = origEnv.from;
    delete require.cache[nmPath];
  }
});

// Student auth, account CRUD, teacher shadow provisioning, and grade sync all work against mocked MySQL and MSSQL pools.
test('student-auth and student-sync execute account CRUD and edge cases', async () => {
  const origReq = pool.request;
  const origCreatePool = mysql.createPool;
  const origCreateConn = mysql.createConnection;
  const origAuthEnabled = env.STUDENT_AUTH_ENABLED;
  const origSyncEnabled = env.STUDENT_SYNC_ENABLED;
  const saPath = require.resolve('../../src/services/student-auth');
  const ssPath = require.resolve('../../src/services/student-sync');

  const fakeConn = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async query(q) {
      if (String(q).includes('FROM courses')) return [[{ course_id: 10, course_code: 'DX-K3-001', status: 'active', enrollment_scope: 'all', category: 'Wajib' }]];
      if (String(q).includes('FROM course_sessions')) return [[{ session_id: 1, source_session_id: 1 }]];
      if (String(q).includes('FROM course_materials')) return [[{ source_material_id: 11 }]];
      return [[]];
    },
    async execute(q) {
      const s = String(q);
      if (s.includes('SELECT student_id,account_type,status FROM student_accounts')) return [[]];
      if (s.includes('SELECT student_id,account_type FROM student_accounts')) return [[{ student_id: 8, account_type: 'student' }]];
      return [{ insertId: 9, affectedRows: 1 }];
    }
  };
  const fakePool = {
    async getConnection() { return fakeConn; },
    async query(q) {
      if (String(q).includes('FROM activity_logs')) return [[{ activity_id: 1, activity_type: 'login', description: 'Masuk', employee_npk: '400001', actor_name: 'Dina', actor_role: 'student', created_at: new Date() }]];
      return [[{ npk: '400001', employee_npk: '400001', fullname: 'Dina', email: 'dina@denso.co.id', status: 'active' }]];
    },
    async execute(q) {
      const s = String(q);
      if (s.includes('SELECT student_id,npk,fullname,email,password_hash')) return [[{ student_id: 8, npk: '400001', fullname: 'Dina', email: 'dina@denso.co.id', password_hash: '$2b$12$invalidhash000000000000000000000000000000000000000000', status: 'active' }]];
      if (s.includes('SELECT status,password_hash,fullname,email')) return [[{ status: 'active', password_hash: 'h', fullname: 'Dina', email: 'dina@denso.co.id' }]];
      if (s.includes('SELECT student_id, npk, department')) return [[{ student_id: 8, npk: '400001', department: 'Produksi', position_name: 'Op', phone_number: null, birth_date: null, birth_place: null, plant: 'Bekasi', avatar_path: null }]];
      if (s.includes('SELECT student_id FROM student_accounts WHERE npk=?')) return [[]];
      if (s.includes('SELECT s.npk AS student_npk')) return [[{ student_npk: '400001', course_code: 'DX-K3-001', progress: 80, enrollment_status: 'active', quiz_score: 85, updated_at: new Date() }]];
      return [[{ npk: '400001', fullname: 'Dina', email: 'dina@denso.co.id' }], { affectedRows: 1 }];
    },
    async end() {}
  };

  try {
    env.STUDENT_AUTH_ENABLED = 'true';
    env.STUDENT_SYNC_ENABLED = 'true';
    mysql.createPool = () => fakePool;
    mysql.createConnection = async () => ({ ...fakePool, end: async () => {} });
    pool.request = () => ({
      input() { return this; },
      async query(q) {
        const s = String(q);
        if (s.includes('FROM dbo.courses') && !s.includes('course_sessions')) return { recordset: [{ course_id: 10, course_code: 'DX-K3-001', title: 'Safety', description: 'Desc', category: 'Wajib', target_division: null, enrollment_scope: 'all', thumbnail_path: '/thumb.webp', status: 'active', review_status: 'published', updated_at: new Date() }] };
        if (s.includes('FROM dbo.course_sessions s')) return { recordset: [{ source_session_id: 1, title: 'S1', session_category: 'modul', sort_order: 1, status: 'active', course_code: 'DX-K3-001', session_id: 1, session_title: 'S1', session_sort: 1, session_status: 'active', material_id: 11, source_material_id: 11, material_title: 'M1', material_type: 'text', min_read_minutes: 1, content: 'Hi', file_path: null, material_sort: 1 }] };
        if (s.includes('FROM dbo.student_progress_snapshots')) return { recordset: [{ student_npk: '400001', course_code: 'DX-K3-001', score: 90, grade_feedback: 'Mantap', graded_at: new Date() }] };
        return { recordset: [] };
      }
    });

    delete require.cache[saPath];
    const sa = require('../../src/services/student-auth');
    assert.equal(await sa.authenticateStudent('400001', 'wrong'), null);
    assert.equal(await sa.isStudentSessionActive({ studentId: 8, npk: '400001' }), true);
    assert.equal(await sa.studentHasCourseAccess(8, 'DX-K3-001'), true);
    assert.equal(await sa.studentHasSessionAccess(8, 'DX-K3-001', '1'), true);
    assert.equal((await sa.getStudentIdentity(8)).npk, '400001');
    assert.equal((await sa.listStudentActivityLogs(10)).length, 1);
    assert.equal((await sa.listActiveStudentRecipients(10)).length, 1);
    assert.ok(await sa.getActiveStudentRecipient('400001'));
    await sa.createStudentAccount({ npk: '400009', fullname: 'Adi', email: 'adi@denso.co.id', passwordHash: 'h' });
    assert.equal((await sa.listStudentAccounts()).length, 1);
    await sa.updateStudentAccount('400001', { newNpk: '400002', fullname: 'Dina R', email: 'd@d.id', status: 'active' });
    assert.equal((await sa.getStudentAccountState('400001')).status, 'active');
    assert.equal(await sa.promoteStudentAccountToTeacherShadow('400001', { fullname: 'Dina', email: 'd@d.id', passwordHash: 'h', status: 'active' }), true);
    assert.equal(await sa.ensureTeacherShadowAccount({ npk: '300001', fullname: 'T1' }), 9);

    delete require.cache[ssPath];
    const ss = require('../../src/services/student-sync');
    const stopSync = await ss.startStudentSync();
    assert.equal(ss.getStudentSyncStatus().connected, true);
    await ss.syncStudentGradeNow('400001', 'DX-K3-001');
    await stopSync();
  } finally {
    await require('../../src/services/student-auth').closeStudentAuthPool().catch(() => {});
    pool.request = origReq;
    mysql.createPool = origCreatePool;
    mysql.createConnection = origCreateConn;
    env.STUDENT_AUTH_ENABLED = origAuthEnabled;
    env.STUDENT_SYNC_ENABLED = origSyncEnabled;
    delete require.cache[saPath];
    delete require.cache[ssPath];
  }
});

