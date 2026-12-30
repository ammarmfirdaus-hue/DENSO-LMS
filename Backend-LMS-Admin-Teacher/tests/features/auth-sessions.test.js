'use strict';

describe('auth-sessions service', () => {
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
  });

  function setup(poolImpl, storeAdapter = null) {
    jest.doMock('../../src/config/database', () => ({
      pool: poolImpl,
      sql: {
        VarChar: () => 'VarChar',
        NVarChar: () => 'NVarChar',
        Char: () => 'Char',
        Bit: 'Bit',
        DateTime2: 'DateTime2',
      },
    }));
    jest.doMock('../../src/services/app-logger', () => ({
      logAppEvent: jest.fn(),
    }));
    const svc = require('../../src/services/auth-sessions');
    svc.setSharedSessionStore(storeAdapter);
    return svc;
  }

  function makePool(connected, queryFn) {
    return {
      connected,
      request() {
        const inputs = {};
        const req = {
          input(name, _type, value) {
            inputs[name] = value;
            return req;
          },
          async query(text) {
            return queryFn(text, inputs);
          },
        };
        return req;
      },
    };
  }

  test('extracts client ip/ua and handles disconnected DB cleanly', async () => {
    const svc = setup(makePool(false, async () => ({ recordset: [] })));

    expect(svc.extractClientIp({ ip: '10.0.0.1' })).toBe('10.0.0.1');
    expect(svc.extractClientIp({ socket: { remoteAddress: '127.0.0.1' } })).toBe('127.0.0.1');
    expect(svc.extractClientIp({})).toBeNull();
    expect(svc.extractUserAgent({ get: () => 'Chrome/120' })).toBe('Chrome/120');
    expect(svc.extractUserAgent({ headers: { 'user-agent': 'Firefox/120' } })).toBe('Firefox/120');
    expect(svc.extractUserAgent({})).toBeNull();

    const created = await svc.createRefreshSession({ npk: '100001', role: 'admin' });
    expect(created.sessionId).toBeTruthy();
    expect(created.tokenVersion).toBe(1);

    expect(await svc.rotateRefreshSession(null)).toEqual({ ok: false, reason: 'MISSING_REFRESH_TOKEN' });
    expect(await svc.rotateRefreshSession('abc')).toEqual({ ok: false, reason: 'SESSION_STORE_UNAVAILABLE' });

    await svc.revokeSessionById('sid-1');
    await svc.revokeSessionByRefreshToken('raw');
    expect(await svc.revokeAllStaffSessions('100001')).toBe(2);
    expect(svc.checkLocalRevocationSync({ sid: 'sid-1', sub: '100001', ver: 2 })).toBe(false);
    expect(svc.checkLocalRevocationSync({ sid: 'other', sub: '100001', ver: 1 })).toBe(false);
    expect(svc.checkLocalRevocationSync(null)).toBe(false);
  });

  test('rotates valid refresh token, detects reuse, expiry, inactive user, and race', async () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    const past = new Date(Date.now() - 60_000).toISOString();
    let scenario = 'ok';

    const pool = makePool(true, async (text, inputs) => {
      if (text.includes('SELECT TOP 1 token_version')) return { recordset: [{ token_version: 3 }] };
      if (text.includes('INSERT INTO dbo.auth_refresh_sessions')) return { recordset: [] };
      if (text.includes('OUTPUT INSERTED.token_version')) return { recordset: [{ token_version: 4 }] };
      if (text.includes('OUTPUT INSERTED.session_id')) return { recordset: [{ session_id: 'sid-rev' }] };
      if (text.includes('WHERE token_hash = @hash OR previous_token_hash = @hash')) {
        if (scenario === 'missing') return { recordset: [] };
        return {
          recordset: [
            {
              session_id: 'sid-1',
              family_id: 'fam-1',
              employee_npk: '100001',
              user_role: 'admin',
              token_hash: inputs.hash,
              previous_token_hash: scenario === 'reuse' ? inputs.hash : 'old-hash',
              remember_me: 1,
              revoked_at: null,
              expires_at: scenario === 'expired' ? past : future,
            },
          ],
        };
      }
      if (text.includes('FROM dbo.employee_accounts') && text.includes('WHERE employee_npk = @npk')) {
        if (text.includes('sid_active')) {
          return {
            recordset: [
              {
                status: scenario === 'inactive' ? 'inactive' : 'active',
                token_version: 3,
                sid_active: scenario === 'sid_dead' ? 0 : 1,
              },
            ],
          };
        }
        return {
          recordset: [
            {
              employee_npk: '100001',
              fullname: 'Admin',
              email: 'a@d.id',
              role: 'admin',
              status: scenario === 'inactive' ? 'inactive' : 'active',
              token_version: 3,
            },
          ],
        };
      }
      if (text.includes('SET previous_token_hash = token_hash')) {
        return { rowsAffected: [scenario === 'race' ? 0 : 1] };
      }
      return { recordset: [] };
    });

    const shared = {
      get: jest.fn(async (key) => (key.includes('revoked_sid:bad') ? '1' : null)),
      set: jest.fn(),
    };
    const svc = setup(pool, shared);

    const created = await svc.createRefreshSession({
      npk: '100001',
      role: 'admin',
      rememberMe: true,
      userAgent: 'UA',
      ipAddress: '10.0.0.1',
    });
    expect(created.tokenVersion).toBe(3);

    const rotated = await svc.rotateRefreshSession(created.refreshToken, { userAgent: 'UA2', ipAddress: '10.0.0.2' });
    expect(rotated.ok).toBe(true);
    expect(rotated.user.npk).toBe('100001');

    scenario = 'missing';
    expect(await svc.rotateRefreshSession('nope')).toEqual({ ok: false, reason: 'INVALID_REFRESH_TOKEN' });

    scenario = 'expired';
    expect(await svc.rotateRefreshSession('exp')).toMatchObject({ ok: false, expired: true });

    scenario = 'inactive';
    expect(await svc.rotateRefreshSession('inact')).toMatchObject({ ok: false, reason: 'ACCOUNT_INACTIVE' });

    scenario = 'race';
    expect(await svc.rotateRefreshSession('race')).toMatchObject({ ok: false, reused: true });

    scenario = 'reuse';
    expect(await svc.rotateRefreshSession('reused')).toMatchObject({ ok: false, reused: true });

    // Shared store revocation & active claims DB checks.
    expect(await svc.isStaffClaimsActive({ sid: 'bad', sub: '100001', ver: 4 })).toBe(false);
    scenario = 'sid_dead';
    expect(await svc.isStaffClaimsActive({ sid: 's-dead', sub: '100001', ver: 4 })).toBe(false);
    scenario = 'ok';
    expect(await svc.isStaffClaimsActive({ sid: 's-ok', sub: '100001', ver: 4 })).toBe(true);

    await svc.revokeSessionByRefreshToken('some-token');
    expect(shared.set).toHaveBeenCalled();
  });
});
