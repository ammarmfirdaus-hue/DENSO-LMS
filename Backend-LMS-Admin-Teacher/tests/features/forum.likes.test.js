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

describe('forum likes/uploads & certificates POST', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetModules();
  });

  // Verifies forum /likes toggles thread/reply likes atomically and /uploads.
  test('forum /likes toggles thread/reply likes atomically and /uploads', async () => {
    jest.resetModules();
    const publishForumEventMock = jest.fn();
    const threadRow = [{ thread_id: 10, course_code: 'C01', session_code: 'S1', status: 'visible' }];
    const uploadRow = [];

    jest.doMock('../../src/middleware/auth', () => ({
      authenticate: (req, _res, next) => {
        req.user = { sub: req.headers['x-sub'] || 'ADM01', role: req.headers['x-role'] || 'admin', student_id: 7 };
        next();
      },
      requirePermission: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/middleware/trusted-origin', () => ({
      createTrustedOriginGuard: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/middleware/rate-limit', () => ({ forumUploadLimiter: (_req, _res, next) => next() }));
    jest.doMock('../../src/middleware/forum-upload', () => ({
      forumImageUpload: { single: () => (_req, _res, next) => next() },
    }));
    jest.doMock('../../src/services/events/forum-events', () => ({
      forumEvents: { on: jest.fn(), off: jest.fn() },
      publishForumEvent: publishForumEventMock,
    }));
    jest.doMock('../../src/services/media/forum-image', () => ({ parseForumImageBuffer: jest.fn() }));
    jest.doMock('../../src/services/media/image-converter', () => ({ convertImageBufferToWebP: jest.fn() }));
    jest.doMock('../../src/services/student-auth', () => ({
      studentHasCourseAccess: jest.fn(async () => true),
      studentHasSessionAccess: jest.fn(async () => true),
      getStudentIdentity: jest.fn(async () => ({ npk: 'STU01', fullname: 'Student' })),
    }));

    class MockTx {
      async begin() {}
      async commit() {}
      async rollback() {}
    }
    class MockReq {
      input() {
        return this;
      }
      async query(q) {
        if (q.includes('SELECT thread_id FROM dbo.forum_replies')) return { recordset: [{ thread_id: 10 }] };
        if (q.includes('SELECT thread_id,course_code,session_code,status FROM dbo.forum_threads'))
          return { recordset: threadRow };
        if (q.includes('SELECT 1 AS allowed')) return { recordset: [{ allowed: 1 }] };
        if (q.includes('IF EXISTS(SELECT 1 FROM dbo.forum_likes'))
          return { recordset: [{ liked: true, likes_count: 3 }] };
        if (q.includes('WHERE attachment_path=@path')) return { recordset: uploadRow };
        return { recordset: [] };
      }
    }

    jest.doMock('../../src/config/database', () => ({
      sql: {
        BigInt: 'BigInt',
        VarChar: () => 'V',
        NVarChar: () => 'NV',
        Bit: 'B',
        Transaction: MockTx,
        Request: MockReq,
      },
      pool: { request: () => new MockReq() },
    }));

    const forumRouter = require('../../src/routes/forum');
    const app = express();
    app.use(express.json());
    app.use('/', forumRouter);

    const badLike = await invokeHttp(app, 'POST', '/likes', { targetType: 'thread', targetId: -1 });
    expect(badLike.status).toBe(400);

    const threadLike = await invokeHttp(app, 'POST', '/likes', { targetType: 'thread', targetId: 10 });
    expect(threadLike.status).toBe(200);
    expect(threadLike.body.likes_count).toBe(3);

    const replyLike = await invokeHttp(app, 'POST', '/likes', { targetType: 'reply', targetId: 22 });
    expect(replyLike.status).toBe(200);
    expect(publishForumEventMock).toHaveBeenCalledTimes(2);

    const badUpload = await invokeHttp(app, 'GET', '/uploads/not-a-uuid.exe');
    expect(badUpload.status).toBe(404);

    const missUpload = await invokeHttp(app, 'GET', '/uploads/12345678-1234-1234-1234-1234567890ab.webp');
    expect(missUpload.status).toBe(404);
  });

  // Verifies certificates POST validates file presence and edge cases.
  test('certificates POST validates file presence and edge cases', async () => {
    jest.resetModules();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dls-cert-post-'));
    const tmpPng = path.join(tmpDir, 'award.png');
    fs.writeFileSync(tmpPng, 'PNGDATA');
    let nextFile = {
      path: tmpPng,
      filename: 'award.png',
      originalname: 'award.png',
      mimetype: 'image/png',
      size: 1200,
    };
    let sigValid = true;
    let eligibleFlag = true;
    const courseOwner = 'ADM01';

    jest.doMock('../../src/middleware/auth', () => ({
      authenticate: (req, _res, next) => {
        req.user = { sub: req.headers['x-sub'] || 'ADM01', role: req.headers['x-role'] || 'admin', name: 'Admin' };
        next();
      },
      allowRoles: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/middleware/trusted-origin', () => ({
      createTrustedOriginGuard: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/middleware/rate-limit', () => ({ uploadLimiter: (_req, _res, next) => next() }));
    jest.doMock('../../src/middleware/material-upload', () => ({
      uploadDirectory: tmpDir,
      materialUpload: {
        single: () => (req, _res, next) => {
          req.file = nextFile ? { ...nextFile } : null;
          next();
        },
      },
      hasExpectedFileSignature: jest.fn(async () => sigValid),
    }));
    jest.doMock('../../src/services/media/image-converter', () => ({
      convertDiskImageToWebP: jest.fn(async () => ({
        filePath: path.join(tmpDir, 'award.webp'),
        filename: 'award.webp',
        mimeType: 'image/webp',
        size: 640,
      })),
    }));
    jest.doMock('../../src/services/events/notification-events', () => ({ publishNotificationEvent: jest.fn() }));
    jest.doMock('../../src/services/certificates-eligibility', () => ({
      checkStudentCompletionEligibility: jest.fn(async () => eligibleFlag),
      buildEligibleStudentsList: jest.fn(async () => []),
    }));
    jest.doMock('../../src/services/student-auth', () => ({
      getStudentManagementPool: () => ({
        execute: jest.fn(async () => [[{ student_id: 7, employee_npk: 'STU01', fullname: 'Andi Student' }]]),
        query: jest.fn(async () => [[]]),
      }),
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: { BigInt: 'BigInt', Int: 'Int', DateTime2: 'DateTime2', VarChar: () => 'V', NVarChar: () => 'NV' },
      pool: {
        request() {
          return {
            input() {
              return this;
            },
            async query(q) {
              if (q.includes('SELECT course_id, course_code, title')) {
                return {
                  recordset: [
                    {
                      course_id: 1,
                      course_code: 'C01',
                      title: 'Safety',
                      created_by: courseOwner,
                      assigned_trainer_npk: courseOwner,
                    },
                  ],
                };
              }
              if (q.includes('INSERT INTO dbo.student_certificates')) {
                return { recordset: [{ certificate_id: 88, title: 'Top Learner' }] };
              }
              return { recordset: [] };
            },
          };
        },
      },
    }));

    const certRouter = require('../../src/routes/certificates');
    const app = express();
    app.use(express.json());
    app.use('/', certRouter);

    try {
      nextFile = null;
      const missingFile = await invokeHttp(app, 'POST', '/', { student_id: 7, title: 'Test' });
      expect(missingFile.status).toBe(400);

      nextFile = {
        path: tmpPng,
        filename: 'bad.exe',
        originalname: 'bad.exe',
        mimetype: 'application/octet-stream',
        size: 100,
      };
      const badExt = await invokeHttp(app, 'POST', '/', { student_id: 7, title: 'Test' });
      expect(badExt.status).toBe(400);

      nextFile = { path: tmpPng, filename: 'award.png', originalname: 'award.png', mimetype: 'image/png', size: 1200 };
      sigValid = false;
      const badSig = await invokeHttp(app, 'POST', '/', { student_id: 7, title: 'Test' });
      expect(badSig.status).toBe(400);
      sigValid = true;

      const teacherForbidden = await invokeHttp(
        app,
        'POST',
        '/',
        { student_id: 7, course_id: 1, title: 'Award 1' },
        { 'x-role': 'teacher', 'x-sub': 'OTHER' }
      );
      expect(teacherForbidden.status).toBe(403);

      eligibleFlag = false;
      const notEligible = await invokeHttp(app, 'POST', '/', { student_id: 7, course_id: 1, title: 'Award 1' });
      expect(notEligible.status).toBe(400);

      eligibleFlag = true;
      const okCert = await invokeHttp(app, 'POST', '/', {
        student_id: 7,
        course_id: 1,
        award_type: 'award',
        title: 'Top Learner',
      });
      expect(okCert.status).toBe(201);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
