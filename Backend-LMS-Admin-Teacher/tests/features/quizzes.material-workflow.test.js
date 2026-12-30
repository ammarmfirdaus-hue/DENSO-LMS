const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const express = require('express');
const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');

const mockReq = {
  input: jest.fn(function () {
    return this;
  }),
  query: jest.fn(async () => ({ recordset: [] })),
};
const mockTx = {
  begin: jest.fn(async () => {}),
  commit: jest.fn(async () => {}),
  rollback: jest.fn(async () => {}),
};
const mockPool = { request: jest.fn(() => mockReq) };

jest.mock('../../src/config/database', () => ({
  sql: {
    Transaction: jest.fn(() => mockTx),
    Request: jest.fn(() => mockReq),
    MAX: 'MAX',
    Bit: 'Bit',
    Date: 'Date',
    BigInt: 'BigInt',
    Int: 'Int',
    VarChar: jest.fn(() => 'VarChar'),
    NVarChar: jest.fn(() => 'NVarChar'),
    Decimal: jest.fn(() => 'Decimal'),
  },
  pool: mockPool,
}));

const mockMysqlConn = {
  beginTransaction: jest.fn(async () => {}),
  query: jest.fn(async () => [[]]),
  execute: jest.fn(async () => [[]]),
  commit: jest.fn(async () => {}),
  rollback: jest.fn(async () => {}),
  release: jest.fn(),
};
const mockMysqlPool = {
  query: jest.fn(async () => [[]]),
  execute: jest.fn(async () => [[]]),
  getConnection: jest.fn(async () => mockMysqlConn),
};

jest.mock('../../src/services/quiz-store', () => ({
  getQuizStore: jest.fn(() => mockMysqlPool),
  closeQuizStore: jest.fn(async () => {}),
}));

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => mockMysqlPool),
  isStudentSessionActive: jest.fn(async () => true),
  getStudentIdentity: jest.fn(async () => ({ npk: '400001', name: 'Dina' })),
  closeStudentAuthPool: jest.fn(async () => {}),
}));

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  deleteStudentMaterial: jest.fn(async () => {}),
}));

jest.mock('../../src/services/media/forum-image', () => ({
  parseImageBuffer: jest.fn(() => ({ mime: 'image/png' })),
}));

jest.mock('../../src/services/media/image-converter', () => ({
  convertImageBufferToWebP: jest.fn(async (buf) => ({ extension: '.webp', buffer: buf })),
}));

jest.mock('../../src/services/events/notification-events', () => ({
  publishNotificationEvent: jest.fn(),
}));

const quizzesRouter = require('../../src/routes/quizzes');
const materialWorkflowRouter = require('../../src/routes/material-workflow');
const supportChatRouter = require('../../src/routes/support-chat');
const { errorHandler } = require('../../src/middleware/errors');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

let srv;
let baseUrl;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/quizzes', quizzesRouter);
  app.use('/api/v1/material-workflow', materialWorkflowRouter);
  app.use('/api/v1/support-chat', supportChatRouter);
  app.use(errorHandler);
  srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${srv.address().port}`;
});
afterAll(async () => {
  if (srv) await new Promise((r) => srv.close(r));
});
beforeEach(() => {
  jest.clearAllMocks();
});

// Verifies quizzes routes cover image upload/serve and edge cases.
test('quizzes routes cover image upload/serve and edge cases', async () => {
  const adminToken = signToken({
    sub: '100001',
    role: 'admin',
    name: 'Admin',
    permissions: ['quizzes.manage', 'courses.create', 'quizzes.view'],
  });

  // Invalid quiz image filename -> 404
  expect((await fetch(`${baseUrl}/api/v1/quizzes/images/bad-name.png`)).status).toBe(404);

  // Valid quiz image upload -> 201 and cleanup
  const fd = new FormData();
  fd.append('image', new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }), 'q.png');
  const rImg = await fetch(`${baseUrl}/api/v1/quizzes/images`, {
    method: 'POST',
    headers: { Authorization: adminToken, Origin: 'http://127.0.0.1:5173' },
    body: fd,
  });
  expect(rImg.status).toBe(201);
  const { imagePath } = await rImg.json();
  if (imagePath) {
    const fname = path.basename(imagePath);
    try {
      fs.unlinkSync(path.resolve(__dirname, '../../uploads/quizzes', fname));
    } catch {
      /* ignore */
    }
  }

  // Course locked in published or pending_review -> 409
  mockReq.query.mockResolvedValueOnce({
    recordset: [{ course_id: 1, course_code: 'DX-01', title: 'LOTO', review_status: 'published' }],
  });
  const rLock = await fetch(`${baseUrl}/api/v1/quizzes/DX-01`, {
    method: 'PUT',
    headers: { Authorization: adminToken, Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Post Test',
      passingScore: 75,
      status: 'published',
      questions: [{ questionType: 'essay', text: 'Jelaskan K3!', points: 100 }],
    }),
  });
  expect(rLock.status).toBe(409);

  // Points != 100 -> 400 validation
  const rBadPts = await fetch(`${baseUrl}/api/v1/quizzes/DX-01`, {
    method: 'PUT',
    headers: { Authorization: adminToken, Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Post Test',
      questions: [{ questionType: 'pg', text: 'Soal 1?', options: ['Ya', 'Tidak'], correctOption: 0, points: 50 }],
    }),
  });
  expect(rBadPts.status).toBe(400);
});

// Verifies material-workflow published routes cover publish transaction.
test('material-workflow published routes cover publish transaction', async () => {
  const adminToken = signToken({
    sub: '100001',
    role: 'admin',
    name: 'Admin',
    permissions: ['materials.publish', 'materials.view', 'materials.delete'],
  });

  // Not approved -> 409
  mockReq.query.mockResolvedValueOnce({ recordset: [] });
  expect(
    (
      await fetch(`${baseUrl}/api/v1/material-workflow/submissions/10/publish`, {
        method: 'POST',
        headers: { Authorization: adminToken },
      })
    ).status
  ).toBe(409);

  // Approved -> commits transaction -> 200
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes("WHERE submission_id=@id AND status='approved'")) {
      return {
        recordset: [
          {
            session_id: 2,
            title: 'Materi OK',
            material_type: 'text',
            min_read_minutes: 2,
            content: 'Isi materi valid',
            file_path: null,
            sort_order: 1,
          },
        ],
      };
    }
    if (q.includes('OUTPUT INSERTED.material_id')) return { recordset: [{ material_id: 501 }] };
    if (q.includes('FROM dbo.course_materials m')) {
      return {
        recordset: [
          {
            material_id: 501,
            session_id: 2,
            title: 'Materi OK',
            material_type: 'text',
            submitted_by: '100001',
            assigned_trainer_npk: '200001',
            course_created_by: '100001',
            file_path: null,
          },
        ],
      };
    }
    return { recordset: [{ affected: 1 }] };
  });

  const rPub = await fetch(`${baseUrl}/api/v1/material-workflow/submissions/10/publish`, {
    method: 'POST',
    headers: { Authorization: adminToken },
  });
  expect(rPub.status).toBe(200);
  expect((await rPub.json()).materialId).toBe(501);

  expect(
    (await fetch(`${baseUrl}/api/v1/material-workflow/published`, { headers: { Authorization: adminToken } })).status
  ).toBe(200);
  expect(
    (
      await fetch(`${baseUrl}/api/v1/material-workflow/published/501`, {
        method: 'DELETE',
        headers: { Authorization: adminToken },
      })
    ).status
  ).toBe(200);
});

// Verifies support-chat messages GET/POST, mark_read, and edge cases.
test('support-chat messages GET/POST, mark_read, and edge cases', async () => {
  const adminToken = signToken({ sub: '100001', role: 'admin', name: 'Admin' });
  const studentToken = signToken({ sub: '400001', role: 'student', name: 'Dina', student_id: 1 });

  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('INSERT INTO dbo.support_chat_messages')) {
      return { recordset: [{ message_id: 77, student_id: 1, sender_role: 'student', message_text: 'Halo Admin' }] };
    }
    return { recordset: [{ message_id: 12, student_id: 1, sender_role: 'admin', message_text: 'Ada kendala?' }] };
  });

  expect(
    (await fetch(`${baseUrl}/api/v1/support-chat/messages?student_id=99`, { headers: { Authorization: studentToken } }))
      .status
  ).toBe(403);
  expect(
    (await fetch(`${baseUrl}/api/v1/support-chat/messages?mark_read=1`, { headers: { Authorization: studentToken } }))
      .status
  ).toBe(200);
  expect(
    (await fetch(`${baseUrl}/api/v1/support-chat/messages?student_id=0`, { headers: { Authorization: adminToken } }))
      .status
  ).toBe(400);
  expect(
    (
      await fetch(`${baseUrl}/api/v1/support-chat/messages?student_id=1&mark_read=1`, {
        headers: { Authorization: adminToken },
      })
    ).status
  ).toBe(200);

  expect(
    (
      await fetch(`${baseUrl}/api/v1/support-chat/messages`, {
        method: 'POST',
        headers: { Authorization: studentToken, Origin: 'http://127.0.0.1:8082', 'Content-Type': 'application/json' },
        body: JSON.stringify({ message_text: '   ' }),
      })
    ).status
  ).toBe(400);

  expect(
    (
      await fetch(`${baseUrl}/api/v1/support-chat/messages`, {
        method: 'POST',
        headers: { Authorization: adminToken, Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: 1, message_text: 'Baik saya bantu' }),
      })
    ).status
  ).toBe(201);
});
