const express = require('express');
const bcrypt = require('bcrypt');

const mockQuery = jest.fn();
const mockReq = {
  input: jest.fn(function () {
    return this;
  }),
  query: mockQuery,
};
const mockPool = {
  connected: true,
  request: jest.fn(() => mockReq),
};

const mockLogin = jest.fn();
const mockRotateRefreshSession = jest.fn();
const mockRevokeAllStaffSessions = jest.fn(async () => 2);
const mockCreateRefreshSession = jest.fn(async () => ({
  sessionId: 'sid-new',
  refreshToken: 'raw-ref',
  tokenVersion: 2,
}));
const mockIssuePendingMfaToken = jest.fn(() => 'pending.jwt.token');
const mockVerifyPendingMfaToken = jest.fn(() => ({ sub: 'ADM01', role: 'admin', name: 'Admin', rememberMe: false }));
const mockIssueAndSendStaffOtp = jest.fn(async () => ({
  maskedEmail: 'ad**@denso.co.id',
  cooldownSeconds: 60,
  expiresMinutes: 5,
}));
const mockVerifyAndConsumeStaffOtp = jest.fn(async () => true);
const mockRecordStaffOtpFailure = jest.fn(async () => ({ locked: false, attemptsLeft: 2, lockoutMinutes: 0 }));
const mockResetStaffOtpLockout = jest.fn(async () => {});

jest.mock('../../src/config/database', () => ({
  sql: {
    Bit: 'Bit',
    BigInt: 'BigInt',
    Int: 'Int',
    VarChar: jest.fn(() => 'VarChar'),
    NVarChar: jest.fn(() => 'NVarChar'),
  },
  pool: mockPool,
}));

jest.mock('../../src/middleware/auth', () => ({
  authenticate: (req, _res, next) => {
    req.user = { sub: 'ADM01', role: 'admin', name: 'Admin', permissions: [] };
    next();
  },
  allowRoles: () => (_req, _res, next) => next(),
}));

jest.mock('../../src/services/role-permissions', () => ({
  getRoleAccessProfile: jest.fn(async () => ({ canAccessStaffPortal: true, permissions: ['dashboard.view'] })),
}));

jest.mock('../../src/services/auth', () => ({
  login: (...args) => mockLogin(...args),
  issueToken: jest.fn(() => 'signed.jwt'),
  setSsoCookie: jest.fn(),
  setRefreshCookie: jest.fn(),
  clearSsoCookie: jest.fn(),
  readRefreshCookie: jest.fn((req) => req.headers['x-refresh-cookie'] || ''),
}));

jest.mock('../../src/services/auth-sessions', () => ({
  createRefreshSession: (...args) => mockCreateRefreshSession(...args),
  rotateRefreshSession: (...args) => mockRotateRefreshSession(...args),
  revokeSessionById: jest.fn(async () => {}),
  revokeSessionByRefreshToken: jest.fn(async () => {}),
  revokeAllStaffSessions: (...args) => mockRevokeAllStaffSessions(...args),
  extractClientIp: jest.fn(() => '127.0.0.1'),
  extractUserAgent: jest.fn(() => 'Jest'),
}));

jest.mock('../../src/services/security/staff-mfa', () => ({
  isValidEmailAddress: (v) => String(v || '').includes('@'),
  maskEmail: (v) => `**@${String(v || '').split('@')[1] || 'denso.co.id'}`,
  getStaffLockoutState: jest.fn(() => ({ locked: false, remainingSeconds: 0 })),
  getResendCooldownSeconds: jest.fn(async () => 0),
  issuePendingMfaToken: (...args) => mockIssuePendingMfaToken(...args),
  verifyPendingMfaToken: (...args) => mockVerifyPendingMfaToken(...args),
  issueAndSendStaffOtp: (...args) => mockIssueAndSendStaffOtp(...args),
  verifyAndConsumeStaffOtp: (...args) => mockVerifyAndConsumeStaffOtp(...args),
  recordStaffOtpFailure: (...args) => mockRecordStaffOtpFailure(...args),
  resetStaffOtpLockout: (...args) => mockResetStaffOtpLockout(...args),
}));

const authRouter = require('../../src/routes/auth');

async function callAuth(method, path, body = null, headers = {}) {
  const app = express();
  app.use(express.json());
  app.use('/', authRouter);
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', async () => {
      try {
        const { port } = server.address();
        const opts = { method, headers: { ...headers } };
        if (body !== null) {
          opts.headers['Content-Type'] = 'application/json';
          opts.body = JSON.stringify(body);
        }
        const res = await fetch(`http://127.0.0.1:${port}${path}`, opts);
        const json = await res.json().catch(() => null);
        resolve({ status: res.status, body: json });
      } catch (err) {
        reject(err);
      } finally {
        server.close();
      }
    });
  });
}

beforeEach(() => {
  mockQuery.mockReset();
  mockLogin.mockReset();
  mockRotateRefreshSession.mockReset();
  mockRevokeAllStaffSessions.mockClear();
  mockVerifyAndConsumeStaffOtp.mockResolvedValue(true);
  mockVerifyPendingMfaToken.mockReturnValue({ sub: 'ADM01', role: 'admin', name: 'Admin', rememberMe: false });
});

describe('auth routes MFA, refresh rotation & logout-all', () => {
  test('POST /login returns pending MFA challenge when 2FA enabled on staff account', async () => {
    mockLogin.mockResolvedValueOnce({
      token: 'tok',
      user: { npk: 'ADM01', name: 'Admin', email: 'adm@denso.co.id', role: 'admin' },
      tokenVersion: 1,
      twoFactorEnabled: true,
      accountRow: { employee_npk: 'ADM01', email: 'adm@denso.co.id' },
    });

    const res = await callAuth('POST', '/login', { npk: 'ADM01', password: 'SecretPassword123', portal: 'staff' });
    expect(res.status).toBe(200);
    expect(res.body.requiresTwoFactor).toBe(true);
    expect(res.body.pendingToken).toBe('pending.jwt.token');
  });

  test('POST /refresh rotates valid refresh tokens and blocks reused tokens with 401', async () => {
    mockRotateRefreshSession.mockResolvedValueOnce({
      ok: true,
      sessionId: 'sid-2',
      refreshToken: 'ref-2',
      rememberMe: true,
      tokenVersion: 1,
      user: { npk: 'ADM01', name: 'Admin', email: 'adm@denso.co.id', role: 'admin' },
    });
    const okRes = await callAuth('POST', '/refresh', {}, { 'x-refresh-cookie': 'ref-1' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.ok).toBe(true);

    mockRotateRefreshSession.mockResolvedValueOnce({ ok: false, reused: true, reason: 'REFRESH_TOKEN_REUSE' });
    const badRes = await callAuth('POST', '/refresh', {}, { 'x-refresh-cookie': 'stale-ref' });
    expect(badRes.status).toBe(401);
    expect(badRes.body.error.code).toBe('REFRESH_TOKEN_REUSE');
  });

  test('2FA verify, resend, status, enable-request, enable-confirm, disable, and logout-all endpoints', async () => {
    // /2fa/verify invalid then valid
    mockQuery.mockResolvedValue({
      recordset: [
        {
          employee_npk: 'ADM01',
          fullname: 'Admin',
          email: 'adm@denso.co.id',
          role: 'admin',
          status: 'active',
          token_version: 1,
          two_factor_enabled: 0,
        },
      ],
    });
    mockVerifyAndConsumeStaffOtp.mockResolvedValueOnce(false);
    const badOtp = await callAuth('POST', '/2fa/verify', { pendingToken: 'pending.jwt.token', code: '111111' });
    expect(badOtp.status).toBe(401);

    mockVerifyAndConsumeStaffOtp.mockResolvedValueOnce(true);
    const goodOtp = await callAuth('POST', '/2fa/verify', { pendingToken: 'pending.jwt.token', code: '123456' });
    expect(goodOtp.status).toBe(200);
    expect(goodOtp.body.user.npk).toBe('ADM01');

    // /2fa/resend, /2fa/status, /2fa/enable-request, /2fa/enable-confirm
    const resendRes = await callAuth('POST', '/2fa/resend', { pendingToken: 'pending.jwt.token' });
    expect(resendRes.status).toBe(200);

    const statusRes = await callAuth('GET', '/2fa/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.hasEmail).toBe(true);

    const enableReq = await callAuth('POST', '/2fa/enable-request', {});
    expect(enableReq.status).toBe(200);

    const enableConfirm = await callAuth('POST', '/2fa/enable-confirm', { code: '654321' });
    expect(enableConfirm.status).toBe(200);
    expect(enableConfirm.body.enabled).toBe(true);

    // /2fa/disable wrong pass then right pass
    const pwHash = bcrypt.hashSync('CorrectPass123', 4);
    mockQuery.mockResolvedValueOnce({ recordset: [{ password_hash: pwHash }] });
    const badPass = await callAuth('POST', '/2fa/disable', { currentPassword: 'Wrong' });
    expect(badPass.status).toBe(401);

    mockQuery
      .mockResolvedValueOnce({ recordset: [{ password_hash: pwHash }] })
      .mockResolvedValue({ rowsAffected: [1] });
    const goodDisable = await callAuth('POST', '/2fa/disable', { currentPassword: 'CorrectPass123' });
    expect(goodDisable.status).toBe(200);
    expect(goodDisable.body.enabled).toBe(false);

    // /logout-all & /logout
    const logoutAllRes = await callAuth('POST', '/logout-all', {});
    expect(logoutAllRes.status).toBe(200);
    expect(mockRevokeAllStaffSessions).toHaveBeenCalledWith('ADM01', 'logout_all');

    const logoutRes = await callAuth('POST', '/logout', {}, { 'x-refresh-cookie': 'ref-9' });
    expect(logoutRes.status).toBe(204);
  });
});
