const express = require('express');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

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

describe('courses/sessions-materials, courses/public, and server app', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetModules();
  });

  // Verifies courses/sessions-materials handles session CRUD and edge cases.
  test('courses/sessions-materials handles session CRUD and edge cases', async () => {
    jest.resetModules();
    let existingCategoryCnt = 0;
    const fakeUploadedFile = null;
    const cleanMock = jest.fn();

    jest.doMock('../../src/middleware/auth', () => ({
      requirePermission: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/middleware/rate-limit', () => ({
      uploadLimiter: (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/middleware/material-upload', () => ({
      materialUpload: {
        single: () => (req, _res, next) => {
          req.file = fakeUploadedFile;
          next();
        },
      },
      hasExpectedFileSignature: jest.fn(async () => true),
    }));
    jest.doMock('../../src/services/media/image-converter', () => ({
      convertDiskImageToWebP: jest.fn(async () => {}),
    }));
    jest.doMock('../../src/services/student-sync', () => ({
      syncStudentNow: jest.fn(async () => true),
      deleteStudentMaterial: jest.fn(async () => {}),
    }));
    jest.doMock('../../src/routes/courses/helpers', () => ({
      materialTypes: ['text', 'link', 'video', 'pdf', 'image', 'document', 'audio'],
      typeExtensions: { pdf: ['.pdf'], document: ['.docx'], image: ['.png'], audio: ['.mp3'], video: ['.mp4'] },
      isYouTubeUrl: (u) => /youtu\.be|youtube\.com/.test(String(u)),
      cleanUploadedFile: cleanMock,
      materialFileOnDisk: () => null,
      parseCourseRouteId: (raw) => {
        const n = Number(raw);
        return Number.isInteger(n) && n > 0 ? { success: true, data: n } : { success: false };
      },
      courseAccess: jest.fn(async () => true),
      getCourseEditLock: jest.fn(async () => null),
      resetCourseReviewForTeacherEdit: jest.fn(async () => true),
      sendCoursePublishedLock: (res) => res.status(409).json({ error: { code: 'LOCKED' } }),
      parseAndProcessMaterialUpload: jest.fn(async (req) => ({
        data: {
          title: req.body?.title || 'Materi X',
          type: req.body?.type || 'text',
          content: req.body?.content || '',
          minReadMinutes: 2,
          sortOrder: 1,
        },
      })),
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: { BigInt: 'BigInt', Int: 'Int', VarChar: () => 'V', NVarChar: () => 'NV' },
      pool: {
        request() {
          return {
            input() {
              return this;
            },
            async query(q) {
              if (q.includes('SELECT COUNT(*) AS cnt FROM dbo.course_sessions')) {
                return { recordset: [{ cnt: existingCategoryCnt }] };
              }
              if (q.includes('INSERT INTO dbo.course_sessions')) {
                return { recordset: [{ session_id: 21, title: 'Sesi Baru', session_category: 'pretest' }] };
              }
              if (q.includes('SELECT course_id, title FROM dbo.course_sessions')) {
                return { recordset: [{ course_id: 1, title: 'Sesi Lama' }] };
              }
              if (q.includes('SELECT s.course_id, c.review_status')) {
                return { recordset: [{ course_id: 1, review_status: 'draft' }] };
              }
              if (q.includes('SELECT material_id, file_path FROM dbo.course_materials')) {
                return { recordset: [] };
              }
              if (q.includes('MAX(sort_order)')) {
                return { recordset: [{ next_order: 2 }] };
              }
              return { recordset: [{ material_id: 300 }] };
            },
          };
        },
      },
    }));

    const { registerSessionMaterialRoutes } = require('../../src/routes/courses/sessions-materials');
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = { sub: 'TCH01', role: 'teacher' };
      next();
    });
    const router = express.Router();
    registerSessionMaterialRoutes(router);
    app.use('/', router);

    const createOk = await invokeHttp(app, 'POST', '/1/sessions', {
      title: 'Pretest Course',
      sessionCategory: 'pretest',
    });
    expect(createOk.status).toBe(201);

    existingCategoryCnt = 1;
    const createDup = await invokeHttp(app, 'POST', '/1/sessions', { title: 'Pretest 2', sessionCategory: 'pretest' });
    expect(createDup.status).toBe(409);

    const updateDup = await invokeHttp(app, 'PUT', '/sessions/21', { sessionCategory: 'pretest' });
    expect(updateDup.status).toBe(409);
    existingCategoryCnt = 0;

    const updateOk = await invokeHttp(app, 'PUT', '/sessions/21', { title: 'Pretest Edit', sortOrder: 1 });
    expect(updateOk.status).toBe(200);

    const delOk = await invokeHttp(app, 'DELETE', '/sessions/21');
    expect(delOk.status).toBe(200);

    const shortText = await invokeHttp(app, 'POST', '/sessions/21/materials', {
      title: 'M',
      type: 'text',
      content: 'hi',
    });
    expect(shortText.status).toBe(400);

    const badLink = await invokeHttp(app, 'POST', '/sessions/21/materials', {
      title: 'Link',
      type: 'link',
      content: 'http://localhost/insecure',
    });
    expect(badLink.status).toBe(400);

    const badVideo = await invokeHttp(app, 'POST', '/sessions/21/materials', {
      title: 'Vid',
      type: 'video',
      content: 'not-youtube',
    });
    expect(badVideo.status).toBe(400);

    const missingPdf = await invokeHttp(app, 'POST', '/sessions/21/materials', {
      title: 'PDF',
      type: 'pdf',
      content: '',
    });
    expect(missingPdf.status).toBe(400);
  });

  // Verifies courses/public and server.js handle thumbnails and edge cases.
  test('courses/public and server.js handle thumbnails and edge cases', async () => {
    jest.resetModules();
    jest.unmock('../../src/middleware/auth');
    jest.unmock('../../src/middleware/rate-limit');
    jest.unmock('../../src/middleware/material-upload');
    jest.unmock('../../src/services/media/image-converter');
    jest.unmock('../../src/services/student-sync');
    jest.unmock('../../src/routes/courses/helpers');
    const tmpThumb = path.join(os.tmpdir(), 'dls-test-thumb.webp');
    fs.writeFileSync(tmpThumb, 'WEBP');
    const dbHealthOk = true;
    let linkRows = [{ link_id: 9, course_id: 1, reviewer_npk: 'REV01' }];
    const reviewerRows = [{ employee_npk: 'REV01', fullname: 'Reviewer', email: 'rev@denso.co.id' }];

    jest.doMock('../../src/config/env', () => ({
      NODE_ENV: 'test',
      PORT: 3001,
      HOST: '127.0.0.1',
      JWT_SECRET: 'test-jwt-secret-must-be-long-enough-1234',
      JWT_ISSUER: 'denso-lms',
      JWT_AUDIENCE: 'denso-lms-clients',
      SSO_COOKIE_NAME: 'dls_sso',
      FRONTEND_ORIGIN: 'http://127.0.0.1:5173',
      ALLOWED_ORIGINS: ['http://127.0.0.1:5173'],
      TRUST_PROXY: 'false',
      STUDENT_AUTH_ENABLED: 'false',
    }));
    jest.doMock('../../src/routes/courses/helpers', () => ({
      THUMBNAIL_PATH_PREFIX: '/courses/thumbnails/',
      THUMBNAIL_FILENAME_REGEX: /^[a-f0-9-]+\.webp$/i,
      resolveStoredThumbnailPath: () => tmpThumb,
    }));
    jest.doMock('../../src/routes/courses/overview', () => ({
      loadCourseOverview: jest.fn(async () => ({ course: { course_id: 1, title: 'Safety' } })),
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: { NVarChar: () => 'NV', Char: () => 'C', VarChar: () => 'V' },
      connectDatabase: jest.fn(async () => {}),
      pool: {
        close: jest.fn(async () => {}),
        request() {
          return {
            input() {
              return this;
            },
            async query(q) {
              if (q.trim().startsWith('SELECT 1')) {
                if (!dbHealthOk) throw new Error('SQL down');
                return { recordset: [{ ok: 1 }] };
              }
              if (q.includes('SELECT TOP 1 course_id FROM dbo.courses')) {
                return { recordset: [{ course_id: 1 }] };
              }
              if (q.includes('UPDATE dbo.course_review_links')) {
                return { recordset: linkRows };
              }
              if (q.includes("AND role='reviewer'")) {
                return { recordset: reviewerRows };
              }
              return { recordset: [] };
            },
          };
        },
      },
    }));

    try {
      const { registerPublicRoutes } = require('../../src/routes/courses/public');
      const pubApp = express();
      pubApp.use(express.json());
      const pubRouter = express.Router();
      registerPublicRoutes(pubRouter);
      pubApp.use('/', pubRouter);

      const badThumb = await invokeHttp(pubApp, 'GET', '/thumbnails/bad.txt');
      expect(badThumb.status).toBe(404);

      const okThumb = await invokeHttp(pubApp, 'GET', '/thumbnails/12345678-1234-1234-1234-1234567890ab.webp');
      expect(okThumb.status).toBe(200);

      const badTok = await invokeHttp(pubApp, 'POST', '/review-links/redeem', { token: 'short' });
      expect(badTok.status).toBe(400);

      const okTok = await invokeHttp(pubApp, 'POST', '/review-links/redeem', { token: 'A'.repeat(30) });
      expect(okTok.status).toBe(200);

      linkRows = [];
      const expiredTok = await invokeHttp(pubApp, 'POST', '/review-links/redeem', { token: 'A'.repeat(30) });
      expect(expiredTok.status).toBe(401);

      const serverApp = require('../../src/server');
      const hOk = await invokeHttp(serverApp, 'GET', '/health');
      expect(hOk.status).toBe(200);
      expect(hOk.body).toEqual({ status: 'ok' });

      const notFound = await invokeHttp(serverApp, 'GET', '/api/v1/does-not-exist-anywhere');
      expect(notFound.status).toBe(404);
    } finally {
      fs.rmSync(tmpThumb, { force: true });
    }
  });
});
