const http = require('node:http');
const express = require('express');

const mockExecute = jest.fn();
jest.mock('../../src/config/database', () => ({
  sql: { BigInt: 'BigInt', Bit: 'Bit', VarChar: () => 'VarChar', NVarChar: () => 'NVarChar' },
  pool: {
    request() {
      const req = {
        input() {
          return req;
        },
        query: jest.fn(async () => ({ recordset: [{ course_code: 'CRS-1', title: 'Safety' }] })),
      };
      return req;
    },
  },
}));

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: () => ({ execute: (...args) => mockExecute(...args) }),
}));

jest.mock('../../src/services/student-sync', () => ({ syncStudentNow: jest.fn(async () => {}) }));
jest.mock('../../src/services/events/notification-events', () => ({ publishNotificationEvent: jest.fn() }));
jest.mock('../../src/middleware/auth', () => ({
  authenticate: (req, _res, next) => {
    req.user = { sub: 'ADM01', role: 'admin' };
    next();
  },
  requirePermission: () => (_req, _res, next) => next(),
}));
jest.mock('../../src/middleware/trusted-origin', () => ({
  createTrustedOriginGuard: () => (_req, _res, next) => next(),
}));

const { listActiveStudents } = require('../../src/services/course-enrollments');
const enrollmentsRouter = require('../../src/routes/enrollments');

describe('enrollments multi-term active student search', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockExecute.mockResolvedValue([[{ npk: '400001', fullname: 'Dina' }]]);
  });

  // Verifies deduplicates search terms, caps count, and binds LIKE placeholders.
  test('deduplicates search terms, caps count, and binds LIKE placeholders', async () => {
    const rows = await listActiveStudents(['Dina', '400001', 'dina', ''], 500);
    expect(rows).toHaveLength(1);
    const [sqlText, params] = mockExecute.mock.calls[0];
    expect(sqlText).toContain('LIMIT 500');
    expect(params).toEqual(['%Dina%', '%Dina%', '%400001%', '%400001%', '%dina%', '%dina%']);
  });

  // Verifies serves /enrollments/options with multi-term studentSearch query.
  test('serves /enrollments/options with multi-term studentSearch query', async () => {
    const app = express();
    app.use('/api/v1/enrollments', enrollmentsRouter);
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    try {
      const res = await fetch(
        `http://127.0.0.1:${port}/api/v1/enrollments/options?studentSearch=Dina&studentSearch=Bima`
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.students).toHaveLength(1);
      const [, params] = mockExecute.mock.calls[0];
      expect(params).toEqual(['%Dina%', '%Dina%', '%Bima%', '%Bima%']);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
