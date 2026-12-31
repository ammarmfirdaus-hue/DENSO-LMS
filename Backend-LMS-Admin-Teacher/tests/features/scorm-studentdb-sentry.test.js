// Unit tests for SCORM/xAPI routes, student-db TLS config builder, and Sentry envelope reporter.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const express = require('express');

const mockQuery = jest.fn();
const mockPool = {
  request: jest.fn(() => {
    const req = { input: jest.fn(() => req), query: mockQuery };
    return req;
  }),
};
const mockExtractScorm = jest.fn();
const mockResolveAsset = jest.fn();

jest.mock('../../src/config/database', () => ({
  sql: {
    Int: 'Int',
    BigInt: 'BigInt',
    Float: 'Float',
    MAX: 'MAX',
    VarChar: () => 'VarChar',
    NVarChar: () => 'NVarChar',
  },
  pool: mockPool,
}));
jest.mock('../../src/middleware/auth', () => ({
  authenticate: (req, _res, next) => {
    req.user = { sub: '400001', role: 'admin' };
    next();
  },
  requirePermission: () => (_req, _res, next) => next(),
}));
jest.mock('../../src/middleware/rate-limit', () => ({
  uploadLimiter: (_req, _res, next) => next(),
}));
jest.mock('../../src/services/scorm-service', () => ({
  extractScormZipPackage: (...args) => mockExtractScorm(...args),
  resolveScormAssetPath: (...args) => mockResolveAsset(...args),
}));
jest.mock('../../src/routes/material-workflow/helpers', () => ({
  buildAllowedFrameAncestors: () => "frame-ancestors 'self'",
}));

const scormRouter = require('../../src/routes/scorm');
const { buildStudentDbConfig } = require('../../src/config/student-db');
const { parseSentryDsn, buildSentryEventPayload, captureException } = require('../../src/services/sentry');

function requestApp(app, method, url, body = null) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const payload = body ? JSON.stringify(body) : null;
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: addr.port,
          path: url,
          method,
          headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {},
        },
        (res) => {
          let raw = '';
          res.on('data', (chunk) => {
            raw += chunk;
          });
          res.on('end', () => {
            server.close();
            let json = null;
            try {
              json = JSON.parse(raw);
            } catch {
              json = raw;
            }
            resolve({ status: res.statusCode, body: json, headers: res.headers });
          });
        }
      );
      req.on('error', (err) => {
        server.close();
        reject(err);
      });
      if (payload) req.write(payload);
      req.end();
    });
  });
}

describe('scorm routes, student-db config, and sentry reporter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('student-db config handles plain and TLS + CA file modes', () => {
    const base = {
      STUDENT_DB_HOST: 'mysql',
      STUDENT_DB_PORT: 3306,
      STUDENT_DB_NAME: 'dls_student',
      STUDENT_DB_USER: 'root',
      STUDENT_DB_PASSWORD: 'pw',
    };
    const plain = buildStudentDbConfig(base, { connectionLimit: 5 });
    expect(plain.ssl).toBeUndefined();
    expect(plain.connectionLimit).toBe(5);

    const caFile = path.join(os.tmpdir(), `dls-ca-${Date.now()}.pem`);
    fs.writeFileSync(caFile, 'DUMMY-CA', 'utf8');
    try {
      const secure = buildStudentDbConfig({
        ...base,
        STUDENT_DB_SSL: 'true',
        STUDENT_DB_SSL_REJECT_UNAUTHORIZED: 'false',
        STUDENT_DB_SSL_CA: caFile,
      });
      expect(secure.ssl.rejectUnauthorized).toBe(false);
      expect(secure.ssl.ca).toBe('DUMMY-CA');
    } finally {
      fs.unlinkSync(caFile);
    }
  });

  test('sentry helper parses DSN, builds payload, and skips sending in test mode', () => {
    expect(parseSentryDsn('')).toBeNull();
    expect(parseSentryDsn('not-a-url')).toBeNull();
    expect(parseSentryDsn('https://example.com/123')).toBeNull();
    const parsed = parseSentryDsn('https://pub123@sentry.example.com/42');
    expect(parsed.envelopeUrl).toBe('https://sentry.example.com/api/42/envelope/');

    const payload = buildSentryEventPayload(new TypeError('Boom'), {
      action: 'LOGIN',
      resource: 'AUTH',
      path: '/api/v1/auth?secret=1',
      method: 'POST',
    });
    expect(payload.exception.values[0].type).toBe('TypeError');
    expect(payload.tags.action).toBe('LOGIN');
    expect(payload.request).toEqual({ method: 'POST', url: '/api/v1/auth' });
    expect(captureException(new Error('ignored in test'))).toBe(false);
  });

  test('scorm routes handle packages, runtime GET/POST, content asset, and xAPI', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/v1/scorm', scormRouter);
    app.use((err, _req, res, _next) => res.status(500).json({ error: err.message }));

    // GET packages with and without courseId
    mockQuery.mockResolvedValueOnce({ recordset: [{ package_id: 1, title: 'SCORM 1' }] });
    let res = await requestApp(app, 'GET', '/api/v1/scorm/packages?courseId=5');
    expect(res.status).toBe(200);
    expect(res.body.packages).toHaveLength(1);

    // POST packages validation (no file / bad courseId)
    res = await requestApp(app, 'POST', '/api/v1/scorm/packages', { courseId: 0 });
    expect(res.status).toBe(400);
    res = await requestApp(app, 'POST', '/api/v1/scorm/packages', { courseId: 2 });
    expect(res.status).toBe(400);

    // GET runtime: invalid ID, default empty, existing malformed JSON, existing valid JSON
    res = await requestApp(app, 'GET', '/api/v1/scorm/runtime/abc');
    expect(res.status).toBe(400);
    mockQuery.mockResolvedValueOnce({ recordset: [] });
    res = await requestApp(app, 'GET', '/api/v1/scorm/runtime/3');
    expect(res.status).toBe(200);
    expect(res.body.attempt.lesson_status).toBe('not attempted');
    mockQuery.mockResolvedValueOnce({ recordset: [{ lesson_status: 'incomplete', cmi_data: '{bad' }] });
    res = await requestApp(app, 'GET', '/api/v1/scorm/runtime/3');
    expect(res.body.attempt.cmi).toEqual({});
    mockQuery.mockResolvedValueOnce({ recordset: [{ lesson_status: 'passed', cmi_data: '{"a":1}' }] });
    res = await requestApp(app, 'GET', '/api/v1/scorm/runtime/3');
    expect(res.body.attempt.cmi).toEqual({ a: 1 });

    // POST runtime: invalid & valid
    res = await requestApp(app, 'POST', '/api/v1/scorm/runtime/0', {});
    expect(res.status).toBe(400);
    mockQuery.mockResolvedValueOnce({ rowsAffected: [1] });
    res = await requestApp(app, 'POST', '/api/v1/scorm/runtime/3', {
      lessonStatus: 'passed',
      scoreRaw: 90,
      scoreMax: 100,
      totalTime: '00:05:00',
      cmi: { core: 'ok' },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, lessonStatus: 'passed', scoreRaw: 90 });

    // GET content: invalid ID, missing pkg, valid asset file
    res = await requestApp(app, 'GET', '/api/v1/scorm/content/0/index.html');
    expect(res.status).toBe(404);
    mockQuery.mockResolvedValueOnce({ recordset: [] });
    res = await requestApp(app, 'GET', '/api/v1/scorm/content/9/index.html');
    expect(res.status).toBe(404);
    const assetFile = path.join(os.tmpdir(), `scorm-asset-${Date.now()}.html`);
    fs.writeFileSync(assetFile, '<h1>SCORM</h1>', 'utf8');
    try {
      mockQuery.mockResolvedValueOnce({ recordset: [{ storage_dir: os.tmpdir(), launch_url: 'index.html' }] });
      mockResolveAsset.mockReturnValueOnce(assetFile);
      res = await requestApp(app, 'GET', '/api/v1/scorm/content/9/index.html');
      expect(res.status).toBe(200);
      expect(res.headers['content-security-policy']).toContain("frame-ancestors 'self'");
    } finally {
      fs.unlinkSync(assetFile);
    }

    // xAPI POST & GET
    res = await requestApp(app, 'POST', '/api/v1/scorm/xapi/statements', { verbId: 'a' });
    expect(res.status).toBe(400);
    mockQuery.mockResolvedValueOnce({ rowsAffected: [1] });
    res = await requestApp(app, 'POST', '/api/v1/scorm/xapi/statements', {
      verbId: 'http://adlnet.gov/expapi/verbs/completed',
      objectId: 'course:1',
      courseId: 1,
      result: { score: { raw: 95 } },
      context: { platform: 'denso-lms' },
    });
    expect(res.status).toBe(201);
    expect(res.body.statementId).toBeTruthy();
    mockQuery.mockResolvedValueOnce({ recordset: [{ statement_id: 's1' }] });
    res = await requestApp(app, 'GET', '/api/v1/scorm/xapi/statements?courseId=1');
    expect(res.status).toBe(200);
    expect(res.body.statements).toHaveLength(1);
  });
});
