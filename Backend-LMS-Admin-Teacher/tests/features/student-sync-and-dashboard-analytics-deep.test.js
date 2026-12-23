const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');

let mysqlHandler = async () => [[]];
const mockConn = {
  async beginTransaction() {},
  async execute(q, p) { return mysqlHandler(q, p); },
  async query(q, p) { return mysqlHandler(q, p); },
  async commit() {},
  async rollback() {},
  release() {}
};
const mockPool = {
  async execute(q, p) { return mysqlHandler(q, p); },
  async query(q, p) { return mysqlHandler(q, p); },
  async getConnection() { return mockConn; },
  async end() {}
};

process.env.STUDENT_SYNC_ENABLED = 'true';
process.env.STUDENT_SYNC_INTERVAL_MS = '600000';
process.env.STUDENT_AUTH_ENABLED = 'true';
process.env.STUDENT_PUBLIC_API_URL = 'http://127.0.0.1:3001/api/v1/';

const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const studentSync = require('../../src/services/student-sync');
const studentAuth = require('../../src/services/student-auth');
const quizStore = require('../../src/services/quiz-store');
const analytics = require('../../src/services/dashboard-analytics');
const { loadCourseOverview, upsertCourseQuizInline } = require('../../src/routes/courses/overview');

test('student-sync, student-auth, dashboard-analytics, and courses/overview services handle full sync and aggregations', async () => {
  const origReq = pool.request;
  const origAuthEnabled = env.STUDENT_AUTH_ENABLED;
  const origSyncEnabled = env.STUDENT_SYNC_ENABLED;
  env.STUDENT_AUTH_ENABLED = 'true';
  env.STUDENT_SYNC_ENABLED = 'true';
  await studentAuth.closeStudentAuthPool().catch(() => {});
  await quizStore.closeQuizStore().catch(() => {});
  const spyPool = jest.spyOn(mysql, 'createPool').mockReturnValue(mockPool);
  const spyConn = jest.spyOn(mysql, 'createConnection').mockResolvedValue(mockConn);
  const nowIso = new Date().toISOString().slice(0, 10);

  pool.request = () => ({
    input() { return this; },
    async query(q) {
      const s = String(q);
      // Dashboard analytics multi-recordset batches
      if (s.includes('total_courses') && s.includes('active_courses')) {
        return {
          recordsets: [
            [{ total_courses: 4, active_courses: 3, wajib_courses: 2, pilihan_courses: 1 }],
            [{ active_employees: 5, active_teachers: 2, active_reviewers: 1, active_sessions: 6, published_materials: 8, visible_threads: 3 }],
            [{ distinct_students: 10, total_enrollments: 12, completed_enrollments: 6, active_enrollments: 6, dropped_enrollments: 0, avg_progress: 72.5, avg_score: 84.2, avg_quiz_score: 81.0, b0_25: 1, b26_50: 2, b51_75: 3, b76_100: 6, score_excellent: 5, score_good: 4, score_attention: 1, score_ungraded: 2 }],
            [{ course_code: 'DX-K3-001' }]
          ],
          recordset: []
        };
      }
      if (s.includes('material_type, COUNT_BIG')) {
        return {
          recordsets: [
            [{ status: 'draft', total: 1 }, { status: 'published', total: 2 }, { status: 'rejected', total: 1 }],
            [{ material_type: 'pdf', total: 4 }, { material_type: 'video', total: 2 }],
            [{ course_id: 10, course_code: 'DX-K3-001', title: 'K3', category: 'Wajib', session_count: 2, material_count: 3, student_count: 10, completed_count: 6, avg_progress: 80, avg_score: 85 }]
          ],
          recordset: []
        };
      }
      if (s.includes('FROM dbo.activity_logs a') && s.includes('dashboard_daily_snapshots')) {
        return {
          recordsets: [
            [{ d: nowIso, total: 9 }],
            [{ d: nowIso, student_updates: 4, completed_updates: 2 }],
            [{ d: nowIso, submissions: 1 }],
            [{ d: nowIso, total: 1 }],
            [{ d: nowIso, total: 2 }],
            [{ d: nowIso, total: 1 }],
            [{ d: nowIso, active_courses: 3, active_employees: 5, active_students: 10, active_sessions: 6, published_materials: 8, pending_submissions: 1, completed_enrollments: 6, daily_activities: 5, avg_progress: 70 }]
          ],
          recordset: []
        };
      }
      // student-sync + overview SQL queries
      if (s.includes('SELECT course_id,course_code,title,description,category,target_division,enrollment_scope')) {
        return {
          recordset: [
            { course_id: 10, course_code: 'DX-K3-001', title: 'K3', description: 'Desc', category: 'Wajib', target_division: 'Produksi', enrollment_scope: 'all', thumbnail_path: '/courses/thumbnails/a.webp', status: 'active', review_status: 'published', updated_at: new Date() },
            { course_id: 11, course_code: 'DX-OPT-02', title: 'Lean', description: '', category: 'Pilihan', target_division: null, enrollment_scope: 'all', thumbnail_path: null, status: 'active', review_status: 'published', updated_at: new Date() },
            { course_id: 12, course_code: 'DX-SPC-03', title: 'Khusus', description: '', category: 'Wajib', target_division: null, enrollment_scope: 'specific', thumbnail_path: null, status: 'active', review_status: 'published', updated_at: new Date() }
          ]
        };
      }
      if (s.includes('FROM dbo.course_target_students')) return { recordset: [{ student_npk: '400001' }] };
      if (s.includes('AS source_session_id')) return { recordset: [{ source_session_id: 201, title: 'Sesi 1', session_category: 'modul', sort_order: 1, status: 'active', course_code: 'DX-K3-001' }] };
      if (s.includes('AS source_material_id')) return { recordset: [{ source_session_id: 201, course_code: 'DX-K3-001', source_material_id: 501, material_title: 'Panduan', material_type: 'pdf', min_read_minutes: 2, content: '', file_path: 'doc.pdf', material_sort: 1 }] };
      if (s.includes('FROM dbo.departments')) return { recordset: [{ department_id: 1, name: 'IT', is_active: true }] };
      if (s.includes('FROM dbo.positions')) return { recordset: [{ position_id: 1, name: 'Operator', is_active: true, dept_name: 'IT' }] };
      if (s.includes('FROM dbo.plants')) return { recordset: [{ plant_id: 1, name: 'Bekasi', is_active: true }] };
      if (s.includes('score,grade_feedback,graded_at')) return { recordset: [{ student_npk: '400001', course_code: 'DX-K3-001', score: 92, grade_feedback: 'Bagus', graded_at: new Date() }] };
      if (s.includes('FROM dbo.courses c')) {
        return { recordset: [{ course_id: 10, course_code: 'DX-K3-001', title: 'K3', category: 'Wajib', enrollment_scope: 'specific', review_status: 'published', status: 'active', created_by: '100001' }] };
      }
      if (s.includes('FROM dbo.course_sessions')) {
        return { recordset: [{ session_id: 201, title: 'Modul 1', session_category: 'modul', sort_order: 1, status: 'active', created_at: new Date() }] };
      }
      if (s.includes('FROM dbo.course_materials m')) {
        return { recordset: [{ material_id: 501, session_id: 201, title: 'PDF', material_type: 'pdf', content: '', file_path: 'doc.pdf', min_read_minutes: 2, sort_order: 1, created_at: new Date() }] };
      }
      if (s.includes('FROM dbo.material_submissions ms')) return { recordset: [{ submission_id: 1, session_id: 201, title: 'Sub', status: 'pending' }] };
      if (s.includes('FROM dbo.course_review_links l')) return { recordset: [{ link_id: 9, reviewer_npk: '200001', recipient_email: 'rev@denso.co.id', email_delivery_status: 'sent', email_mx_hosts: 'mx1.denso.test' }] };
      return { recordset: [{ total_enrollments: 5, active_students: 5 }] };
    }
  });

  mysqlHandler = async (q) => {
    const s = String(q);
    if (s.includes('active_students')) return [[{ active_students: 12 }]];
    if (s.includes('pending_requests')) return [[{ pending_requests: 3 }]];
    if (s.includes('published_quizzes')) return [[{ published_quizzes: 4, attempts_total: 20, attempts_passed: 16 }]];
    if (s.includes('SELECT course_id,course_code')) {
      return [[{ course_id: 10, course_code: 'DX-K3-001', status: 'active' }, { course_id: 11, course_code: 'DX-OPT-02', status: 'active' }, { course_id: 12, course_code: 'DX-SPC-03', status: 'active' }]];
    }
    if (s.includes('SELECT course_id FROM courses')) return [[{ course_id: 10 }]];
    if (s.includes('SELECT quiz_id FROM course_quizzes')) return [[{ quiz_id: 301 }]];
    if (s.includes('FROM course_quizzes q')) {
      return [[
        { quiz_id: 301, session_id: 201, quiz_type: 'module_quiz', title: 'QM', passing_score: 75, max_tab_violations: 3, status: 'published' },
        { quiz_id: 302, session_id: 0, quiz_type: 'post_test', title: 'PT', passing_score: 75, max_tab_violations: 3, status: 'published' }
      ]];
    }
    if (s.includes('FROM course_quiz_questions')) return [[{ question_id: 1, question_type: 'pg', text: 'Q1', options: '["A","B"]', correct_option: 0, points: 100 }]];
    if (s.includes('SELECT session_id FROM course_sessions')) return [[]];
    if (s.includes('SELECT session_id,source_session_id')) return [[{ session_id: 50, source_session_id: 201 }]];
    if (s.includes('SELECT material_id FROM course_materials')) return [[]];
    if (s.includes('source_material_id IS NOT NULL AND is_active=1')) return [[{ source_material_id: 999 }]];
    if (s.includes('FROM course_enrollments e')) return [[{ student_npk: '400001', course_code: 'DX-K3-001', progress: 100, enrollment_status: 'completed', quiz_score: 90, updated_at: new Date() }]];
    if (s.includes('SHOW TABLES LIKE')) return [[{ Tables_in_dls: 'plants' }]];
    if (s.includes('INSERT INTO departments')) return [{ insertId: 1 }];
    if (s.includes('SELECT 1 FROM student_accounts')) return [[{ ok: 1 }]];
    if (s.includes('FROM student_accounts')) return [[{ student_id: 1, npk: '400001', fullname: 'Dina', email: 'd@denso.co.id', department: 'IT', status: 'active' }]];
    if (s.includes('FROM activity_logs a')) return [[{ activity_id: 1, activity_type: 'login', description: 'Masuk', employee_npk: '400001' }]];
    return [{ affectedRows: 1 }];
  };

  let stopSync;
  try {
    assert.equal(studentSync.resolveStudentThumbnailUrl('/courses/a.webp', 'http://127.0.0.1:3001/'), 'http://127.0.0.1:3001/courses/a.webp');
    assert.equal(studentSync.resolveStudentThumbnailUrl('https://cdn.test/a.webp', 'http://127.0.0.1:3001'), 'https://cdn.test/a.webp');

    stopSync = await studentSync.startStudentSync();
    assert.equal(studentSync.getStudentSyncStatus().connected, true);
    assert.equal(await studentSync.syncStudentGradeNow('400001', 'DX-K3-001'), true);
    assert.equal(await studentSync.deleteStudentMaterial(501), true);
    assert.equal(await studentSync.syncOrgUnitsToStudent(), true);
    await stopSync();

    // student-auth helpers
    assert.equal(await studentAuth.authenticateStudent('400001', 'wrong'), null);
    assert.equal(await studentAuth.isStudentSessionActive({ studentId: 1, npk: '400001' }), true);
    assert.equal(await studentAuth.studentHasCourseAccess(1, 'DX-K3-001'), true);
    assert.equal(await studentAuth.studentHasSessionAccess(1, 'DX-K3-001', '201'), true);
    assert.equal((await studentAuth.getStudentIdentity(1)).npk, '400001');
    assert.equal((await studentAuth.listStudentActivityLogs(10)).length, 1);
    assert.equal((await studentAuth.listActiveStudentRecipients(10)).length, 1);
    assert.equal((await studentAuth.getActiveStudentRecipient('400001')).npk, '400001');

    // dashboard-analytics (admin + teacher)
    const adminDash = await analytics.getDashboardAnalytics({ user: { role: 'admin', sub: '100001' }, days: 7 });
    assert.equal(adminDash.summary.activeCourses, 3);
    assert.equal(adminDash.trends.length, 7);
    const teacherDash = await analytics.getDashboardAnalytics({ user: { role: 'teacher', sub: '300001' }, days: 30 });
    assert.equal(teacherDash.trends.length, 30);

    // courses/overview loadCourseOverview + upsertCourseQuizInline
    const ov = await loadCourseOverview(10, { user: { role: 'admin', sub: '100001' } });
    assert.equal(ov.course.course_code, 'DX-K3-001');
    assert.equal(ov.moduleQuizzes['201'].title, 'QM');
    assert.equal(ov.emailDelivery.recipientEmail, 'rev@denso.co.id');
    const qId = await upsertCourseQuizInline(
      { course_code: 'DX-K3-001', title: 'K3', description: '', category: 'Wajib', enrollment_scope: 'all', review_status: 'draft' },
      { title: 'Post Test Baru', passingScore: 80, maxTabViolations: 2, status: 'published', questions: [{ text: 'Soal?', options: ['A', 'B'], correctOption: 0 }] },
      '100001'
    );
    assert.equal(qId, 301);
  } finally {
    spyPool.mockRestore();
    spyConn.mockRestore();
    await studentAuth.closeStudentAuthPool().catch(() => {});
    await quizStore.closeQuizStore().catch(() => {});
    env.STUDENT_AUTH_ENABLED = origAuthEnabled;
    env.STUDENT_SYNC_ENABLED = origSyncEnabled;
    pool.request = origReq;
    if (stopSync) await stopSync().catch(() => {});
  }
});
