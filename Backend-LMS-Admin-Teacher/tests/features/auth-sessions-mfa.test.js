const mockReq = {
  input: jest.fn(function () {
    return this;
  }),
  query: jest.fn(),
};
const mockPool = {
  connected: true,
  request: jest.fn(() => mockReq),
};

jest.mock('../../src/config/database', () => ({
  sql: {
    Bit: 'Bit',
    BigInt: 'BigInt',
    Int: 'Int',
    DateTime2: 'DateTime2',
    Char: jest.fn(() => 'Char'),
    VarChar: jest.fn(() => 'VarChar'),
    NVarChar: jest.fn(() => 'NVarChar'),
  },
  pool: mockPool,
}));

const mockSendTwoFactorOtpEmail = jest.fn(async () => ({ sent: true }));
jest.mock('../../src/services/mail/account-mail', () => ({
  sendTwoFactorOtpEmail: (...args) => mockSendTwoFactorOtpEmail(...args),
}));

const authSessions = require('../../src/services/auth-sessions');
const staffMfa = require('../../src/services/security/staff-mfa');

beforeEach(() => {
  mockPool.connected = true;
  mockReq.input.mockClear();
  mockReq.query.mockReset();
  mockSendTwoFactorOtpEmail.mockClear();
  authSessions.setSharedSessionStore(null);
});

describe('auth-sessions service', () => {
  test('createRefreshSession generates opaque token and persists session', async () => {
    mockReq.query
      .mockResolvedValueOnce({ recordset: [{ token_version: 2 }] })
      .mockResolvedValueOnce({ rowsAffected: [1] });

    const created = await authSessions.createRefreshSession({
      npk: 'ADM01',
      role: 'admin',
      rememberMe: true,
      userAgent: 'JestAgent/1.0',
      ipAddress: '127.0.0.1',
    });

    expect(created.sessionId).toBeTruthy();
    expect(created.refreshToken.length).toBeGreaterThan(20);
    expect(created.tokenVersion).toBe(2);
    expect(created.rememberMe).toBe(true);
    expect(authSessions.extractClientIp({ ip: '10.0.0.1' })).toBe('10.0.0.1');
    expect(authSessions.extractUserAgent({ headers: { 'user-agent': 'Mozilla/5.0' } })).toBe('Mozilla/5.0');
  });

  test('rotateRefreshSession handles missing, invalid, expired, reuse detection, and valid rotation', async () => {
    expect(await authSessions.rotateRefreshSession('')).toEqual({ ok: false, reason: 'MISSING_REFRESH_TOKEN' });

    mockPool.connected = false;
    expect(await authSessions.rotateRefreshSession('abc')).toEqual({ ok: false, reason: 'SESSION_STORE_UNAVAILABLE' });
    mockPool.connected = true;

    mockReq.query.mockResolvedValueOnce({ recordset: [] });
    expect(await authSessions.rotateRefreshSession('missing-tok')).toEqual({
      ok: false,
      reason: 'INVALID_REFRESH_TOKEN',
    });

    // Reuse detection branch
    const replayedHash = authSessions.hashRefreshToken('old-raw-token');
    mockReq.query
      .mockResolvedValueOnce({
        recordset: [
          {
            session_id: 'sid-1',
            family_id: 'fam-1',
            employee_npk: 'ADM02',
            user_role: 'admin',
            token_hash: 'newer-hash',
            previous_token_hash: replayedHash,
            remember_me: false,
            revoked_at: null,
            expires_at: new Date(Date.now() + 60_000),
          },
        ],
      })
      .mockResolvedValueOnce({ recordset: [{ session_id: 'sid-1' }] })
      .mockResolvedValueOnce({ recordset: [{ token_version: 4 }] });

    const reusedRes = await authSessions.rotateRefreshSession('old-raw-token');
    expect(reusedRes).toEqual({ ok: false, reused: true, reason: 'REFRESH_TOKEN_REUSE', npk: 'ADM02' });

    // Expired branch
    mockReq.query
      .mockResolvedValueOnce({
        recordset: [
          {
            session_id: 'sid-exp',
            family_id: 'fam-2',
            employee_npk: 'ADM03',
            token_hash: authSessions.hashRefreshToken('exp-tok'),
            previous_token_hash: null,
            revoked_at: null,
            expires_at: new Date(Date.now() - 10_000),
          },
        ],
      })
      .mockResolvedValueOnce({ rowsAffected: [1] });
    expect(await authSessions.rotateRefreshSession('exp-tok')).toEqual({
      ok: false,
      expired: true,
      reason: 'REFRESH_TOKEN_EXPIRED',
    });

    // Happy rotation
    mockReq.query
      .mockResolvedValueOnce({
        recordset: [
          {
            session_id: 'sid-ok',
            family_id: 'fam-ok',
            employee_npk: 'ADM04',
            token_hash: authSessions.hashRefreshToken('ok-tok'),
            previous_token_hash: null,
            remember_me: true,
            revoked_at: null,
            expires_at: new Date(Date.now() + 60_000),
          },
        ],
      })
      .mockResolvedValueOnce({
        recordset: [
          {
            employee_npk: 'ADM04',
            fullname: 'Admin Empat',
            email: 'adm04@denso.co.id',
            role: 'admin',
            status: 'active',
            token_version: 3,
          },
        ],
      })
      .mockResolvedValueOnce({ rowsAffected: [1] });

    const okRes = await authSessions.rotateRefreshSession('ok-tok', { userAgent: 'Chrome', ipAddress: '1.2.3.4' });
    expect(okRes.ok).toBe(true);
    expect(okRes.user.npk).toBe('ADM04');
    expect(okRes.refreshToken).not.toBe('ok-tok');
    expect(okRes.tokenVersion).toBe(3);
  });

  test('revokeAllStaffSessions, revokeSessionByRefreshToken, and isStaffClaimsActive enforce revocation', async () => {
    mockReq.query
      .mockResolvedValueOnce({ recordset: [{ session_id: 'sid-r1' }] })
      .mockResolvedValueOnce({ recordset: [{ token_version: 7 }] });

    const nextVer = await authSessions.revokeAllStaffSessions('ADM05', 'password_changed');
    expect(nextVer).toBe(7);
    expect(authSessions.checkLocalRevocationSync({ sub: 'ADM05', sid: 'sid-r1', ver: 6 })).toBe(false);

    authSessions.bumpMinVersionLocal('ADM06', 5);
    expect(authSessions.checkLocalRevocationSync({ sub: 'ADM06', sid: 'sid-live', ver: 4 })).toBe(false);

    const storeGet = jest.fn(async (k) => (k.includes('revoked_sid:sid-redis') ? '1' : null));
    authSessions.setSharedSessionStore({ get: storeGet, set: jest.fn() });
    expect(await authSessions.isStaffClaimsActive({ sub: 'ADM07', sid: 'sid-redis', ver: 1 })).toBe(false);

    mockReq.query.mockResolvedValueOnce({ recordset: [{ session_id: 'sid-tok' }] });
    await authSessions.revokeSessionByRefreshToken('some-token', 'logout');
    expect(authSessions.checkLocalRevocationSync({ sub: 'ADM07', sid: 'sid-tok', ver: 1 })).toBe(false);
  });
});

describe('staff-mfa service', () => {
  test('masks emails, calculates lockout minutes, and signs/verifies pending MFA tokens', () => {
    expect(staffMfa.maskEmail('invalid')).toBe('***');
    expect(staffMfa.maskEmail('dimas@denso.co.id')).toMatch(/^di\*+@denso\.co\.id$/);
    expect(staffMfa.calculateLockoutMinutes(1)).toBe(5);
    expect(staffMfa.calculateLockoutMinutes(3)).toBe(20);
    expect(staffMfa.calculateLockoutMinutes(10)).toBe(1440);

    const state = staffMfa.getStaffLockoutState({
      two_factor_locked_until: new Date(Date.now() + 90_000),
      two_factor_lockout_level: 2,
      two_factor_failed_attempts: 1,
    });
    expect(state.locked).toBe(true);
    expect(state.lockoutLevel).toBe(2);

    const pendingToken = staffMfa.issuePendingMfaToken({ npk: 'ADM1', role: 'admin', name: 'Admin', rememberMe: true });
    const claims = staffMfa.verifyPendingMfaToken(pendingToken);
    expect(claims.sub).toBe('ADM1');
    expect(claims.rememberMe).toBe(true);
    expect(() => staffMfa.verifyPendingMfaToken('bad-token')).toThrow();
  });

  test('issueAndSendStaffOtp validates email, cooldown, and dispatches OTP', async () => {
    await expect(staffMfa.issueAndSendStaffOtp({ employee_npk: 'ADM1', email: 'not-email' })).rejects.toThrow();

    mockReq.query.mockResolvedValueOnce({ recordset: [{ sent_at: new Date() }] });
    await expect(staffMfa.issueAndSendStaffOtp({ employee_npk: 'ADM1', email: 'adm@denso.co.id' })).rejects.toThrow(
      /detik/i
    );

    mockReq.query
      .mockResolvedValueOnce({ recordset: [] })
      .mockResolvedValueOnce({ rowsAffected: [1] })
      .mockResolvedValueOnce({ rowsAffected: [1] });
    const issued = await staffMfa.issueAndSendStaffOtp(
      { employee_npk: 'ADM1', email: 'adm@denso.co.id', fullname: 'Admin' },
      'login'
    );
    expect(issued.expiresMinutes).toBe(5);
    expect(mockSendTwoFactorOtpEmail).toHaveBeenCalledTimes(1);
  });

  test('verifyAndConsumeStaffOtp handles invalid format, expiry, mismatch, valid match, and failure lockouts', async () => {
    expect(await staffMfa.verifyAndConsumeStaffOtp('ADM1', '12ab')).toBe(false);

    mockReq.query
      .mockResolvedValueOnce({
        recordset: [
          {
            otp_id: 11,
            code_hash: staffMfa.hashStaffOtpCode('ADM1', '123456', 'login'),
            expires_at: new Date(Date.now() - 5000),
          },
        ],
      })
      .mockResolvedValueOnce({ rowsAffected: [1] });
    expect(await staffMfa.verifyAndConsumeStaffOtp('ADM1', '123456', 'login')).toBe(false);

    const validHash = staffMfa.hashStaffOtpCode('ADM1', '654321', 'login');
    mockReq.query
      .mockResolvedValueOnce({
        recordset: [{ otp_id: 12, code_hash: validHash, expires_at: new Date(Date.now() + 60_000) }],
      })
      .mockResolvedValueOnce({ rowsAffected: [1] });
    expect(await staffMfa.verifyAndConsumeStaffOtp('ADM1', '654321', 'login')).toBe(true);

    mockReq.query
      .mockResolvedValueOnce({ recordset: [{ two_factor_failed_attempts: 2, two_factor_lockout_level: 0 }] })
      .mockResolvedValueOnce({ rowsAffected: [1] });
    const failRes = await staffMfa.recordStaffOtpFailure('ADM1');
    expect(failRes.locked).toBe(true);
    expect(failRes.lockoutMinutes).toBe(5);

    mockReq.query.mockResolvedValueOnce({ rowsAffected: [1] });
    await staffMfa.resetStaffOtpLockout('ADM1');
  });
});
