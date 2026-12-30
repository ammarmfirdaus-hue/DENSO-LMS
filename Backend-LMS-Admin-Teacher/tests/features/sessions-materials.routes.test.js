const http = require('node:http');
const fsSync = require('node:fs');
const fs = require('node:fs/promises');
const express = require('express');

let mockSessLock = null;
let mockCourseExists = true;
let mockUploadedFile = null;
let mockParsedUpload = null;
let mockUploadThrows = false;
let mockTxFail = false;

function mockMakeSqlRequest() {
  const inputs = {};
  const req = {
    input(name, _type, val) {
      inputs[name] = val;
      return req;
    },
    async query(sqlText) {
      if (sqlText.includes('FROM dbo.course_sessions s JOIN dbo.courses c')) {
        if (!mockCourseExists) return { recordset: [] };
        return { recordset: [{ course_id: 10, review_status: mockSessLock ? 'published' : 'draft' }] };
      }
      if (sqlText.includes('FROM dbo.course_materials m JOIN dbo.course_sessions s')) {
        if (!mockCourseExists) return { recordset: [] };
        return {
          recordset: [
            {
              material_id: inputs.mid || 5,
              file_path: 'old-doc.pdf',
              original_file_name: 'Old Doc.pdf',
              course_id: 10,
              review_status: mockSessLock ? 'published' : 'draft',
            },
          ],
        };
      }
      if (sqlText.includes('MAX(sort_order)')) return { recordset: [{ next_order: 3 }] };
      if (sqlText.includes('OUTPUT INSERTED.material_id')) {
        return {
          recordset: [
            {
              material_id: 42,
              session_id: 2,
              title: inputs.title,
              material_type: inputs.type,
              min_read_minutes: 5,
              sort_order: 3,
            },
          ],
        };
      }
      return { recordset: [] };
    },
  };
  return req;
}

class MockTransaction {
  constructor() {
    this._aborted = false;
  }
  async begin() {}
  async commit() {}
  async rollback() {
    this._aborted = true;
  }
}

class MockTxRequest {
  input() {
    return this;
  }
  async query() {
    if (mockTxFail) throw new Error('TX failure');
    return { recordset: [] };
  }
}

jest.mock('../../src/config/database', () => ({
  sql: {
    BigInt: 'BigInt',
    VarChar: () => 'VarChar',
    NVarChar: () => 'NVarChar',
    Int: 'Int',
    MAX: 'MAX',
    Transaction: MockTransaction,
    Request: jest.fn(() => new MockTxRequest()),
  },
  pool: { request: () => mockMakeSqlRequest() },
}));

jest.mock('../../src/middleware/auth', () => ({
  requirePermission: () => (_req, _res, next) => next(),
}));

jest.mock('../../src/middleware/rate-limit', () => ({
  uploadLimiter: (_req, _res, next) => next(),
}));

jest.mock('../../src/middleware/material-upload', () => ({
  materialUpload: {
    single: () => (req, _res, next) => {
      req.file = mockUploadedFile;
      next();
    },
  },
  hasExpectedFileSignature: () => true,
}));

jest.mock('../../src/services/media/image-converter', () => ({
  convertDiskImageToWebP: jest.fn(async () => ({ buffer: Buffer.from('WEBP'), extension: '.webp' })),
}));

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => {}),
  deleteStudentMaterial: jest.fn(async () => {}),
}));

jest.mock('../../src/routes/courses/helpers', () => ({
  materialFileOnDisk: (p) => (p ? `/tmp/denso-mat-test/${p}` : null),
  parseCourseRouteId: (raw) => {
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? { success: true, data: n } : { success: false };
  },
  courseAccess: jest.fn(async () => true),
  sendCoursePublishedLock: (res, status) => res.status(409).json({ error: { code: 'LOCKED', status } }),
  resetCourseReviewForTeacherEdit: jest.fn(async () => false),
  typeExtensions: { document: ['.pdf'], video: ['.mp4'] },
  isYouTubeUrl: (u) => /^https:\/\/(www\.)?youtube\.com/.test(u || ''),
  cleanUploadedFile: jest.fn(),
  parseAndProcessMaterialUpload: jest.fn(async () => {
    if (mockUploadThrows) throw new Error('Upload parser failed');
    return mockParsedUpload;
  }),
}));

const { registerSessionMaterialRoutes } = require('../../src/routes/courses/sessions-materials');

async function startServer() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { sub: 'ADM01', role: 'admin' };
    next();
  });
  const router = express.Router();
  registerSessionMaterialRoutes(router);
  app.use('/api/v1/courses', router);
  app.use((err, _req, res, _next) => res.status(500).json({ error: { message: err.message } }));

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}/api/v1/courses` };
}

describe('courses/sessions-materials routes', () => {
  beforeEach(() => {
    mockSessLock = null;
    mockCourseExists = true;
    mockUploadedFile = null;
    mockUploadThrows = false;
    mockTxFail = false;
    jest.spyOn(fs, 'unlink').mockResolvedValue(undefined);
    jest.spyOn(fsSync, 'existsSync').mockReturnValue(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // validates material payloads on POST /sessions/:sessionId/materials.
  test('validates material payloads on POST /sessions/:sessionId/materials', async () => {
    const { server, baseUrl } = await startServer();
    try {
      const badId = await fetch(`${baseUrl}/sessions/abc/materials`, { method: 'POST' });
      expect(badId.status).toBe(400);

      mockParsedUpload = { error: { code: 'BAD' }, status: 415 };
      expect((await fetch(`${baseUrl}/sessions/2/materials`, { method: 'POST' })).status).toBe(415);

      mockParsedUpload = { data: { title: 'Mat', type: 'text', content: 'hi', minReadMinutes: 2 } };
      expect((await fetch(`${baseUrl}/sessions/2/materials`, { method: 'POST' })).status).toBe(400);

      mockParsedUpload = {
        data: { title: 'Mat', type: 'link', content: 'http://localhost/insecure', minReadMinutes: 2 },
      };
      expect((await fetch(`${baseUrl}/sessions/2/materials`, { method: 'POST' })).status).toBe(400);

      mockParsedUpload = { data: { title: 'Mat', type: 'video', content: 'not-youtube', minReadMinutes: 2 } };
      expect((await fetch(`${baseUrl}/sessions/2/materials`, { method: 'POST' })).status).toBe(400);

      mockParsedUpload = { data: { title: 'Mat', type: 'document', content: '', minReadMinutes: 2 } };
      expect((await fetch(`${baseUrl}/sessions/2/materials`, { method: 'POST' })).status).toBe(400);

      mockSessLock = true;
      mockParsedUpload = { data: { title: 'Valid Text', type: 'text', content: 'Materi lengkap', minReadMinutes: 5 } };
      expect((await fetch(`${baseUrl}/sessions/2/materials`, { method: 'POST' })).status).toBe(409);

      mockSessLock = null;
      const createdRes = await fetch(`${baseUrl}/sessions/2/materials`, { method: 'POST' });
      expect(createdRes.status).toBe(201);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  // Reorders, updates, and deletes materials cleanly.
  test('reorders, updates, and deletes materials cleanly', async () => {
    const { server, baseUrl } = await startServer();
    try {
      expect(
        (
          await fetch(`${baseUrl}/sessions/0/materials/reorder`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          })
        ).status
      ).toBe(400);

      mockTxFail = true;
      expect(
        (
          await fetch(`${baseUrl}/sessions/2/materials/reorder`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ materialIds: [1, 2] }),
          })
        ).status
      ).toBe(500);
      mockTxFail = false;

      mockParsedUpload = {
        data: { title: 'Updated Doc', type: 'document', content: '', minReadMinutes: 4 },
        extension: '.pdf',
      };
      mockUploadedFile = { filename: 'new-doc.pdf', originalname: 'New Doc.pdf' };
      const putRes = await fetch(`${baseUrl}/materials/5`, { method: 'PUT' });
      expect(putRes.status).toBe(200);
      expect(fs.unlink).toHaveBeenCalled();

      mockSessLock = true;
      expect((await fetch(`${baseUrl}/materials/5`, { method: 'PUT' })).status).toBe(409);
      expect((await fetch(`${baseUrl}/materials/5`, { method: 'DELETE' })).status).toBe(409);
      mockSessLock = null;

      expect((await fetch(`${baseUrl}/materials/bad`, { method: 'DELETE' })).status).toBe(400);
      const delRes = await fetch(`${baseUrl}/materials/5`, { method: 'DELETE' });
      const delBody = await delRes.json();
      expect({ status: delRes.status, delBody }).toEqual({
        status: 200,
        delBody: expect.objectContaining({ deleted: true }),
      });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
