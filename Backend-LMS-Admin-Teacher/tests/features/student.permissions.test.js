// Service-level tests: role-permissions cache and safeguards, course enrollment queries, and review-mail SMTP validation.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const nodemailer = require('nodemailer');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const studentAuth = require('../../src/services/student-auth');

// Role snapshot loads 4 roles, system safeguards force admin permissions, and updates produce a diff for audit.
test('role-permissions manages cache, safeguards, and edge cases', async () => {
  const origReq = pool.request;
  const origConnDesc = Object.getOwnPropertyDescriptor(pool, 'connected');
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;
  const rpPath = require.resolve('../../src/services/role-permissions');

  try {
    Object.defineProperty(pool, 'connected', { value: true, configurable: true });
    pool.request = () => ({
      input() {
        return this;
      },
      async query(q) {
        const s = String(q);
        if (s.includes('COUNT(*) AS total')) return { recordset: [{ total: 4 }] };
        if (s.includes('FROM dbo.lms_role_definitions')) {
          return {
            recordset: [
              {
                role_key: 'admin',
                display_name: 'Administrator',
                description: 'Admin',
                portal_target: 'staff',
                can_access_staff_portal: 1,
              },
              {
                role_key: 'teacher',
                display_name: 'Teacher',
                description: 'Teacher',
                portal_target: 'staff',
                can_access_staff_portal: 1,
              },
              {
                role_key: 'reviewer',
                display_name: 'Reviewer',
                description: 'Reviewer',
                portal_target: 'staff',
                can_access_staff_portal: 1,
              },
              {
                role_key: 'student',
                display_name: 'Student',
                description: 'Student',
                portal_target: 'student',
                can_access_staff_portal: 0,
              },
            ],
          };
        }
        if (s.includes('FROM dbo.lms_role_permissions')) {
          return {
            recordset: [
              { role_key: 'teacher', permission_key: 'courses.view', is_allowed: 1 },
              { role_key: 'reviewer', permission_key: 'materials.review', is_allowed: 1 },
            ],
          };
        }
        if (s.includes('FROM dbo.lms_role_audit_logs')) {
          return {
            recordset: [
              {
                audit_id: 1,
                role_key: 'teacher',
                changed_by: '100001',
                changed_by_name: 'Hendra',
                summary: 'Tambah izin',
                changes_json: '{"added":["quizzes.manage"]}',
                created_at: new Date(),
              },
            ],
          };
        }
        return { recordset: [] };
      },
    });
    sql.Transaction = class {
      async begin() {}
      async commit() {}
      async rollback() {}
    };
    sql.Request = class {
      input() {
        return this;
      }
      async query() {
        return { recordset: [] };
      }
    };

    delete require.cache[rpPath];
    const rp = require('../../src/services/role-permissions');
    rp.invalidateRoleCache();
    const snap = await rp.getRoleManagementSnapshot();
    assert.equal(snap.roles.length, 4);
    assert.equal(snap.auditLogs[0].changes.added[0], 'quizzes.manage');

    const safeguarded = rp.enforceSystemSafeguards('admin', { can_access_staff_portal: false, permissions: new Set() });
    assert.equal(safeguarded.can_access_staff_portal, true);
    assert.equal(safeguarded.permissions.has('roles.manage'), true);

    assert.equal(await rp.hasRolePermission('admin', 'roles.manage'), true);
    const prof = await rp.getRoleAccessProfile('teacher');
    assert.ok(prof.permissions.includes('courses.view'));

    const updated = await rp.updateRolePermissions({
      roleKey: 'teacher',
      permissions: ['courses.view', 'materials.submit'],
      actorNpk: '100001',
      note: 'Sync desk',
    });
    assert.ok(updated.diff);
  } finally {
    pool.request = origReq;
    if (origConnDesc) Object.defineProperty(pool, 'connected', origConnDesc);
    else delete pool.connected;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    delete require.cache[rpPath];
    require('../../src/services/role-permissions');
  }
});

// Enrollment recommendations, audience enrollment, and thumbnail URL resolution run cleanly against mocked pools.
test('course-enrollments and student-sync execute SQL queries cleanly', async () => {
  const origStuPool = studentAuth.getStudentManagementPool;
  const origReq = pool.request;
  const origSyncFlag = env.STUDENT_SYNC_ENABLED;
  const cePath = require.resolve('../../src/services/course-enrollments');
  const syncPath = require.resolve('../../src/services/student-sync');

  const fakeConn = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async query(q) {
      if (String(q).includes('SHOW TABLES')) return [[{ Tables_in_db: 'plants' }]];
      return [[]];
    },
    async execute(q) {
      if (String(q).includes('FROM student_accounts')) return [[{ student_id: 1 }]];
      if (String(q).includes('FROM courses')) return [[{ course_id: 10 }]];
      if (String(q).includes('FROM course_enrollments')) return [[]];
      if (String(q).includes('FROM course_enrollment_requests')) return [[]];
      if (String(q).includes('INSERT INTO departments')) return [{ insertId: 5 }];
      return [{ insertId: 44, affectedRows: 1 }];
    },
  };

  try {
    studentAuth.getStudentManagementPool = () => ({
      async getConnection() {
        return fakeConn;
      },
      async execute(q) {
        if (String(q).includes('FROM courses')) return [[{ course_id: 10, category: 'Wajib' }]];
        return [[{ affectedRows: 3 }, { affectedRows: 3 }]];
      },
    });
    pool.request = () => ({
      input() {
        return this;
      },
      async query(q) {
        if (String(q).includes('dbo.departments'))
          return { recordset: [{ department_id: 1, name: 'Produksi', is_active: true }] };
        if (String(q).includes('dbo.positions'))
          return { recordset: [{ position_id: 1, name: 'Operator', dept_name: 'Produksi', is_active: true }] };
        return { recordset: [{ plant_id: 1, name: 'Bekasi', is_active: true }] };
      },
    });

    delete require.cache[cePath];
    const ce = require('../../src/services/course-enrollments');
    const recId = await ce.createTeacherRecommendation({
      studentNpk: '400001',
      courseCode: 'DX-K3-001',
      teacherNpk: '300001',
      note: 'Wajib',
    });
    assert.equal(recId, 44);
    await ce.enrollCourseAudience({ courseCode: 'DX-K3-001', scope: 'all' });
    await ce.enrollCourseAudience({ courseCode: 'DX-K3-001', scope: 'specific', studentNpks: ['400001', '400002'] });
    await ce.enrollStudentInAllScopeCourses('400001');

    delete require.cache[syncPath];
    const sync = require('../../src/services/student-sync');
    assert.ok(
      sync.resolveStudentThumbnailUrl('/api/v1/courses/thumbnails/x.webp').includes('/courses/thumbnails/x.webp')
    );
  } finally {
    studentAuth.getStudentManagementPool = origStuPool;
    pool.request = origReq;
    env.STUDENT_SYNC_ENABLED = origSyncFlag;
    delete require.cache[cePath];
    delete require.cache[syncPath];
  }
});

// Invalid emails fail deliverability checks; valid invitations send through the stubbed SMTP transport.
test('review-mail validateEmailDeliverability and sendReviewInvitation', async () => {
  const dnsPromises = require('node:dns').promises;
  const origTransport = nodemailer.createTransport;
  const origResolveMx = dnsPromises.resolveMx;
  const origHost = env.SMTP_HOST;
  const origUser = env.SMTP_USER;
  const origPass = env.SMTP_PASSWORD;
  const origFrom = env.SMTP_FROM;
  const rmPath = require.resolve('../../src/services/mail/review-mail');

  try {
    env.SMTP_HOST = 'smtp.example.local';
    env.SMTP_USER = 'mailer';
    env.SMTP_PASSWORD = 'secret';
    env.SMTP_FROM = 'noreply@denso.local';
    dnsPromises.resolveMx = async () => [{ exchange: 'mx.denso.co.id', priority: 10 }];
    nodemailer.createTransport = () => ({
      async verify() {
        return true;
      },
      async sendMail(opts) {
        return { accepted: [opts.to], rejected: [], messageId: '<msg-1@denso.local>', response: '250 OK' };
      },
    });

    delete require.cache[rmPath];
    const rm = require('../../src/services/mail/review-mail');
    assert.equal(rm.isSmtpConfigured(), true);
    const badCheck = await rm.validateEmailDeliverability('not-an-email');
    assert.equal(badCheck.deliverable, false);

    const report = await rm.sendReviewInvitation({
      to: 'reviewer@denso.co.id',
      reviewerName: 'Rini',
      materialTitle: 'SOP LOTO',
      courseTitle: 'Safety LOTO',
      reviewUrl: 'http://127.0.0.1:5173/review?t=1',
      expiresAt: new Date(Date.now() + 86400000),
      throwOnFailure: false,
    });
    assert.equal(report.recipient, 'reviewer@denso.co.id');
    assert.equal(report.checks?.syntaxValid, true);
  } finally {
    dnsPromises.resolveMx = origResolveMx;
    nodemailer.createTransport = origTransport;
    env.SMTP_HOST = origHost;
    env.SMTP_USER = origUser;
    env.SMTP_PASSWORD = origPass;
    env.SMTP_FROM = origFrom;
    delete require.cache[rmPath];
    require('../../src/services/mail/review-mail');
  }
});
