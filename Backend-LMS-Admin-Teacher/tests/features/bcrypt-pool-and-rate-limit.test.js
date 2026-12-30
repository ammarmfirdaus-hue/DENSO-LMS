const jwt = require('jsonwebtoken');
const express = require('express');
const http = require('node:http');
const env = require('../../src/config/env');
const { verifiedUserOrIpKey, apiLimiter, writeLimiter } = require('../../src/middleware/rate-limit');
const { comparePassword, hashPassword, closeBcryptPool } = require('../../src/services/security/bcrypt-pool');

afterAll(async () => {
  await closeBcryptPool();
});

// Verifies bcrypt worker pool hashes/compares passwords in direct mode and real worker mode.
test('bcrypt-pool compares and hashes across direct and worker threads', async () => {
  const hash = await hashPassword('Secret123!', 4);
  expect(await comparePassword('Secret123!', hash)).toBe(true);
  expect(await comparePassword('WrongPass!', hash)).toBe(false);

  const prevEnv = process.env.NODE_ENV;
  const prevWorker = process.env.JEST_WORKER_ID;
  const prevFlag = process.env.BCRYPT_WORKER_POOL;
  const prevSize = process.env.BCRYPT_POOL_SIZE;
  try {
    process.env.NODE_ENV = 'development';
    delete process.env.JEST_WORKER_ID;
    delete process.env.BCRYPT_WORKER_POOL;
    process.env.BCRYPT_POOL_SIZE = '2';

    const workerHash = await hashPassword('WorkerPass123!', 4);
    expect(await comparePassword('WorkerPass123!', workerHash)).toBe(true);
    expect(await comparePassword('BadPass!', workerHash)).toBe(false);
  } finally {
    await closeBcryptPool();
    process.env.NODE_ENV = prevEnv;
    if (prevWorker !== undefined) process.env.JEST_WORKER_ID = prevWorker;
    if (prevFlag !== undefined) process.env.BCRYPT_WORKER_POOL = prevFlag;
    if (prevSize !== undefined) process.env.BCRYPT_POOL_SIZE = prevSize;
  }
});

// Verifies rate-limit verifiedUserOrIpKey extracts verified JWT subjects and ignores forged tokens.
test('rate-limit verifiedUserOrIpKey keys verified JWTs and falls back to client IP', async () => {
  const validToken = jwt.sign({ sub: '400001', role: 'student' }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });

  expect(
    verifiedUserOrIpKey({
      headers: { authorization: `Bearer ${validToken}` },
      socket: { remoteAddress: '127.0.0.5' },
    })
  ).toBe('user:400001');

  expect(
    verifiedUserOrIpKey({
      headers: { cookie: `${env.SSO_COOKIE_NAME}=${encodeURIComponent(validToken)}` },
      socket: { remoteAddress: '127.0.0.6' },
    })
  ).toBe('user:400001');

  expect(
    verifiedUserOrIpKey({
      headers: { authorization: 'Bearer forged.jwt.token' },
      socket: { remoteAddress: '127.0.0.7' },
    })
  ).toMatch(/^ip:/);

  const app = express();
  app.use('/api', apiLimiter);
  app.post('/api/auth/login', writeLimiter, (_req, res) => res.json({ ok: true }));
  app.get('/api/ping', (_req, res) => res.json({ ok: true }));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const pingRes = await fetch(`http://127.0.0.1:${port}/api/ping`, {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    expect(pingRes.status).toBe(200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
