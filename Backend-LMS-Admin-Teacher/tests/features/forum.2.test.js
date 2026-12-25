const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const { errorHandler } = require('../../src/middleware/errors');

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => ({
    query: jest.fn(async () => [[{ student_id: 1, employee_npk: '400001', fullname: 'Dina', email: 'd@denso.co.id', status: 'active' }]]),
    execute: jest.fn(async () => [[{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }]])
  })),
  studentHasCourseAccess: jest.fn(async () => true),
  studentHasSessionAccess: jest.fn(async () => true),
  getStudentIdentity: jest.fn(async () => ({ npk: '400001', fullname: 'Dina', role: 'student' })),
  isStudentSessionActive: jest.fn(async () => true),
  closeStudentAuthPool: jest.fn(async () => {})
}));

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  deleteStudentMaterial: jest.fn(async () => {})
}));

jest.mock('../../src/routes/certificates-eligibility', () => ({
  buildEligibleStudentsList: jest.fn(async () => [{ student_id: 1, npk: '400001', fullname: 'Dina', completed_courses: 1 }]),
  checkStudentCompletionEligibility: jest.fn(async () => true)
}));

jest.mock('../../src/services/dashboard-analytics', () => ({
  getDashboardAnalytics: jest.fn(async () => ({ trends: [], divisions: [] }))
}));

const forumRouter = require('../../src/routes/forum');
const certificatesRouter = require('../../src/routes/certificates');
const materialWorkflowRouter = require('../../src/routes/material-workflow');
const dashboardRouter = require('../../src/routes/dashboard');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256', expiresIn: '5m', issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE
  })}`;
}

async function startServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/forum', forumRouter);
  app.use('/api/v1/certificates', certificatesRouter);
  app.use('/api/v1/material-workflow', materialWorkflowRouter);
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use(errorHandler);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

test('forum, certificates, published workflow, and dashboard routes cover management & student actions', async () => {
  const admin = signToken({
    sub: '100001', role: 'admin', name: 'Admin LMS',
    permissions: ['forum.view', 'forum.moderate', 'forum.participate', 'materials.publish', 'materials.view', 'materials.delete', 'dashboard.view']
  });
  const student = signToken({ sub: '400001', role: 'student', student_id: 1, name: 'Dina' });

  jest.spyOn(sql.Transaction.prototype, 'begin').mockResolvedValue();
  jest.spyOn(sql.Transaction.prototype, 'commit').mockResolvedValue();
  jest.spyOn(sql.Transaction.prototype, 'rollback').mockResolvedValue();
  jest.spyOn(sql.Request.prototype, 'query').mockImplementation(async (q) => {
    const s = String(q);
    if (s.includes('FROM dbo.material_submissions') && s.includes("status='approved'")) {
      return { recordset: [{ session_id: 2, title: 'Mat Approved', material_type: 'text', min_read_minutes: 1, content: '<p>Hi</p>', file_path: null, sort_order: 1 }] };
    }
    if (s.includes('INSERT INTO dbo.course_materials')) return { recordset: [{ material_id: 55 }] };
    if (s.includes('FROM dbo.course_materials m') && s.includes('WHERE m.material_id')) {
      return { recordset: [{ material_id: 55, title: 'Mat Approved', file_path: null, sub_file_path: null, submitted_by: '100001', course_code: 'DX-01', review_status: 'published' }] };
    }
    return { recordset: [] };
  });

  jest.spyOn(pool, 'request').mockImplementation(() => {
    const req = {
      input: () => req,
      query: async (q) => {
        const s = String(q);
        if (s.includes('AS allowed')) return { recordset: [{ allowed: 1 }] };
        if (s.includes('AS is_open')) return { recordset: [{ is_open: 1 }] };
        if (s.includes('FROM dbo.employee_accounts')) return { recordset: [{ npk: '100001', name: 'Admin LMS', role: 'admin' }] };
        if (s.includes('FROM dbo.forum_threads') && s.includes('WHERE thread_id=@id')) return { recordset: [{ thread_id: 7, course_code: 'DX-01', session_code: '2', status: 'visible' }] };
        if (s.includes('FROM dbo.forum_threads')) return { recordset: [{ thread_id: 7, course_code: 'DX-01', session_code: '2', title: 'T1', status: 'visible' }] };
        if (s.includes('FROM dbo.student_certificates')) return { recordset: [{ certificate_id: 1, student_id: 1, title: 'Cert LOTO' }] };
        if (s.includes('FROM dbo.course_materials')) return { recordset: [{ material_id: 55, title: 'Mat 55', file_path: null, course_code: 'DX-01', review_status: 'published', submitted_by: '100001' }] };
        return { recordset: [{ totalCourses: 3, activeCourses: 2, pendingReviews: 1, pendingSubmissions: 1, unreadNotifications: 2, unreadSupportChats: 1 }] };
      }
    };
    return req;
  });

  const { server, baseUrl } = await startServer();
  try {
    // Forum management + student session queries + toggle open
    expect((await fetch(`${baseUrl}/api/v1/forum/management/courses`, { headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/forum/management/threads?courseCode=DX-01&sessionCode=2`, { headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/forum/courses/DX-01/sessions/2`, { headers: { Authorization: student } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/forum/management/sessions/DX-01/2`, {
      method: 'PATCH',
      headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ isOpen: false })
    })).status).toBe(200);

    // Certificates listing & student lookup
    expect((await fetch(`${baseUrl}/api/v1/certificates/eligible-students?search=Dina`, { headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/certificates/students`, { headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/certificates?award_type=certificate&search=LOTO`, { headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/certificates`, { headers: { Authorization: student } })).status).toBe(200);

    // Material publish workflow + file access + delete
    expect((await fetch(`${baseUrl}/api/v1/material-workflow/submissions/10/publish`, { method: 'POST', headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/material-workflow/published`, { headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/material-workflow/published/55/file`, { headers: { Authorization: student } })).status).toBe(404);
    expect((await fetch(`${baseUrl}/api/v1/material-workflow/published/55`, { method: 'DELETE', headers: { Authorization: admin } })).status).toBe(200);

    // Dashboard routes
    expect((await fetch(`${baseUrl}/api/v1/dashboard/summary`, { headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/dashboard/courses`, { headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/dashboard/analytics`, { headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/dashboard/activity`, { headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/dashboard/menu-badges`, { headers: { Authorization: admin } })).status).toBe(200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    jest.restoreAllMocks();
  }
});
