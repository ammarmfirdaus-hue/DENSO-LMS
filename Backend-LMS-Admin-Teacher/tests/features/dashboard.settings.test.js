const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const studentAuth = require('../../src/services/student-auth');
const { BACKUP_DATASETS } = require('../../src/constants/backup-datasets');
const { errorHandler } = require('../../src/middleware/errors');

jest.mock('../../src/services/mail/account-mail', () => ({
  sendAccountCredentials: jest.fn(async () => ({ sent: true })),
}));
jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  getStudentSyncStatus: jest.fn(() => ({ connected: true, syncing: false, lastSyncAt: new Date().toISOString() })),
  deleteStudentMaterial: jest.fn(async () => {}),
}));
jest.mock('../../src/services/review-transfer', () => ({
  transferReviewerTasks: jest.fn(async () => ({ transferred: 1 })),
}));
jest.mock('../../src/services/dashboard-analytics', () => ({
  getDashboardAnalytics: jest.fn(async () => ({ kpis: { totalCourses: 3 } })),
}));
jest.mock('../../src/services/activity-feed', () => ({
  getActivityFeed: jest.fn(async () => [{ activity_id: 1, activity_type: 'LOGIN', description: 'ok' }]),
}));
jest.mock('../../src/services/jobs/admin-jobs', () => ({
  createJob: jest.fn(async () => 888),
}));

const dashboardRouter = require('../../src/routes/dashboard');
const settingsRouter = require('../../src/routes/settings');
const { registerUserJobHandler } = require('../../src/services/jobs/user-job-handler');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/settings', settingsRouter);
  app.use(errorHandler);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

afterAll(async () => {
  await studentAuth.closeStudentAuthPool();
});

// Verifies user-job-handler covers email, deactivate, and edge cases.
test('user-job-handler covers email, deactivate, and edge cases', async () => {
  const handlers = {};
  registerUserJobHandler((type, fn) => {
    handlers[type] = fn;
  });
  const runUserJob = handlers.users;

  const mysql = require('mysql2/promise');
  const origPool = mysql.createPool;
  const origEnabled = env.STUDENT_AUTH_ENABLED;
  await studentAuth.closeStudentAuthPool();
  env.STUDENT_AUTH_ENABLED = 'true';

  const mockConn = {
    beginTransaction: jest.fn(async () => {}),
    execute: jest.fn(async (q) => {
      if (q.includes('FOR UPDATE')) return [[{ student_id: 2, account_type: 'student', status: 'active' }]];
      return [{ insertId: 99, affectedRows: 1 }];
    }),
    commit: jest.fn(async () => {}),
    rollback: jest.fn(async () => {}),
    release: jest.fn(),
  };
  const mockMysql = {
    query: jest.fn(async () => [[]]),
    execute: jest.fn(async (q) => {
      if (q.includes('status,password_hash,fullname,email FROM student_accounts')) {
        return [[{ status: 'active', password_hash: 'h', fullname: 'Dina', email: 'd@denso.co.id' }]];
      }
      if (q.includes('SELECT student_id, npk, department')) {
        return [
          [
            {
              student_id: 1,
              npk: '400001',
              department: 'IT',
              position_name: 'Staff',
              phone_number: null,
              birth_date: null,
              birth_place: null,
              plant: null,
              avatar_path: null,
            },
          ],
        ];
      }
      if (q.includes('DELETE FROM student_accounts')) {
        const err = new Error('FK');
        err.code = 'ER_ROW_IS_REFERENCED_2';
        throw err;
      }
      return [{ affectedRows: 1 }];
    }),
    getConnection: jest.fn(async () => mockConn),
    end: jest.fn(async () => {}),
  };
  mysql.createPool = jest.fn(() => mockMysql);

  jest.spyOn(sql.Transaction.prototype, 'begin').mockResolvedValue();
  jest.spyOn(sql.Transaction.prototype, 'commit').mockResolvedValue();
  jest.spyOn(sql.Transaction.prototype, 'rollback').mockResolvedValue();
  jest.spyOn(sql.Request.prototype, 'query').mockImplementation(async (q) => {
    const s = String(q);
    if (s.includes('SELECT role,status FROM dbo.employee_accounts'))
      return { recordset: [{ role: 'reviewer', status: 'active' }] };
    if (s.includes('material_submissions')) return { recordset: [{ has_pending: 1 }] };
    if (s.includes('COUNT(*) AS total')) return { recordset: [{ total: 2 }] };
    if (s.includes('SELECT employee_npk,role,status,password_hash'))
      return { recordset: [{ employee_npk: '200001', role: 'teacher', status: 'active', password_hash: 'x' }] };
    return {
      recordset: [{ fullname: 'Staff A', email: 's@denso.co.id', role: 'teacher', status: 'active' }],
      rowsAffected: [1],
    };
  });

  try {
    // Email resets (student + employee + bad password guard)
    await expect(
      runUserJob({ action: 'email', npk: '400001', role: 'student', password: 'short' }, { ownerNpk: '100001' })
    ).rejects.toThrow();
    const msgS = await runUserJob(
      { action: 'email', npk: '400001', role: 'student', password: 'ValidPassword#123' },
      { ownerNpk: '100001' }
    );
    expect(msgS).toMatch(/terkirim/i);
    const msgE = await runUserJob(
      { action: 'email', npk: '200001', role: 'teacher', password: 'ValidPassword#123' },
      { ownerNpk: '100001' }
    );
    expect(msgE).toMatch(/terkirim/i);

    // Student delete with FK history soft-deactivates
    const delStudentMsg = await runUserJob(
      { action: 'delete', npk: '400001', role: 'student' },
      { ownerNpk: '100001' }
    );
    expect(delStudentMsg).toMatch(/riwayat/i);

    // Reviewer delete transfers pending tasks when targetReviewerNpk provided
    const delRevMsg = await runUserJob(
      { action: 'delete', npk: '300001', role: 'reviewer', targetReviewerNpk: '300002' },
      { ownerNpk: '100001' }
    );
    expect(delRevMsg).toMatch(/dihapus permanen/i);

    // Upsert employee + student
    const upsEmp = await runUserJob(
      { action: 'upsert', npk: '200001', role: 'teacher', status: 'active', fullname: 'T', email: 't@denso.co.id' },
      { ownerNpk: '100001' }
    );
    expect(upsEmp).toMatch(/berhasil disimpan/i);

    // Direct student-auth helpers
    expect(await studentAuth.studentHasCourseAccess(1, 'DX-01')).toBe(false);
    expect(
      await studentAuth.promoteStudentAccountToTeacherShadow('400001', {
        fullname: 'D',
        email: 'd@d',
        passwordHash: 'h',
        status: 'active',
      })
    ).toBe(true);
    await expect(studentAuth.ensureTeacherShadowAccount({ npk: '400001', fullname: 'D' })).rejects.toMatchObject({
      status: 409,
    });
  } finally {
    await studentAuth.closeStudentAuthPool();
    mysql.createPool = origPool;
    env.STUDENT_AUTH_ENABLED = origEnabled;
    jest.restoreAllMocks();
  }
});

// Verifies dashboard and settings routes cover menu-badges and edge cases.
test('dashboard and settings routes cover menu-badges and edge cases', async () => {
  const admin = signToken({
    sub: '100001',
    role: 'admin',
    permissions: ['dashboard.view', 'courses.view', 'activity.view', 'settings.api'],
  });
  jest.spyOn(pool, 'request').mockImplementation(() => {
    const req = {
      input: () => req,
      query: async (q) => {
        const s = String(q);
        if (s.includes('FROM dbo.employee_accounts'))
          return { recordset: [{ employee_npk: '100001', password_hash: 'secret' }] };
        if (s.includes('COUNT_BIG'))
          return { recordset: [{ count: 3, active_courses: 2, active_employees: 5, active_sessions: 4 }] };
        if (s.includes('FROM dbo.courses c'))
          return { recordset: [{ course_id: 1, course_code: 'DX-01', title: 'LOTO' }] };
        return { recordset: [{ ok: 1 }] };
      },
    };
    return req;
  });

  const { server, baseUrl } = await startServer();
  try {
    const rConf = await fetch(`${baseUrl}/api/v1/settings/runtime-config`);
    expect(rConf.status).toBe(200);

    const rBadges = await fetch(`${baseUrl}/api/v1/dashboard/menu-badges`, { headers: { Authorization: admin } });
    expect(rBadges.status).toBe(200);
    const bJson = await rBadges.json();
    expect(bJson.badges.notifications).toBe(3);

    const rAnalytics = await fetch(`${baseUrl}/api/v1/dashboard/analytics?days=7`, {
      headers: { Authorization: admin },
    });
    expect(rAnalytics.status).toBe(200);
    const rSum = await fetch(`${baseUrl}/api/v1/dashboard/summary`, { headers: { Authorization: admin } });
    expect(rSum.status).toBe(200);
    const rCourses = await fetch(`${baseUrl}/api/v1/dashboard/courses`, { headers: { Authorization: admin } });
    expect(rCourses.status).toBe(200);

    // Export backup with encrypted hashes + signature, then test restore (invalid sig 400 -> valid 202)
    const rBackup = await fetch(`${baseUrl}/api/v1/settings/backup`, {
      method: 'POST',
      headers: { Authorization: admin, Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'selected', datasets: [Object.keys(BACKUP_DATASETS)[0]] }),
    });
    expect(rBackup.status).toBe(200);
    const backupJson = await rBackup.json();
    expect(backupJson.format).toBe('dls-lms-json-backup');
    expect(typeof backupJson.signature).toBe('string');

    const fdValid = new FormData();
    fdValid.append('backup', new Blob([JSON.stringify(backupJson)], { type: 'application/json' }), 'backup.json');
    const rRestore = await fetch(`${baseUrl}/api/v1/settings/backup/restore`, {
      method: 'POST',
      headers: { Authorization: admin, Origin: 'http://127.0.0.1:5173' },
      body: fdValid,
    });
    expect(rRestore.status).toBe(202);

    const tampered = { ...backupJson, signature: '0'.repeat(backupJson.signature.length) };
    const fdBad = new FormData();
    fdBad.append('backup', new Blob([JSON.stringify(tampered)], { type: 'application/json' }), 'bad.json');
    const rBadRestore = await fetch(`${baseUrl}/api/v1/settings/backup/restore`, {
      method: 'POST',
      headers: { Authorization: admin, Origin: 'http://127.0.0.1:5173' },
      body: fdBad,
    });
    expect(rBadRestore.status).toBe(400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    jest.restoreAllMocks();
  }
});
