const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { pool } = require('../../src/config/database');
const studentAuth = require('../../src/services/student-auth');
const quizStore = require('../../src/services/quiz-store');
const { errorHandler } = require('../../src/middleware/errors');

function signAuthToken(payload) {
  return jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}

jest.mock('../../src/services/quiz-store', () => ({
  getQuizStore: jest.fn(),
  closeQuizStore: jest.fn(async () => {}),
}));

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  deleteStudentMaterial: jest.fn(async () => {}),
}));

jest.mock('../../src/services/course-enrollments', () => ({
  enrollCourseAudience: jest.fn(async () => ({ enrolled: 2 })),
}));

jest.mock('../../src/services/events/notification-events', () => ({
  publishNotificationEvent: jest.fn(),
}));

const certificatesRouter = require('../../src/routes/certificates');
const coursesRouter = require('../../src/routes/courses');

const { uploadDirectory } = require('../../src/middleware/material-upload');

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use((req, _res, next) => {
    req.logAction = jest.fn();
    next();
  });
  app.use('/api/v1/certificates', certificatesRouter);
  app.use('/api/v1/courses', coursesRouter);
  app.use(errorHandler);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}

async function reqJson(baseUrl, method, p, { token, body } = {}) {
  const headers = { Origin: 'http://127.0.0.1:5173' };
  if (token) headers.Authorization = token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${p}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, body: json, text };
}

const adminToken = () =>
  `Bearer ${signAuthToken({ sub: '100001', role: 'admin', name: 'Admin Test', permissions: ['courses.create', 'courses.manage_sessions', 'courses.assign_trainer', 'materials.submit', 'enrollments.decide'] })}`;
const teacherToken = () =>
  `Bearer ${signAuthToken({ sub: '200001', role: 'teacher', name: 'Teacher Test', permissions: ['courses.create', 'courses.manage_sessions', 'materials.submit'] })}`;
const studentToken = () =>
  `Bearer ${signAuthToken({ sub: '400001', role: 'student', student_id: 1, name: 'Student Test' })}`;

afterAll(async () => {
  await studentAuth.closeStudentAuthPool();
});

// Verifies certificates routes cover listing filters, PDF.
test('certificates routes cover listing filters, PDF', async () => {
  const mysql = require('mysql2/promise');
  const origPool = mysql.createPool;
  const origEnabled = env.STUDENT_AUTH_ENABLED;
  await studentAuth.closeStudentAuthPool();
  env.STUDENT_AUTH_ENABLED = 'true';

  const mockMysql = {
    query: jest.fn(async () => [
      [
        {
          student_id: 1,
          employee_npk: '400001',
          fullname: 'Dina',
          email: 'd@denso.co.id',
          status: 'active',
          course_code: 'DX-01',
        },
      ],
    ]),
    execute: jest.fn(async (q) => {
      if (q.includes('FROM student_accounts')) return [[{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }]];
      return [[{ eligible: 1, completed_courses: 1 }]];
    }),
    end: jest.fn(async () => {}),
  };
  mysql.createPool = jest.fn(() => mockMysql);

  const uploadsDir = uploadDirectory;
  fs.mkdirSync(uploadsDir, { recursive: true });
  const beforeFiles = new Set(fs.readdirSync(uploadsDir));
  const tempCertName = `jest-cert-${Date.now()}.pdf`;
  const tempCertPath = path.join(uploadsDir, tempCertName);
  fs.writeFileSync(tempCertPath, '%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF');

  const queryMock = jest.fn(async (qText) => {
    const q = String(qText);
    if (q.includes('FROM dbo.employee_accounts')) return { recordset: [] };
    if (q.includes('FROM dbo.user_role_permissions')) return { recordset: [] };
    if (q.includes('FROM dbo.courses WHERE course_id'))
      return {
        recordset: [
          { course_id: 10, course_code: 'DX-01', title: 'K3', created_by: '100001', assigned_trainer_npk: '200001' },
        ],
      };
    if (q.includes('OUTPUT INSERTED.*'))
      return {
        recordset: [{ certificate_id: 55, student_id: 1, title: 'Sertifikat K3', file_path: 'mock-inserted.pdf' }],
      };
    if (q.includes('WHERE sc.certificate_id = @id')) {
      return {
        recordset: [
          {
            student_id: 1,
            course_id: 10,
            issued_by_npk: '100001',
            file_path: tempCertName,
            original_filename: 'cert.pdf',
            mime_type: 'application/pdf',
            course_created_by: '100001',
            course_trainer_npk: '200001',
          },
        ],
      };
    }
    if (q.includes('SELECT certificate_id, file_path, issued_by_npk'))
      return { recordset: [{ certificate_id: 55, file_path: tempCertName, issued_by_npk: '100001' }] };
    return {
      recordset: [
        {
          certificate_id: 55,
          student_id: 1,
          student_npk: '400001',
          student_name: 'Dina',
          award_type: 'certificate',
          title: 'Sertifikat K3',
        },
      ],
    };
  });
  const reqStub = { input: () => reqStub, query: queryMock };
  const spy = jest.spyOn(pool, 'request').mockReturnValue(reqStub);
  const { server, baseUrl } = await startServer();

  try {
    expect(
      (
        await reqJson(baseUrl, 'GET', '/api/v1/certificates?award_type=certificate&course_code=DX-01&search=K3', {
          token: adminToken(),
        })
      ).status
    ).toBe(200);
    expect((await reqJson(baseUrl, 'GET', '/api/v1/certificates', { token: studentToken() })).status).toBe(200);
    expect((await reqJson(baseUrl, 'GET', '/api/v1/certificates/students', { token: adminToken() })).status).toBe(200);
    expect((await reqJson(baseUrl, 'POST', '/api/v1/certificates', { token: adminToken(), body: {} })).status).toBe(
      400
    );

    const fdBad = new FormData();
    fdBad.append('student_id', '1');
    fdBad.append('title', 'Bad File');
    fdBad.append('file', new Blob(['plain'], { type: 'application/octet-stream' }), 'bad.exe');
    expect(
      (
        await fetch(`${baseUrl}/api/v1/certificates`, {
          method: 'POST',
          headers: { Authorization: adminToken(), Origin: 'http://127.0.0.1:5173' },
          body: fdBad,
        })
      ).status
    ).toBe(415);

    const fdFakePdf = new FormData();
    fdFakePdf.append('student_id', '1');
    fdFakePdf.append('title', 'Fake PDF');
    fdFakePdf.append('file', new Blob(['not a pdf'], { type: 'application/pdf' }), 'fake.pdf');
    expect(
      (
        await fetch(`${baseUrl}/api/v1/certificates`, {
          method: 'POST',
          headers: { Authorization: adminToken(), Origin: 'http://127.0.0.1:5173' },
          body: fdFakePdf,
        })
      ).status
    ).toBe(400);

    const fdOk = new FormData();
    fdOk.append('student_id', '1');
    fdOk.append('course_id', '10');
    fdOk.append('award_type', 'certificate');
    fdOk.append('title', 'Sertifikat K3 LOTO');
    fdOk.append('file', new Blob(['%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF'], { type: 'application/pdf' }), 'cert.pdf');
    const upOkRes = await fetch(`${baseUrl}/api/v1/certificates`, {
      method: 'POST',
      headers: { Authorization: adminToken(), Origin: 'http://127.0.0.1:5173' },
      body: fdOk,
    });
    const upOk = await upOkRes.json();
    expect(upOkRes.status).toBe(201);
    if (upOk?.data?.file_path && fs.existsSync(path.join(uploadsDir, upOk.data.file_path))) {
      fs.unlinkSync(path.join(uploadsDir, upOk.data.file_path));
    }

    expect(
      (await reqJson(baseUrl, 'GET', '/api/v1/certificates/55/file?download=1', { token: studentToken() })).status
    ).toBe(200);
    expect((await reqJson(baseUrl, 'GET', '/api/v1/certificates/abc/file', { token: studentToken() })).status).toBe(
      404
    );
    expect((await reqJson(baseUrl, 'DELETE', '/api/v1/certificates/55', { token: teacherToken() })).status).toBe(403);
    expect((await reqJson(baseUrl, 'DELETE', '/api/v1/certificates/55', { token: adminToken() })).status).toBe(200);
  } finally {
    server.close();
    spy.mockRestore();
    await studentAuth.closeStudentAuthPool();
    mysql.createPool = origPool;
    env.STUDENT_AUTH_ENABLED = origEnabled;
    if (fs.existsSync(tempCertPath)) fs.unlinkSync(tempCertPath);
    for (const f of fs.readdirSync(uploadsDir)) {
      if (!beforeFiles.has(f)) {
        try {
          fs.unlinkSync(path.join(uploadsDir, f));
        } catch {}
      }
    }
  }
});

// Verifies courses mutations & sessions-materials cover create and edge cases.
test('courses mutations & sessions-materials cover create and edge cases', async () => {
  quizStore.getQuizStore.mockResolvedValue({
    getQuiz: jest.fn(async () => ({ quizId: 30, questions: [] })),
    upsertQuiz: jest.fn(async () => ({ quizId: 30 })),
    deleteQuiz: jest.fn(async () => {}),
  });
  const queryMock = jest.fn(async (qText) => {
    const q = String(qText);
    if (q.includes('FROM dbo.employee_accounts') && q.includes("role='teacher'")) return { recordset: [{ valid: 1 }] };
    if (q.includes('FROM dbo.employee_accounts') && q.includes("role='reviewer'"))
      return { recordset: [{ employee_npk: '300001', fullname: 'Rev', email: 'rev@denso.co.id' }] };
    if (q.includes('FROM dbo.employee_accounts')) return { recordset: [] };
    if (q.includes('FROM dbo.courses WHERE course_id=@id') && !q.includes('UPDATE'))
      return {
        recordset: [
          {
            course_id: 25,
            course_code: 'DX-25',
            review_status: 'draft',
            created_by: '100001',
            assigned_trainer_npk: '200001',
          },
        ],
      };
    if (q.includes('INSERT INTO dbo.courses'))
      return {
        recordset: [
          {
            course_id: 25,
            course_code: 'DX-25',
            title: 'Course 25',
            category: 'Wajib',
            enrollment_scope: 'specific',
            review_status: 'published',
          },
        ],
      };
    if (q.includes('UPDATE dbo.courses SET'))
      return { recordset: [{ course_id: 25, course_code: 'DX-25', review_status: 'draft' }] };
    if (q.includes('SELECT COUNT(*) AS cnt FROM dbo.course_sessions')) return { recordset: [{ cnt: 0 }] };
    if (q.includes('INSERT INTO dbo.course_sessions'))
      return {
        recordset: [{ session_id: 77, title: 'Sesi Uji', session_category: 'modul', status: 'active', sort_order: 1 }],
      };
    if (q.includes('FROM dbo.course_sessions WHERE session_id=@sid'))
      return { recordset: [{ course_id: 25, title: 'Sesi Uji' }] };
    if (q.includes('FROM dbo.course_materials WHERE session_id=@sid')) return { recordset: [] };
    if (q.includes('FROM dbo.course_sessions s JOIN dbo.courses'))
      return { recordset: [{ course_id: 25, review_status: 'draft' }] };
    if (q.includes('INSERT INTO dbo.course_materials'))
      return { recordset: [{ material_id: 88, title: 'Teks LOTO', material_type: 'text' }] };
    return { recordset: [{ next_order: 1, review_status: 'draft', title: 'Course 25' }] };
  });
  const reqStub = { input: () => reqStub, query: queryMock };
  const spy = jest.spyOn(pool, 'request').mockReturnValue(reqStub);
  const { server, baseUrl } = await startServer();

  try {
    expect(
      (
        await reqJson(baseUrl, 'POST', '/api/v1/courses', {
          token: teacherToken(),
          body: { courseCode: 'DX-99', title: 'Forbidden Pub', category: 'Wajib', publishMode: 'publish_now' },
        })
      ).status
    ).toBe(403);
    expect(
      (
        await reqJson(baseUrl, 'POST', '/api/v1/courses', {
          token: adminToken(),
          body: {
            courseCode: 'DX-25',
            title: 'Course 25',
            description: 'Desc',
            category: 'Wajib',
            targetDivision: 'Produksi',
            trainerNpk: '200001',
            enrollmentScope: 'specific',
            targetStudentNpks: ['400001'],
            publishMode: 'publish_now',
          },
        })
      ).status
    ).toBe(201);
    expect(
      (
        await reqJson(baseUrl, 'PUT', '/api/v1/courses/25', {
          token: adminToken(),
          body: { title: 'Course 25 Edit', description: 'D', category: 'Opsional', enrollmentScope: 'all' },
        })
      ).status
    ).toBe(200);
    expect(
      (
        await reqJson(baseUrl, 'PUT', '/api/v1/courses/25/enrollment-scope', {
          token: adminToken(),
          body: { enrollmentScope: 'specific', targetStudentNpks: ['400001'] },
        })
      ).status
    ).toBe(200);

    expect(
      (
        await reqJson(baseUrl, 'POST', '/api/v1/courses/25/sessions', {
          token: adminToken(),
          body: { title: 'Sesi Uji', sessionCategory: 'modul', status: 'active' },
        })
      ).status
    ).toBe(201);
    expect(
      (
        await reqJson(baseUrl, 'PUT', '/api/v1/courses/sessions/77', {
          token: adminToken(),
          body: { title: 'Sesi Update', status: 'draft' },
        })
      ).status
    ).toBe(200);

    const fdMat = new FormData();
    fdMat.append('title', 'Teks Uji');
    fdMat.append('type', 'text');
    fdMat.append('content', '<p>Isi materi lengkap</p>');
    expect(
      (
        await fetch(`${baseUrl}/api/v1/courses/sessions/77/materials`, {
          method: 'POST',
          headers: { Authorization: adminToken() },
          body: fdMat,
        })
      ).status
    ).toBe(201);

    const fdBadUrl = new FormData();
    fdBadUrl.append('title', 'Bad URL');
    fdBadUrl.append('type', 'link');
    fdBadUrl.append('content', 'http://localhost/insecure');
    expect(
      (
        await fetch(`${baseUrl}/api/v1/courses/sessions/77/materials`, {
          method: 'POST',
          headers: { Authorization: adminToken() },
          body: fdBadUrl,
        })
      ).status
    ).toBe(400);

    expect((await reqJson(baseUrl, 'DELETE', '/api/v1/courses/sessions/77', { token: adminToken() })).status).toBe(200);
  } finally {
    server.close();
    spy.mockRestore();
  }
});
