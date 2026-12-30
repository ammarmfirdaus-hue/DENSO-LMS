// Consolidated test suite.
const http = require('node:http');
const express = require('express');
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');

// Consolidated section 1
async function invokeHttp(app, method, urlPath, body, headers = {}) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let parsed = text;
    try {
      parsed = JSON.parse(text);
    } catch {}
    return { status: res.status, body: parsed };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe('routes/courses/review.js workflow', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetModules();
  });

  // covers review-overview, submit-review, and edge cases.
  test('covers review-overview, submit-review, and edge cases', async () => {
    jest.resetModules();
    let reviewStatus = 'draft';
    const reviewerNpk = 'REV01';
    let completenessOk = true;

    const studentPool = {
      execute: jest.fn(async (q) => {
        if (q.includes('SELECT COUNT(*) AS cnt')) return [[{ cnt: 12 }]];
        return [[]];
      }),
    };

    jest.doMock('../../src/middleware/auth', () => ({
      requirePermission: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/services/student-sync', () => ({
      syncStudentNow: jest.fn(async () => true),
    }));
    jest.doMock('../../src/services/student-auth', () => ({
      getStudentManagementPool: () => studentPool,
    }));
    jest.doMock('../../src/services/course-enrollments', () => ({
      enrollCourseAudience: jest.fn(async () => ({ enrolled: 5 })),
    }));
    jest.doMock('../../src/services/mail/review-mail', () => ({
      sendReviewInvitation: jest.fn(async () => ({
        delivered: true,
        status: 'accepted',
        messageId: 'msg-1',
        smtpResponse: '250 OK',
        checks: { mxHosts: ['mx.denso.co.id'] },
        error: null,
      })),
      validateEmailDeliverability: jest.fn(async (email) => ({ deliverable: true, recipient: email })),
    }));
    jest.doMock('../../src/services/events/notification-events', () => ({
      publishNotificationEvent: jest.fn(),
    }));
    jest.doMock('../../src/routes/courses/overview', () => ({
      loadCourseOverview: jest.fn(async () => ({
        course: { course_id: 1, course_code: 'C01', title: 'Safety', reviewer_npk: reviewerNpk },
      })),
    }));
    jest.doMock('../../src/routes/courses/helpers', () => ({
      isReviewSession: (req) => Boolean(req.user.courseId),
      parseCourseRouteId: (raw) => {
        const n = Number(raw);
        return Number.isInteger(n) && n > 0 ? { success: true, data: n } : { success: false };
      },
      courseAccess: jest.fn(async (_id, user) => user.role !== 'teacher_denied'),
      getActiveLearnersForCourse: jest.fn(async () => ({ count: 2, npks: ['STU01', 'STU02'] })),
      validateCourseContentCompleteness: jest.fn(async () =>
        completenessOk ? { ok: true } : { ok: false, message: 'Belum lengkap', missing: ['posttest'] }
      ),
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: {
        BigInt: 'BigInt',
        VarChar: () => 'VarChar',
        NVarChar: () => 'NVarChar',
        Char: () => 'Char',
        DateTime2: 'DateTime2',
        Bit: 'Bit',
      },
      pool: {
        request() {
          return {
            input() {
              return this;
            },
            async query(q) {
              if (q.includes("AND role='reviewer'")) {
                return { recordset: [{ employee_npk: 'REV01', fullname: 'Reviewer Satu', email: 'rev@denso.co.id' }] };
              }
              if (q.includes('OUTPUT INSERTED.link_id')) {
                return { recordset: [{ link_id: 99 }] };
              }
              if (q.includes('SELECT TOP 1 1 AS ok FROM dbo.course_review_links')) {
                return { recordset: [{ ok: 1 }] };
              }
              if (q.includes('SELECT student_npk FROM dbo.course_target_students')) {
                return { recordset: [{ student_npk: 'STU01' }] };
              }
              if (q.includes('FROM dbo.courses') && q.includes('SELECT')) {
                return {
                  recordset: [
                    {
                      course_id: 1,
                      course_code: 'C01',
                      title: 'Safety',
                      enrollment_scope: 'specific',
                      review_status: reviewStatus,
                    },
                  ],
                };
              }
              if (q.includes('SELECT @@ROWCOUNT AS affected')) {
                return { recordset: [{ affected: 1 }] };
              }
              return { recordset: [] };
            },
          };
        },
      },
    }));

    const { registerReviewRoutes } = require('../../src/routes/courses/review');
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = {
        sub: req.headers['x-sub'] || 'ADM01',
        role: req.headers['x-role'] || 'admin',
        name: 'User Test',
        courseId: req.headers['x-cid'] ? Number(req.headers['x-cid']) : undefined,
      };
      next();
    });
    const router = express.Router();
    registerReviewRoutes(router);
    app.use('/', router);

    const ov = await invokeHttp(app, 'GET', '/1/review-overview', undefined, {
      'x-role': 'reviewer',
      'x-sub': 'REV01',
    });
    expect(ov.status).toBe(200);

    const sub = await invokeHttp(app, 'POST', '/1/submit-review');
    expect(sub.status).toBe(200);
    expect(sub.body.review_status).toBe('pending_admin');

    completenessOk = false;
    const subInc = await invokeHttp(app, 'POST', '/1/submit-review');
    expect(subInc.status).toBe(400);
    completenessOk = true;

    const verify = await invokeHttp(app, 'POST', '/verify-reviewer-email', { email: 'rev@denso.co.id' });
    expect(verify.status).toBe(200);
    expect(verify.body.report.deliverable).toBe(true);

    const sendRev = await invokeHttp(app, 'POST', '/1/send-to-reviewer', {
      reviewerEmail: 'rev@denso.co.id',
      adminComment: 'Siap',
    });
    expect(sendRev.status).toBe(200);
    expect(sendRev.body.emailSent).toBe(true);

    const decBad = await invokeHttp(app, 'POST', '/1/review-decision', { decision: 'rejected', comment: 'a' });
    expect(decBad.status).toBe(400);

    const decOk = await invokeHttp(
      app,
      'POST',
      '/1/review-decision',
      { decision: 'approved', comment: 'Bagus' },
      { 'x-role': 'reviewer', 'x-cid': '1' }
    );
    expect(decOk.status).toBe(200);

    const reqRev = await invokeHttp(app, 'POST', '/1/request-revision', { comment: 'Rapikan slide' });
    expect(reqRev.status).toBe(200);

    reviewStatus = 'draft';
    const pubTeacher = await invokeHttp(app, 'POST', '/1/publish', undefined, { 'x-role': 'teacher' });
    expect(pubTeacher.status).toBe(400);

    const pubAdmin = await invokeHttp(app, 'POST', '/1/publish');
    expect(pubAdmin.status).toBe(200);
    expect(pubAdmin.body.totalEnrolled).toBe(12);

    const unpubDraft = await invokeHttp(app, 'POST', '/1/unpublish', { reason: 'Perbaikan' });
    expect(unpubDraft.status).toBe(200);
    expect(unpubDraft.body.alreadyDraft).toBe(true);

    reviewStatus = 'published';
    const unpubLive = await invokeHttp(app, 'POST', '/1/unpublish', { reason: 'Update soal' });
    expect(unpubLive.status).toBe(200);
    expect(unpubLive.body.active_students_affected).toBe(2);
  });
});

// Consolidated section 2
const mysql = require('mysql2/promise');
const env = require('../../src/config/env');
const { pool } = require('../../src/config/database');
const studentSync = require('../../src/services/student-sync');
const studentAuth = require('../../src/services/student-auth');
const quizStore = require('../../src/services/quiz-store');
const analytics = require('../../src/services/dashboard-analytics');
const { loadCourseOverview, upsertCourseQuizInline } = require('../../src/routes/courses/overview');
let mysqlHandler = async (_q, _p) => [[]];
const mockConn = {
  async beginTransaction() {},
  async execute(q, p) {
    return mysqlHandler(q, p);
  },
  async query(q, p) {
    return mysqlHandler(q, p);
  },
  async commit() {},
  async rollback() {},
  release() {},
};
const mockPool = {
  async execute(q, p) {
    return mysqlHandler(q, p);
  },
  async query(q, p) {
    return mysqlHandler(q, p);
  },
  async getConnection() {
    return mockConn;
  },
  async end() {},
};

process.env.STUDENT_SYNC_ENABLED = 'true';
process.env.STUDENT_SYNC_INTERVAL_MS = '600000';
process.env.STUDENT_AUTH_ENABLED = 'true';
process.env.STUDENT_PUBLIC_API_URL = 'http://127.0.0.1:3001/api/v1/';

function handleDashboardAnalyticsStub(s, nowIso) {
  if (s.includes('total_courses') && s.includes('active_courses')) {
    return {
      recordsets: [
        [{ total_courses: 4, active_courses: 3, wajib_courses: 2, pilihan_courses: 1 }],
        [
          {
            active_employees: 5,
            active_teachers: 2,
            active_reviewers: 1,
            active_sessions: 6,
            published_materials: 8,
            visible_threads: 3,
          },
        ],
        [
          {
            distinct_students: 10,
            total_enrollments: 12,
            completed_enrollments: 6,
            active_enrollments: 6,
            dropped_enrollments: 0,
            avg_progress: 72.5,
            avg_score: 84.2,
            avg_quiz_score: 81.0,
            b0_25: 1,
            b26_50: 2,
            b51_75: 3,
            b76_100: 6,
            score_excellent: 5,
            score_good: 4,
            score_attention: 1,
            score_ungraded: 2,
          },
        ],
        [{ course_code: 'DX-K3-001' }],
      ],
      recordset: [],
    };
  }
  if (s.includes('material_type, COUNT_BIG')) {
    return {
      recordsets: [
        [
          { status: 'draft', total: 1 },
          { status: 'published', total: 2 },
          { status: 'rejected', total: 1 },
        ],
        [
          { material_type: 'pdf', total: 4 },
          { material_type: 'video', total: 2 },
        ],
        [
          {
            course_id: 10,
            course_code: 'DX-K3-001',
            title: 'K3',
            category: 'Wajib',
            session_count: 2,
            material_count: 3,
            student_count: 10,
            completed_count: 6,
            avg_progress: 80,
            avg_score: 85,
          },
        ],
      ],
      recordset: [],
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
        [
          {
            d: nowIso,
            active_courses: 3,
            active_employees: 5,
            active_students: 10,
            active_sessions: 6,
            published_materials: 8,
            pending_submissions: 1,
            completed_enrollments: 6,
            daily_activities: 5,
            avg_progress: 70,
          },
        ],
      ],
      recordset: [],
    };
  }
  return null;
}

const MSSQL_RECORDSET_RULES = [
  [
    'SELECT course_id,course_code,title,description,category,target_division,enrollment_scope',
    () => [
      {
        course_id: 10,
        course_code: 'DX-K3-001',
        title: 'K3',
        description: 'Desc',
        category: 'Wajib',
        target_division: 'Produksi',
        enrollment_scope: 'all',
        thumbnail_path: '/courses/thumbnails/a.webp',
        status: 'active',
        review_status: 'published',
        updated_at: new Date(),
      },
      {
        course_id: 11,
        course_code: 'DX-OPT-02',
        title: 'Lean',
        description: '',
        category: 'Pilihan',
        target_division: null,
        enrollment_scope: 'all',
        thumbnail_path: null,
        status: 'active',
        review_status: 'published',
        updated_at: new Date(),
      },
      {
        course_id: 12,
        course_code: 'DX-SPC-03',
        title: 'Khusus',
        description: '',
        category: 'Wajib',
        target_division: null,
        enrollment_scope: 'specific',
        thumbnail_path: null,
        status: 'active',
        review_status: 'published',
        updated_at: new Date(),
      },
    ],
  ],
  ['FROM dbo.course_target_students', () => [{ student_npk: '400001' }]],
  [
    'AS source_session_id',
    () => [
      {
        source_session_id: 201,
        title: 'Sesi 1',
        session_category: 'modul',
        sort_order: 1,
        status: 'active',
        course_code: 'DX-K3-001',
      },
    ],
  ],
  [
    'AS source_material_id',
    () => [
      {
        source_session_id: 201,
        course_code: 'DX-K3-001',
        source_material_id: 501,
        material_title: 'Panduan',
        material_type: 'pdf',
        min_read_minutes: 2,
        content: '',
        file_path: 'doc.pdf',
        material_sort: 1,
      },
    ],
  ],
  ['FROM dbo.departments', () => [{ department_id: 1, name: 'IT', is_active: true }]],
  ['FROM dbo.positions', () => [{ position_id: 1, name: 'Operator', is_active: true, dept_name: 'IT' }]],
  ['FROM dbo.plants', () => [{ plant_id: 1, name: 'Bekasi', is_active: true }]],
  [
    'score,grade_feedback,graded_at',
    () => [
      { student_npk: '400001', course_code: 'DX-K3-001', score: 92, grade_feedback: 'Bagus', graded_at: new Date() },
    ],
  ],
  [
    'FROM dbo.courses c',
    () => [
      {
        course_id: 10,
        course_code: 'DX-K3-001',
        title: 'K3',
        category: 'Wajib',
        enrollment_scope: 'specific',
        review_status: 'published',
        status: 'active',
        created_by: '100001',
      },
    ],
  ],
  [
    'FROM dbo.course_sessions',
    () => [
      {
        session_id: 201,
        title: 'Modul 1',
        session_category: 'modul',
        sort_order: 1,
        status: 'active',
        created_at: new Date(),
      },
    ],
  ],
  [
    'FROM dbo.course_materials m',
    () => [
      {
        material_id: 501,
        session_id: 201,
        title: 'PDF',
        material_type: 'pdf',
        content: '',
        file_path: 'doc.pdf',
        min_read_minutes: 2,
        sort_order: 1,
        created_at: new Date(),
      },
    ],
  ],
  ['FROM dbo.material_submissions ms', () => [{ submission_id: 1, session_id: 201, title: 'Sub', status: 'pending' }]],
  [
    'FROM dbo.course_review_links l',
    () => [
      {
        link_id: 9,
        reviewer_npk: '200001',
        recipient_email: 'rev@denso.co.id',
        email_delivery_status: 'sent',
        email_mx_hosts: 'mx1.denso.test',
      },
    ],
  ],
];

const MYSQL_STUB_RULES = [
  ['active_students', () => [[{ active_students: 12 }]]],
  ['pending_requests', () => [[{ pending_requests: 3 }]]],
  ['published_quizzes', () => [[{ published_quizzes: 4, attempts_total: 20, attempts_passed: 16 }]]],
  [
    'SELECT course_id,course_code',
    () => [
      [
        { course_id: 10, course_code: 'DX-K3-001', status: 'active' },
        { course_id: 11, course_code: 'DX-OPT-02', status: 'active' },
        { course_id: 12, course_code: 'DX-SPC-03', status: 'active' },
      ],
    ],
  ],
  ['SELECT course_id FROM courses', () => [[{ course_id: 10 }]]],
  ['SELECT quiz_id FROM course_quizzes', () => [[{ quiz_id: 301 }]]],
  [
    'FROM course_quizzes q',
    () => [
      [
        {
          quiz_id: 301,
          session_id: 201,
          quiz_type: 'module_quiz',
          title: 'QM',
          passing_score: 75,
          max_tab_violations: 3,
          status: 'published',
        },
        {
          quiz_id: 302,
          session_id: 0,
          quiz_type: 'post_test',
          title: 'PT',
          passing_score: 75,
          max_tab_violations: 3,
          status: 'published',
        },
      ],
    ],
  ],
  [
    'FROM course_quiz_questions',
    () => [[{ question_id: 1, question_type: 'pg', text: 'Q1', options: '["A","B"]', correct_option: 0, points: 100 }]],
  ],
  ['SELECT session_id FROM course_sessions', () => [[]]],
  ['SELECT session_id,source_session_id', () => [[{ session_id: 50, source_session_id: 201 }]]],
  ['SELECT material_id FROM course_materials', () => [[]]],
  ['source_material_id IS NOT NULL AND is_active=1', () => [[{ source_material_id: 999 }]]],
  [
    'FROM course_enrollments e',
    () => [
      [
        {
          student_npk: '400001',
          course_code: 'DX-K3-001',
          progress: 100,
          enrollment_status: 'completed',
          quiz_score: 90,
          updated_at: new Date(),
        },
      ],
    ],
  ],
  ['SHOW TABLES LIKE', () => [[{ Tables_in_dls: 'plants' }]]],
  ['INSERT INTO departments', () => [{ insertId: 1 }]],
  ['SELECT 1 FROM student_accounts', () => [[{ ok: 1 }]]],
  [
    'FROM student_accounts',
    () => [
      [{ student_id: 1, npk: '400001', fullname: 'Dina', email: 'd@denso.co.id', department: 'IT', status: 'active' }],
    ],
  ],
  [
    'FROM activity_logs a',
    () => [[{ activity_id: 1, activity_type: 'login', description: 'Masuk', employee_npk: '400001' }]],
  ],
];

// Verifies student-sync, student-auth, and edge cases.
test('student-sync, student-auth, and edge cases', async () => {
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
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      const analyticsRes = handleDashboardAnalyticsStub(s, nowIso);
      if (analyticsRes) return analyticsRes;
      for (const [needle, build] of MSSQL_RECORDSET_RULES) {
        if (s.includes(needle)) return { recordset: build() };
      }
      return { recordset: [{ total_enrollments: 5, active_students: 5 }] };
    },
  });

  mysqlHandler = async (q) => {
    const s = String(q);
    for (const [needle, build] of MYSQL_STUB_RULES) {
      if (s.includes(needle)) return build();
    }
    return [{ affectedRows: 1 }];
  };

  let stopSync;
  try {
    assert.equal(
      studentSync.resolveStudentThumbnailUrl('/courses/a.webp', 'http://127.0.0.1:3001/'),
      'http://127.0.0.1:3001/courses/a.webp'
    );
    assert.equal(
      studentSync.resolveStudentThumbnailUrl('https://cdn.test/a.webp', 'http://127.0.0.1:3001'),
      'https://cdn.test/a.webp'
    );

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
      {
        course_code: 'DX-K3-001',
        title: 'K3',
        description: '',
        category: 'Wajib',
        enrollment_scope: 'all',
        review_status: 'draft',
      },
      {
        title: 'Post Test Baru',
        passingScore: 80,
        maxTabViolations: 2,
        status: 'published',
        questions: [{ text: 'Soal?', options: ['A', 'B'], correctOption: 0 }],
      },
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
