const { test, describe, expect } = require('@jest/globals');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-only-jwt-secret-key-at-least-32-chars!!';
process.env.JWT_ISSUER = process.env.JWT_ISSUER || 'dls-admin-teacher-api';
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'dls-admin-teacher-web';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';

const env = require('../../src/config/env');
const { pool } = require('../../src/config/database');
const { errorHandler } = require('../../src/middleware/errors');

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  deleteStudentMaterial: jest.fn(async () => {})
}));

jest.mock('../../src/services/course-enrollments', () => ({
  enrollCourseAudience: jest.fn(async () => ({ enrolled: 1 }))
}));

const coursesRouter = require('../../src/routes/courses');

function makeToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE
  })}`;
}

async function withCoursesApp(fn) {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/courses', coursesRouter);
  app.use(errorHandler);
  const server = await new Promise((resolve) => {
    const s = http.createServer(app);
    s.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api/v1/courses`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe('courses/mutations edge validation and lock guards', () => {
  test('validates POST create guards (teacher direct publish, trainer, reviewer, duplicate 409) and PUT locks', async () => {
    const origReq = pool.request;
    let role = 'teacher';
    let sub = '300001';
    let trainerExists = true;
    let reviewerExists = true;
    let duplicateError = false;
    let courseLockStatus = 'pending_review';
    let courseAllowed = true;

    pool.request = () => ({
      input() { return this; },
      async query(sqlText) {
        const q = String(sqlText);
        if (q.includes('session_version')) {
          return { recordset: [{ employee_npk: sub, role, status: 'active', session_version: 1 }] };
        }
        if (q.includes("role='teacher'")) {
          return { recordset: trainerExists ? [{ valid: 1 }] : [] };
        }
        if (q.includes("role='reviewer'")) {
          return { recordset: reviewerExists ? [{ employee_npk: '200001', fullname: 'Rev', email: 'rev@denso.co.id' }] : [] };
        }
        if (q.includes('INSERT INTO dbo.courses')) {
          if (duplicateError) {
            const err = new Error('Duplicate key');
            err.number = 2627;
            throw err;
          }
          return { recordset: [{ course_id: 55, course_code: 'DX-055', title: 'Baru', category: 'Wajib', enrollment_scope: 'specific', review_status: 'pending_review' }] };
        }
        if (q.includes('AS allowed')) {
          return { recordset: courseAllowed ? [{ allowed: 1 }] : [] };
        }
        if (q.includes('SELECT review_status FROM dbo.courses')) {
          return { recordset: courseLockStatus ? [{ review_status: courseLockStatus }] : [] };
        }
        return { recordset: [] };
      }
    });

    try {
      await withCoursesApp(async (base) => {
        const teacherHeaders = {
          Authorization: makeToken({ sub: '300001', role: 'teacher', permissions: ['courses.create'] }),
          Origin: env.FRONTEND_ORIGIN,
          'Content-Type': 'application/json'
        };
        const adminHeaders = {
          Authorization: makeToken({ sub: '100001', role: 'admin', permissions: ['courses.create', 'courses.assign_trainer', 'courses.manage_cover'] }),
          Origin: env.FRONTEND_ORIGIN,
          'Content-Type': 'application/json'
        };

        // 1. Teacher cannot publish directly
        expect((await fetch(base, {
          method: 'POST', headers: teacherHeaders,
          body: JSON.stringify({ courseCode: 'DX-055', title: 'Kursus A', publishMode: 'publish_now' })
        })).status).toBe(403);

        // 2. Invalid trainer NPK -> 400 INVALID_TRAINER
        role = 'admin'; sub = '100001'; trainerExists = false;
        expect((await fetch(base, {
          method: 'POST', headers: adminHeaders,
          body: JSON.stringify({ courseCode: 'DX-055', title: 'Kursus A', trainerNpk: '999999' })
        })).status).toBe(400);

        // 3. Invalid reviewer email -> 400 INVALID_REVIEWER
        trainerExists = true; reviewerExists = false;
        expect((await fetch(base, {
          method: 'POST', headers: adminHeaders,
          body: JSON.stringify({ courseCode: 'DX-055', title: 'Kursus A', publishMode: 'submit_review', reviewerEmail: 'none@denso.co.id' })
        })).status).toBe(400);

        // 4. Duplicate course code -> 409
        reviewerExists = true; duplicateError = true;
        expect((await fetch(base, {
          method: 'POST', headers: adminHeaders,
          body: JSON.stringify({ courseCode: 'DX-055', title: 'Kursus A', enrollmentScope: 'specific', targetStudentNpks: ['400001'] })
        })).status).toBe(409);

        // 5. PUT locked course (pending_review -> 409 COURSE_IN_REVIEW_LOCKED) and thumbnail missing file (400)
        courseLockStatus = 'pending_review';
        expect((await fetch(`${base}/55`, {
          method: 'PUT', headers: adminHeaders,
          body: JSON.stringify({ title: 'Update Judul', category: 'Opsional' })
        })).status).toBe(409);

        courseLockStatus = null;
        expect((await fetch(`${base}/55/thumbnail`, { method: 'POST', headers: adminHeaders })).status).toBe(400);

        // 6. PUT invalid / inaccessible course
        expect((await fetch(`${base}/bad`, {
          method: 'PUT', headers: adminHeaders, body: JSON.stringify({ title: 'X', category: 'Wajib' })
        })).status).toBe(400);
        courseAllowed = false;
        expect((await fetch(`${base}/55`, {
          method: 'PUT', headers: adminHeaders, body: JSON.stringify({ title: 'Update', category: 'Wajib' })
        })).status).toBe(404);
      });
    } finally {
      pool.request = origReq;
    }
  });
});
