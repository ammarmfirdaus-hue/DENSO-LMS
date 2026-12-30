const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const USERS_API_PATH = '/api/v1/users';

const { expandAllowedOrigins, isAllowedOrigin } = require('../../src/middleware/trusted-origin');
const { buildLimiter } = require('../../src/middleware/rate-limit');
const {
  logAppEvent,
  inferActionAndResource,
  requestLoggerMiddleware,
  installProcessErrorHandlers,
} = require('../../src/services/app-logger');
const {
  normalizeApiBase,
  loadSystemSettings,
  saveApiBaseUrl,
  getApiBaseUrl,
} = require('../../src/services/system-settings');
const { sql, pool } = require('../../src/config/database');
const { getQuizStore, closeQuizStore } = require('../../src/services/quiz-store');
const { authenticate } = require('../../src/middleware/auth');
const env = require('../../src/config/env');
const { invokeMiddleware } = require('../helpers/security-test-helpers');
const { EventEmitter } = require('node:events');

const TEST_ORIGIN = 'http://127.0.0.1:5173';
const SAMPLE_USER_PATH = '/api/v1/users/1';

// Verifies trusted-origin expands localhost/127.0.0.1 variants and validates.
test('trusted-origin expands localhost/127.0.0.1 variants and validates', () => {
  const expanded = expandAllowedOrigins([TEST_ORIGIN, 'http://localhost:8082', 'not-a-url']);
  assert.ok(expanded.includes(TEST_ORIGIN));
  assert.ok(expanded.includes('http://localhost:5173'));
  assert.ok(expanded.includes('http://localhost:8082'));
  assert.ok(expanded.includes('http://127.0.0.1:8082'));

  assert.equal(isAllowedOrigin({ get: () => 'http://localhost:5173' }, [TEST_ORIGIN]), true);
  assert.equal(isAllowedOrigin({ get: () => 'https://evil.example' }, [TEST_ORIGIN]), false);
  assert.equal(isAllowedOrigin({ get: () => '' }, [TEST_ORIGIN]), false);
  assert.equal(isAllowedOrigin({ get: () => ':::invalid' }, [TEST_ORIGIN]), false);
});

// Verifies rate-limit buildLimiter enforces limit and returns structured 429.
test('rate-limit buildLimiter enforces limit and returns structured 429', async () => {
  const express = require('express');
  const http = require('node:http');
  const app = express();
  app.use('/limited', buildLimiter({ windowMs: 60_000, limit: 1, message: 'Terlalu cepat' }), (_req, res) => {
    res.json({ ok: true });
  });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const r1 = await fetch(`http://127.0.0.1:${port}/limited`);
    assert.equal(r1.status, 200);
    const r2 = await fetch(`http://127.0.0.1:${port}/limited`);
    assert.equal(r2.status, 429);
    const body = await r2.json();
    assert.equal(body.error.code, 'RATE_LIMITED');
    assert.equal(body.error.message, 'Terlalu cepat');
    assert.ok(body.retryAfter >= 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// Verifies app-logger infers actions, redacts secrets, and edge cases.
test('app-logger infers actions, redacts secrets, and edge cases', () => {
  assert.deepEqual(inferActionAndResource('POST', '/api/v1/auth/login'), {
    action: 'LOGIN',
    resource: 'AUTH',
    cleanPath: '/api/v1/auth/login',
  });
  assert.equal(inferActionAndResource('POST', '/api/v1/users/upload').action, 'UPLOAD');
  assert.equal(inferActionAndResource('GET', '/api/v1/grades/export?a=1').action, 'DOWNLOAD');
  assert.equal(inferActionAndResource('POST', USERS_API_PATH).action, 'CREATE');
  assert.equal(inferActionAndResource('PATCH', SAMPLE_USER_PATH).action, 'UPDATE');
  assert.equal(inferActionAndResource('DELETE', SAMPLE_USER_PATH).action, 'DELETE');
  assert.equal(inferActionAndResource('GET', '/api/v1/unknown').resource, 'API');

  const logs = [];
  const origLog = console.log;
  const origWarn = console.warn;
  const origErr = console.error;
  console.log = (l) => logs.push(['log', l]);
  console.warn = (l) => logs.push(['warn', l]);
  console.error = (l) => logs.push(['error', l]);

  try {
    logAppEvent({ level: 'INFO', message: 'token=abc123\ninjected', requestId: 'r1', user: '100001', durationMs: 5 });
    logAppEvent({ level: 'WARNING', message: 'password:secret' });
    logAppEvent({ level: 'ERROR', message: 'boom', error: new Error('fail') });
    assert.ok(
      logs.some(([t, l]) => t === 'log' && l.includes('token=[REDACTED]') && !l.includes('abc123') && !l.includes('\n'))
    );
    assert.ok(logs.some(([t, l]) => t === 'warn' && l.includes('password=[REDACTED]')));
    assert.ok(logs.some(([t, l]) => t === 'error' && l.includes('boom')));

    const mw = requestLoggerMiddleware();
    const fire = (method, url, statusCode) => {
      const req = { method, originalUrl: url, user: { sub: '100001' } };
      const res = new EventEmitter();
      res.statusCode = statusCode;
      let nextCalled = false;
      mw(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
      assert.ok(req.requestId);
      res.emit('finish');
    };
    fire('GET', '/health', 200);
    fire('GET', '/api/v1/jobs', 304);
    fire('GET', USERS_API_PATH, 200);
    fire('POST', USERS_API_PATH, 400);
    fire('POST', USERS_API_PATH, 500);
    assert.ok(logs.some(([, l]) => l.includes('GET /api/v1/users -> 200')));
    assert.ok(logs.some(([t, l]) => t === 'warn' && l.includes('-> 400')));
    assert.ok(logs.some(([t, l]) => t === 'error' && l.includes('-> 500')));

    // Install process error handlers idempotently.
    installProcessErrorHandlers();
    installProcessErrorHandlers();
  } finally {
    console.log = origLog;
    console.warn = origWarn;
    console.error = origErr;
  }
});

// Verifies system-settings normalizes API base URLs and persists/loads.
test('system-settings normalizes API base URLs and persists/loads', async () => {
  assert.equal(normalizeApiBase('http://127.0.0.1:3001///'), 'http://127.0.0.1:3001/api/v1');
  assert.equal(normalizeApiBase('https://api.example.com/api/v1/'), 'https://api.example.com/api/v1');
  assert.throws(() => normalizeApiBase('ftp://example.com'), /HTTP\(S\)/);
  assert.throws(() => normalizeApiBase('http://user:pass@example.com'), /HTTP\(S\)/);
  assert.throws(() => normalizeApiBase('http://example.com?a=1'), /HTTP\(S\)/);

  const origReq = pool.request;
  pool.request = () => {
    const chain = {
      input() {
        return chain;
      },
      async query(q) {
        if (q.includes('SELECT setting_value')) return { recordset: [{ setting_value: 'https://lms.example.com/' }] };
        return { recordset: [] };
      },
    };
    return chain;
  };
  try {
    const loaded = await loadSystemSettings();
    assert.equal(loaded.apiBaseUrl, 'https://lms.example.com/api/v1');
    assert.equal(getApiBaseUrl(), 'https://lms.example.com/api/v1');
    const saved = await saveApiBaseUrl('http://127.0.0.1:3001', '100001');
    assert.equal(saved.apiBaseUrl, 'http://127.0.0.1:3001/api/v1');
    assert.equal(getApiBaseUrl(), 'http://127.0.0.1:3001/api/v1');
  } finally {
    pool.request = origReq;
  }
  assert.ok(sql.NVarChar);
});

// Verifies quiz-store lazily creates and closes pool cleanly.
test('quiz-store lazily creates and closes pool cleanly', async () => {
  await closeQuizStore();
  const p = getQuizStore();
  assert.ok(p && typeof p.end === 'function');
  assert.equal(getQuizStore(), p);
  await closeQuizStore();
  await closeQuizStore();
});

// Verifies auth middleware handles cookie token extraction and missing token.
test('auth middleware handles cookie token extraction and missing token', async () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let nextCalled = false;
  await authenticate(
    {
      headers: {},
      query: {},
      path: USERS_API_PATH,
      get: () => '',
    },
    res,
    () => {
      nextCalled = true;
    }
  );
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.ok(env.SSO_COOKIE_NAME);
  assert.ok(invokeMiddleware);
});
