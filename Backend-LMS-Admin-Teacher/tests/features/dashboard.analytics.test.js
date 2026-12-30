const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const fs = require('node:fs');
const express = require('express');
const http = require('node:http');
const { pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const studentAuth = require('../../src/services/student-auth');
const studentSync = require('../../src/services/student-sync');
const quizStore = require('../../src/services/quiz-store');
const systemSettings = require('../../src/services/system-settings');
const { issueToken } = require('../../src/services/auth');

async function withServer(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({ sub: user.sub, role: user.role, name: user.name || 'Admin Tester', sessionVersion: 1 });
  const headers = {
    Authorization: `Bearer ${token}`,
    Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173',
    'Content-Type': 'application/json',
  };
  try {
    return await fn(`http://127.0.0.1:${port}${prefix}`, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// Verifies dashboard routes and analytics service aggregate badges, KPIs.
test('dashboard routes and analytics service aggregate badges, KPIs', async () => {
  const origReq = pool.request;
  const origStuPool = studentAuth.getStudentManagementPool;
  const origQuizStore = quizStore.getQuizStore;

  for (const m of ['../../src/routes/dashboard', '../../src/services/dashboard-analytics']) {
    try {
      delete require.cache[require.resolve(m)];
    } catch {}
  }

  let currentUser = { employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 };
  const todayIso = new Date().toISOString().slice(0, 10);
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version')) return { recordset: [currentUser] };
      if (s.includes('total_courses') && s.includes('active_employees')) {
        return {
          recordsets: [
            [{ total_courses: 3, active_courses: 2, wajib_courses: 1, pilihan_courses: 1 }],
            [
              {
                active_employees: 10,
                active_teachers: 2,
                active_reviewers: 1,
                active_sessions: 4,
                published_materials: 8,
                visible_threads: 5,
              },
            ],
            [
              {
                distinct_students: 6,
                total_enrollments: 8,
                completed_enrollments: 3,
                active_enrollments: 5,
                dropped_enrollments: 0,
                avg_progress: 64.5,
                avg_score: 82,
                avg_quiz_score: 84,
                b0_25: 1,
                b26_50: 2,
                b51_75: 2,
                b76_100: 3,
                score_excellent: 2,
                score_good: 3,
                score_attention: 1,
                score_ungraded: 2,
              },
            ],
            [{ course_code: 'DX-K3-001' }],
          ],
          recordset: [],
        };
      }
      if (s.includes('material_type') && s.includes('review_status')) {
        return {
          recordsets: [
            [
              { status: 'published', total: 2 },
              { status: 'draft', total: 1 },
            ],
            [
              { material_type: 'pdf', total: 4 },
              { material_type: 'video', total: 4 },
            ],
            [
              {
                course_id: 10,
                course_code: 'DX-K3-001',
                title: 'Safety LOTO',
                category: 'Wajib',
                session_count: 2,
                material_count: 4,
                student_count: 6,
                completed_count: 3,
                avg_progress: 65,
                avg_score: 85,
              },
            ],
          ],
          recordset: [],
        };
      }
      if (s.includes('activity_logs') && s.includes('student_updates')) {
        return {
          recordsets: [
            [{ d: todayIso, total: 5 }],
            [{ d: todayIso, student_updates: 4, completed_updates: 2 }],
            [{ d: todayIso, submissions: 1 }],
            [{ d: todayIso, total: 1 }],
            [{ d: todayIso, total: 2 }],
            [{ d: todayIso, total: 3 }],
            [
              {
                d: todayIso,
                active_courses: 2,
                active_employees: 10,
                active_students: 6,
                active_sessions: 4,
                published_materials: 8,
                pending_submissions: 1,
                completed_enrollments: 3,
                daily_activities: 5,
                avg_progress: 64,
              },
            ],
          ],
          recordset: [],
        };
      }
      if (s.includes('AS count')) return { recordset: [{ count: 120 }] };
      if (s.includes('active_sessions') && s.includes('FROM dbo.courses'))
        return { recordset: [{ active_courses: 2, active_employees: 10, active_sessions: 4 }] };
      if (s.includes('review_status'))
        return {
          recordset: [
            {
              course_id: 10,
              course_code: 'DX-K3-001',
              title: 'Safety LOTO',
              description: 'Desc',
              category: 'Wajib',
              enrollment_scope: 'all',
              review_status: 'published',
              session_count: 2,
              material_count: 4,
              target_student_count: 0,
              created_at: new Date(),
              updated_at: new Date(),
            },
          ],
        };
      return { recordset: [] };
    },
  });
  studentAuth.getStudentManagementPool = () => ({
    async execute(q) {
      const s = String(q);
      if (s.includes('course_enrollment_requests')) return [[{ count: 3 }]];
      return [
        [
          {
            course_code: 'DX-K3-001',
            student_npk: '400001',
            enrollment_status: 'completed',
            progress: 100,
            quiz_score: 90,
            score: 90,
            updated_at: new Date(),
          },
        ],
      ];
    },
  });
  quizStore.getQuizStore = () => ({
    async execute(q) {
      const s = String(q);
      if (s.includes('active_students')) return [[{ active_students: 12 }]];
      if (s.includes('pending_requests')) return [[{ pending_requests: 2 }]];
      if (s.includes('published_quizzes')) return [[{ published_quizzes: 2, attempts_total: 4, attempts_passed: 3 }]];
      return [[]];
    },
  });

  try {
    const dashboardRouter = require('../../src/routes/dashboard');
    await withServer('/api/v1/dashboard', dashboardRouter, { sub: '100001', role: 'admin' }, async (base, headers) => {
      const b = await (await fetch(`${base}/menu-badges`, { headers })).json();
      assert.equal(b.badges.notifications, '99+');
      assert.equal(b.badges['support-chat'], 'NEW');

      const a = await (await fetch(`${base}/analytics?days=7`, { headers })).json();
      assert.equal(a.summary.activeCourses, 2);
      assert.equal(a.summary.publishedQuizzes, 2);

      const sum = await (await fetch(`${base}/summary`, { headers })).json();
      assert.equal(sum.summary.active_courses, 2);

      const crs = await (await fetch(`${base}/courses`, { headers })).json();
      assert.equal(crs.courses[0].course_code, 'DX-K3-001');

      const act = await (await fetch(`${base}/activity`, { headers })).json();
      assert.ok(Array.isArray(act.activities));
    });

    currentUser = { employee_npk: '200001', role: 'reviewer', status: 'active', session_version: 1 };
    await withServer(
      '/api/v1/dashboard',
      dashboardRouter,
      { sub: '200001', role: 'reviewer' },
      async (base, headers) => {
        const res = await fetch(`${base}/menu-badges`, { headers });
        assert.equal(res.status, 200);
      }
    );
  } finally {
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origStuPool;
    quizStore.getQuizStore = origQuizStore;
    await quizStore.closeQuizStore().catch(() => {});
    await studentAuth.closeStudentAuthPool().catch(() => {});
  }
});

// Verifies settings routes handle runtime-config and edge cases.
test('settings routes handle runtime-config and edge cases', async () => {
  const origReq = pool.request;
  const origGetUrl = systemSettings.getApiBaseUrl;
  const origSaveUrl = systemSettings.saveApiBaseUrl;
  const origSync = studentSync.syncStudentNow;
  const origStatus = studentSync.getStudentSyncStatus;

  try {
    delete require.cache[require.resolve('../../src/routes/settings')];
  } catch {}
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version'))
        return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
      if (s.includes('employee_accounts'))
        return { recordset: [{ employee_npk: '100001', password_hash: '$2a$12$secret', role: 'admin' }] };
      return { recordset: [{ id: 1, token_hash: 'tok123' }] };
    },
  });
  systemSettings.getApiBaseUrl = () => 'http://127.0.0.1:3001/api/v1';
  systemSettings.saveApiBaseUrl = async (url) => ({ apiBaseUrl: url });
  studentSync.syncStudentNow = async () => true;
  studentSync.getStudentSyncStatus = () => ({ connected: true, lastSyncedAt: '2026-12-23T00:00:00Z' });

  try {
    const settingsRouter = require('../../src/routes/settings');
    await withServer('/api/v1/settings', settingsRouter, { sub: '100001', role: 'admin' }, async (base, headers) => {
      const rc = await fetch(`${base}/runtime-config`, {
        headers: { 'x-forwarded-host': 'lms.example.com', 'x-forwarded-proto': 'https' },
      });
      assert.equal(rc.status, 200);
      assert.ok((await rc.json()).apiBaseUrl);

      const apiRes = await (await fetch(`${base}/api`, { headers })).json();
      assert.equal(apiRes.studentSync.configured, true);

      const badPut = await fetch(`${base}/api`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ apiBaseUrl: 'bad-url' }),
      });
      assert.equal(badPut.status, 400);

      const okPut = await fetch(`${base}/api`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ apiBaseUrl: 'http://127.0.0.1:3001/api/v1' }),
      });
      assert.equal(okPut.status, 200);

      const syncRes = await fetch(`${base}/api/student-sync`, { method: 'POST', headers });
      assert.equal(syncRes.status, 200);

      const badBak = await fetch(`${base}/backup`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ scope: 'selected', datasets: ['unknown_table'] }),
      });
      assert.equal(badBak.status, 400);

      const bak = await fetch(`${base}/backup`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ scope: 'selected', datasets: ['employees'] }),
      });
      assert.equal(bak.status, 200);
      const bakJson = JSON.parse(await bak.text());
      assert.ok(String(bakJson.datasets.employees.rows[0].password_hash).startsWith('enc:v1:'));
      assert.ok(bakJson.signature);
    });
  } finally {
    pool.request = origReq;
    systemSettings.getApiBaseUrl = origGetUrl;
    systemSettings.saveApiBaseUrl = origSaveUrl;
    studentSync.syncStudentNow = origSync;
    studentSync.getStudentSyncStatus = origStatus;
    try {
      await fs.promises.unlink(`${__dirname}/../uploads`).catch(() => {});
    } catch {}
  }
});
