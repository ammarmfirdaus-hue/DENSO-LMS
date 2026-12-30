const express = require('express');
const http = require('node:http');
const { EventEmitter } = require('node:events');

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

describe('courses/sessions-materials mutations & support-chat messages/SSE', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetModules();
  });

  // Verifies sessions-materials covers POST material success and edge cases.
  test('sessions-materials covers POST material success and edge cases', async () => {
    jest.resetModules();
    let courseReviewStatus = 'draft';
    const foundRows = [
      { material_id: 7, file_path: '', original_file_name: null, course_id: 1, review_status: courseReviewStatus },
    ];

    jest.doMock('../../src/middleware/auth', () => ({
      requirePermission: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/middleware/rate-limit', () => ({
      uploadLimiter: (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/middleware/material-upload', () => ({
      materialUpload: { single: () => (_req, _res, next) => next() },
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
      materialTypes: ['text', 'link', 'video', 'pdf'],
      typeExtensions: { pdf: ['.pdf'], video: ['.mp4'] },
      isYouTubeUrl: (u) => /youtu\.be|youtube\.com/.test(String(u)),
      cleanUploadedFile: jest.fn(),
      materialFileOnDisk: () => null,
      parseCourseRouteId: (raw) => ({ success: Number(raw) > 0, data: Number(raw) }),
      courseAccess: jest.fn(async () => true),
      getCourseEditLock: jest.fn(async () => null),
      resetCourseReviewForTeacherEdit: jest.fn(async () => true),
      sendCoursePublishedLock: (res) => res.status(409).json({ error: { code: 'LOCKED' } }),
      parseAndProcessMaterialUpload: jest.fn(async (req) => ({
        data: {
          title: req.body.title || 'Materi Valid',
          type: req.body.type || 'text',
          content: req.body.content || 'Konten materi yang cukup panjang.',
          minReadMinutes: 2,
          sortOrder: 1,
        },
        extension: '',
      })),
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
        if (q.includes('MAX(sort_order)')) return { recordset: [{ next_order: 3 }] };
        if (q.includes('INSERT INTO dbo.course_materials'))
          return { recordset: [{ material_id: 99, title: 'Materi Valid' }] };
        if (q.includes('FROM dbo.course_sessions s JOIN dbo.courses c'))
          return { recordset: [{ course_id: 1, review_status: courseReviewStatus }] };
        if (q.includes('FROM dbo.course_materials m JOIN dbo.course_sessions s'))
          return { recordset: foundRows.map((r) => ({ ...r, review_status: courseReviewStatus })) };
        return { recordset: [] };
      }
    }

    jest.doMock('../../src/config/database', () => ({
      sql: {
        BigInt: 'BigInt',
        Int: 'Int',
        MAX: 'MAX',
        VarChar: () => 'V',
        NVarChar: () => 'NV',
        Transaction: MockTx,
        Request: MockReq,
      },
      pool: { request: () => new MockReq() },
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

    const createdText = await invokeHttp(app, 'POST', '/sessions/5/materials', {
      title: 'SOP 1',
      type: 'text',
      content: 'Konten minimal lima huruf',
    });
    expect(createdText.status).toBe(201);

    const reordered = await invokeHttp(app, 'PUT', '/sessions/5/materials/reorder', { materialIds: [9, 8] });
    expect(reordered.status).toBe(200);
    expect(reordered.body.reordered).toBe(true);

    const updatedMat = await invokeHttp(app, 'PUT', '/materials/7', {
      title: 'SOP Edit',
      type: 'link',
      content: 'https://denso.co.id/doc',
    });
    expect(updatedMat.status).toBe(200);

    courseReviewStatus = 'published';
    const lockedReorder = await invokeHttp(app, 'PUT', '/sessions/5/materials/reorder', { materialIds: [9] });
    expect(lockedReorder.status).toBe(409);

    const lockedUpdate = await invokeHttp(app, 'PUT', '/materials/7', {
      title: 'Edit',
      type: 'text',
      content: 'Konten valid',
    });
    expect(lockedUpdate.status).toBe(409);
  });

  // Verifies support-chat handles conversations list and edge cases.
  test('support-chat handles conversations list and edge cases', async () => {
    jest.resetModules();
    const chatEvents = new EventEmitter();

    jest.doMock('../../src/middleware/auth', () => ({
      authenticate: (req, _res, next) => {
        req.user = {
          sub: req.headers['x-sub'] || 'ADM01',
          role: req.headers['x-role'] || 'admin',
          student_id: Number(req.headers['x-sid'] || 0),
          name: 'User Chat',
        };
        next();
      },
    }));
    jest.doMock('../../src/middleware/trusted-origin', () => ({
      createTrustedOriginGuard: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/services/student-auth', () => ({
      getStudentIdentity: jest.fn(async (sid) => ({ npk: `STU${sid}`, fullname: 'Student Chat' })),
    }));
    jest.doMock('../../src/services/events/support-chat-events', () => ({
      supportChatEvents: chatEvents,
      publishSupportChatEvent: jest.fn((ev) => chatEvents.emit('change', ev)),
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: { Int: 'Int', BigInt: 'BigInt', VarChar: () => 'V', NVarChar: () => 'NV' },
      pool: {
        request() {
          return {
            input() {
              return this;
            },
            async query(q) {
              if (q.includes('FROM dbo.support_admin_presence'))
                return {
                  recordset: [{ admin_npk: 'ADM01', admin_name: 'Admin', last_seen_at: new Date().toISOString() }],
                };
              if (q.includes('WITH latest AS'))
                return { recordset: [{ student_id: 5, student_npk: 'STU5', unread_count: 1 }] };
              if (q.includes('FROM dbo.support_chat_messages') && q.includes('SELECT TOP')) {
                return { recordset: [{ message_id: 1, student_id: 5, message_text: 'Halo Admin' }] };
              }
              if (q.includes('INSERT INTO dbo.support_chat_messages')) {
                return {
                  recordset: [{ message_id: 2, student_id: 5, sender_role: 'admin', message_text: 'Siap dibantu' }],
                };
              }
              return { recordset: [], rowsAffected: [1] };
            },
          };
        },
      },
    }));

    const chatRouter = require('../../src/routes/support-chat');
    const app = express();
    app.use(express.json());
    app.use('/', chatRouter);

    const convs = await invokeHttp(app, 'GET', '/conversations');
    expect(convs.status).toBe(200);
    expect(convs.body.data).toHaveLength(1);

    const stuMsgs = await invokeHttp(app, 'GET', '/messages?mark_read=1', undefined, {
      'x-role': 'student',
      'x-sid': '5',
    });
    expect(stuMsgs.status).toBe(200);

    const stuPost = await invokeHttp(
      app,
      'POST',
      '/messages',
      { message_text: 'Tolong bantu' },
      { 'x-role': 'student', 'x-sid': '5', 'x-sub': 'STU5' }
    );
    expect(stuPost.status).toBe(201);

    const admPost = await invokeHttp(app, 'POST', '/messages', { student_id: 5, message_text: 'Baik kak' });
    expect(admPost.status).toBe(201);

    // Connect to /stream SSE and emit events before closing
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const port = server.address().port;
      const ac = new AbortController();
      const res = await fetch(`http://127.0.0.1:${port}/stream`, {
        headers: { 'x-role': 'student', 'x-sid': '5', 'x-sub': 'STU5' },
        signal: ac.signal,
      });
      expect(res.status).toBe(200);
      chatEvents.emit('change', { type: 'presence', presence: { online: true } });
      chatEvents.emit('change', { type: 'message', student_id: 5, message: { id: 3 } });
      chatEvents.emit('change', { type: 'cleared', student_id: 5 });
      const reader = res.body.getReader();
      const firstChunk = await reader.read();
      expect(new TextDecoder().decode(firstChunk.value)).toContain('event: ready');
      ac.abort();
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
