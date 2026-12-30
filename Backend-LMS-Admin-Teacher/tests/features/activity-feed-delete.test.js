const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const { afterAll, beforeAll, beforeEach, describe, expect, test } = require('@jest/globals');
const env = require('../../src/config/env');

const mockMssqlCalls = [];
let mockRowsAffected = 1;
const mockPool = {
  request: () => {
    const inputs = {};
    const req = {
      input: (k, _t, v) => {
        inputs[k] = v;
        return req;
      },
      query: async (q) => {
        mockMssqlCalls.push({ sql: String(q).replace(/\s+/g, ' ').trim(), inputs: { ...inputs } });
        return { recordset: [], rowsAffected: [mockRowsAffected] };
      },
    };
    return req;
  },
};

const mockMysqlCalls = [];
let mockMysqlAffected = 1;
const mockStudentPool = {
  query: jest.fn(async (sqlText, params) => {
    mockMysqlCalls.push({ sql: String(sqlText).replace(/\s+/g, ' ').trim(), params });
    return [{ affectedRows: mockMysqlAffected }];
  }),
};

jest.mock('../../src/config/database', () => ({
  sql: { BigInt: 'BigInt', VarChar: () => 'VarChar', Int: 'Int' },
  pool: mockPool,
}));

jest.mock('../../src/services/student-auth', () => ({
  listStudentActivityLogs: jest.fn(async () => []),
  getStudentManagementPool: jest.fn(() => mockStudentPool),
}));

jest.mock('../../src/middleware/trusted-origin', () => ({
  createTrustedOriginGuard: () => (_req, _res, next) => next(),
}));

const dashboardRouter = require('../../src/routes/dashboard');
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
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use(errorHandler);
  await new Promise((resolve) => {
    srv = http.createServer(app);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      baseUrl = `http://127.0.0.1:${addr.port}/api/v1/dashboard`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise((resolve) => srv.close(resolve));
});

beforeEach(() => {
  mockMssqlCalls.length = 0;
  mockMysqlCalls.length = 0;
  mockRowsAffected = 1;
  mockMysqlAffected = 1;
});

async function apiDelete(path, token) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'DELETE',
    headers: { Authorization: token },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

describe('DELETE /api/v1/dashboard/activity routes', () => {
  const adminToken = signToken({ sub: '100001', role: 'admin', permissions: ['activity.view'] });
  const teacherToken = signToken({ sub: '300001', role: 'teacher', permissions: ['activity.view'] });

  test('deletes employee-, student-, and job-event- log entries for admin', async () => {
    const emp = await apiDelete('/activity/employee-15', adminToken);
    expect(emp.status).toBe(200);
    expect(emp.body.source).toBe('employee');
    expect(mockMssqlCalls[0].sql).toContain('DELETE FROM dbo.activity_logs WHERE activity_id = @id');
    expect(mockMssqlCalls[0].inputs.id).toBe(15);

    const job = await apiDelete('/activity/job-event-42', adminToken);
    expect(job.status).toBe(200);
    expect(job.body.source).toBe('job-event');
    expect(mockMssqlCalls[1].sql).toContain('DELETE FROM dbo.lms_admin_job_events');
    expect(mockMssqlCalls[1].inputs.id).toBe(42);

    const stu = await apiDelete('/activity/student-77', adminToken);
    expect(stu.status).toBe(200);
    expect(stu.body.source).toBe('student');
    expect(mockMysqlCalls[0]).toEqual({ sql: 'DELETE FROM activity_logs WHERE activity_id = ?', params: [77] });
  });

  test('clears full activity feed across all sources for admin', async () => {
    const res = await apiDelete('/activity', adminToken);
    expect(res.status).toBe(200);
    expect(res.body.cleared).toBe(true);
    expect(res.body.counts).toEqual({ employee: 1, jobEvents: 1, student: 1 });
  });

  test('returns 400 on malformed id, 404 when row missing, and 403 for teacher', async () => {
    const bad = await apiDelete('/activity/bad-id-abc', adminToken);
    expect(bad.status).toBe(400);

    mockRowsAffected = 0;
    const missingEmp = await apiDelete('/activity/employee-999', adminToken);
    expect(missingEmp.status).toBe(404);

    mockMysqlAffected = 0;
    const missingStu = await apiDelete('/activity/student-999', adminToken);
    expect(missingStu.status).toBe(404);

    const forbiddenSingle = await apiDelete('/activity/employee-15', teacherToken);
    expect(forbiddenSingle.status).toBe(403);

    const forbiddenAll = await apiDelete('/activity', teacherToken);
    expect(forbiddenAll.status).toBe(403);
  });
});
