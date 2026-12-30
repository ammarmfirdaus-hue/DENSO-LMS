const http = require('node:http');
const fsSync = require('node:fs');
const fs = require('node:fs/promises');
const express = require('express');

const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

let mockMysqlConn = null;

function mockMakeSqlRequest() {
  const inputs = {};
  const req = {
    input(name, _type, val) {
      inputs[name] = val;
      return req;
    },
    async query(sqlText) {
      if (sqlText.includes('SELECT course_code, thumbnail_path FROM dbo.courses')) {
        return {
          recordset:
            inputs.id === 404 ? [] : [{ course_code: 'CRS-10', thumbnail_path: '/uploads/courses/old-cover.webp' }],
        };
      }
      if (sqlText.includes("role='teacher' AND status='active'")) {
        return { recordset: inputs.npk === 'T01' ? [{ valid: 1 }] : [] };
      }
      if (sqlText.includes('SELECT @@ROWCOUNT AS affected')) {
        return { recordset: [{ affected: inputs.id === 404 ? 0 : 1 }] };
      }
      if (sqlText.includes('SELECT course_id, course_code, title, thumbnail_path FROM dbo.courses')) {
        return {
          recordset:
            inputs.cid === 404
              ? []
              : [
                  {
                    course_id: inputs.cid,
                    course_code: 'CRS-10',
                    title: 'Basic Safety',
                    thumbnail_path: '/uploads/courses/cover.webp',
                  },
                ],
        };
      }
      if (sqlText.includes('SELECT m.file_path FROM dbo.course_materials')) {
        return { recordset: [{ file_path: 'materials/doc1.pdf' }] };
      }
      return { recordset: [] };
    },
  };
  return req;
}

class MockTransaction {
  async begin() {}
  async commit() {}
  async rollback() {}
}

jest.mock('../../src/config/database', () => ({
  sql: {
    BigInt: 'BigInt',
    VarChar: () => 'VarChar',
    NVarChar: () => 'NVarChar',
    Transaction: MockTransaction,
    Request: jest.fn(() => mockMakeSqlRequest()),
  },
  pool: { request: () => mockMakeSqlRequest() },
}));

jest.mock('../../src/middleware/auth', () => ({
  requirePermission: () => (_req, _res, next) => next(),
  requestHasPermission: () => true,
}));

jest.mock('../../src/middleware/rate-limit', () => ({
  uploadLimiter: (_req, _res, next) => next(),
}));

let mockNextUploadedFile = null;
jest.mock('../../src/middleware/forum-upload', () => ({
  courseCoverUpload: {
    single: () => (req, _res, next) => {
      req.file = mockNextUploadedFile;
      next();
    },
  },
}));

jest.mock('../../src/services/media/image-converter', () => ({
  convertImageBufferToWebP: jest.fn(async () => ({ buffer: Buffer.from('WEBP'), extension: '.webp' })),
}));

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => ({ ok: true })),
}));

jest.mock('../../src/utils/public-route-id', () => ({
  encodePublicId: (n) => `pub-${n}`,
}));

jest.mock('../../src/services/quiz-store', () => ({
  getQuizStore: () => ({
    getConnection: async () => mockMysqlConn,
  }),
}));

jest.mock('../../src/services/course-enrollments', () => ({
  enrollCourseAudience: jest.fn(async () => ({ enrolled: 1 })),
}));

jest.mock('../../src/routes/courses/helpers', () => {
  const path = require('node:path');
  const os = require('node:os');
  const uploadRoot = path.join(os.tmpdir(), 'denso-test-course-uploads');
  const matRoot = path.join(os.tmpdir(), 'denso-test-materials');
  return {
    courseUploadDir: uploadRoot,
    THUMBNAIL_PATH_PREFIX: '/uploads/courses/',
    courseInput: require('zod').z.object({ title: require('zod').z.string() }),
    materialFileOnDisk: (p) => path.join(matRoot, p),
    parseCourseRouteId: (raw) => {
      const n = Number(raw);
      return Number.isInteger(n) && n > 0 ? { success: true, data: n } : { success: false };
    },
    resolveStoredThumbnailPath: (p) => (p ? path.join(uploadRoot, p.split('/').pop()) : null),
    saveCourseTargetStudents: jest.fn(async () => {}),
    courseAccess: jest.fn(async (id) => id !== 999),
    getCourseEditLock: jest.fn(async (id) => (id === 888 ? { reason: 'published' } : null)),
    sendCoursePublishedLock: (res) => res.status(409).json({ error: { code: 'COURSE_PUBLISHED' } }),
  };
});

jest.mock('../../src/routes/courses/overview', () => ({
  upsertCourseQuizInline: jest.fn(async () => {}),
}));

const { registerMutationRoutes } = require('../../src/routes/courses/mutations');

async function startServer(role = 'admin') {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { sub: 'ADM01', role };
    next();
  });
  const router = express.Router();
  registerMutationRoutes(router);
  app.use('/api/v1/courses', router);
  app.use((err, _req, res, _next) => res.status(500).json({ error: { message: err.message } }));

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}/api/v1/courses` };
}

describe('routes/courses/mutations cover, trainer, and delete', () => {
  beforeEach(() => {
    mockNextUploadedFile = null;
    jest.spyOn(fs, 'mkdir').mockResolvedValue(undefined);
    jest.spyOn(fs, 'writeFile').mockResolvedValue(undefined);
    jest.spyOn(fs, 'unlink').mockResolvedValue(undefined);
    jest.spyOn(fsSync, 'existsSync').mockReturnValue(true);

    mockMysqlConn = {
      beginTransaction: jest.fn(async () => {}),
      query: jest.fn(async (q) => {
        if (q.includes('SELECT course_id FROM courses')) return [[{ course_id: 55 }]];
        if (q.includes('SELECT quiz_id FROM course_quizzes')) return [[{ quiz_id: 77 }]];
        return [[]];
      }),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {}),
      release: jest.fn(),
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // validates, uploads, and removes course cover thumbnail.
  test('validates, uploads, and removes course cover thumbnail', async () => {
    const { server, baseUrl } = await startServer('admin');
    try {
      const missingRes = await fetch(`${baseUrl}/10/thumbnail`, { method: 'POST' });
      expect(missingRes.status).toBe(400);

      const lockRes = await fetch(`${baseUrl}/888/thumbnail`, { method: 'POST' });
      expect(lockRes.status).toBe(409);

      mockNextUploadedFile = { mimetype: 'image/png', buffer: Buffer.from('not-an-image') };
      const badImgRes = await fetch(`${baseUrl}/10/thumbnail`, { method: 'POST' });
      expect(badImgRes.status).toBe(415);

      mockNextUploadedFile = { mimetype: 'image/png', buffer: VALID_PNG };
      const okUploadRes = await fetch(`${baseUrl}/10/thumbnail`, { method: 'POST' });
      expect(okUploadRes.status).toBe(200);
      const uploadBody = await okUploadRes.json();
      expect(uploadBody.thumbnail_path).toMatch(/^\/uploads\/courses\/.*\.webp$/);

      const delThumbRes = await fetch(`${baseUrl}/10/thumbnail`, { method: 'DELETE' });
      expect(delThumbRes.status).toBe(200);
      expect((await delThumbRes.json()).thumbnail_path).toBeNull();
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  // Updates course trainer and handles permanent admin deletion.
  test('updates course trainer and handles permanent admin deletion', async () => {
    const { server, baseUrl } = await startServer('admin');
    try {
      const badTrainerRes = await fetch(`${baseUrl}/10/trainer`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trainerNpk: 'UNKNOWN' }),
      });
      expect(badTrainerRes.status).toBe(400);

      const okTrainerRes = await fetch(`${baseUrl}/10/trainer`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trainerNpk: 'T01' }),
      });
      expect(okTrainerRes.status).toBe(200);

      const notFoundDelRes = await fetch(`${baseUrl}/404`, { method: 'DELETE' });
      expect(notFoundDelRes.status).toBe(404);

      const okDelRes = await fetch(`${baseUrl}/10`, { method: 'DELETE' });
      expect(okDelRes.status).toBe(200);
      const body = await okDelRes.json();
      expect(body.deleted).toBe(true);
      expect(body.course_code).toBe('CRS-10');
      expect(mockMysqlConn.commit).toHaveBeenCalled();
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  // Blocks non-admin course deletion.
  test('blocks non-admin course deletion', async () => {
    const { server, baseUrl } = await startServer('teacher');
    try {
      const res = await fetch(`${baseUrl}/10`, { method: 'DELETE' });
      expect(res.status).toBe(403);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
