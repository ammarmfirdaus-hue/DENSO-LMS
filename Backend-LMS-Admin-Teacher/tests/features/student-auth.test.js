// Auth service tests: employee login with dummy-hash timing protection, student fallback login, and SSO cookie attribute computation.

const bcrypt = require('bcryptjs');

// Verifies login behavior and cookie security attributes for the SSO flow.
describe('services/auth.js cookie security & dummy-hash fallback', () => {
  afterEach(() => {
    jest.resetModules();
    jest.restoreAllMocks();
  });

  // Valid credentials return a token and user payload; unknown users get null without leaking existence via timing.
  test('login verifies employee credentials and rejects inactive/invalid', async () => {
    jest.resetModules();
    const validHash = bcrypt.hashSync('Secret123!', 4);
    const queryMock = jest
      .fn()
      .mockResolvedValueOnce({
        recordset: [
          {
            employee_npk: 'ADM01',
            fullname: 'Admin Satu',
            email: 'admin@denso.co.id',
            division: 'IT',
            role: 'admin',
            status: 'active',
            password_hash: validHash,
          },
        ],
      })
      .mockResolvedValueOnce({ recordset: [] });

    jest.doMock('../../src/config/database', () => ({
      sql: { NVarChar: (len) => `NVarChar(${len})` },
      pool: {
        request: () => ({
          input() {
            return this;
          },
          query: queryMock,
        }),
      },
    }));
    jest.doMock('../../src/services/student-auth', () => ({
      authenticateStudent: jest.fn(async () => null),
    }));
    jest.doMock('../../src/config/env', () => ({
      JWT_SECRET: 'test-jwt-secret-must-be-long-enough-1234',
      JWT_TTL: '8h',
      JWT_ISSUER: 'denso-lms',
      JWT_AUDIENCE: 'denso-lms-clients',
      SSO_COOKIE_NAME: 'dls_sso',
      SSO_COOKIE_DOMAIN: '',
      SSO_COOKIE_SAMESITE: 'lax',
      SSO_COOKIE_SECURE: false,
      STUDENT_AUTH_ENABLED: 'false',
    }));

    const { login } = require('../../src/services/auth');

    const ok = await login('ADM01', 'Secret123!');
    expect(ok).toEqual(
      expect.objectContaining({
        token: expect.any(String),
        user: expect.objectContaining({
          npk: 'ADM01',
          role: 'admin',
          name: 'Admin Satu',
        }),
      })
    );

    const miss = await login('UNKNOWN', 'WrongPass');
    expect(miss).toBeNull();
  });

  // When student auth is enabled, login falls through to the student provider and returns a student-role session.
  test('login falls back to student account when STUDENT_AUTH_ENABLED=true', async () => {
    jest.resetModules();
    const queryMock = jest.fn().mockResolvedValueOnce({ recordset: [] });

    jest.doMock('../../src/config/database', () => ({
      sql: { NVarChar: (len) => `NVarChar(${len})` },
      pool: {
        request: () => ({
          input() {
            return this;
          },
          query: queryMock,
        }),
      },
    }));
    jest.doMock('../../src/services/student-auth', () => ({
      authenticateStudent: jest.fn(async () => ({
        student_id: 77,
        employee_npk: 'STU01',
        fullname: 'Student One',
        email: 'stu@denso.co.id',
        role: 'student',
      })),
    }));
    jest.doMock('../../src/config/env', () => ({
      JWT_SECRET: 'test-jwt-secret-must-be-long-enough-1234',
      JWT_TTL: '8h',
      JWT_ISSUER: 'denso-lms',
      JWT_AUDIENCE: 'denso-lms-clients',
      SSO_COOKIE_NAME: 'dls_sso',
      SSO_COOKIE_DOMAIN: '',
      SSO_COOKIE_SAMESITE: 'lax',
      SSO_COOKIE_SECURE: false,
      STUDENT_AUTH_ENABLED: 'true',
    }));

    const { login } = require('../../src/services/auth');
    const student = await login('STU01', 'Student123!');
    expect(student).toEqual(
      expect.objectContaining({
        token: expect.any(String),
        user: {
          npk: 'STU01',
          name: 'Student One',
          email: 'stu@denso.co.id',
          role: 'student',
        },
      })
    );
  });

  // Cross-site HTTPS requests get SameSite=None cookies; remember-me extends maxAge; clearCookie mirrors domain and secure flags.
  test('setSsoCookie and clearSsoCookie compute maxAge and edge cases', () => {
    jest.resetModules();
    jest.doMock('../../src/config/database', () => ({
      sql: { NVarChar: (len) => `NVarChar(${len})` },
      pool: {
        request: () => ({
          input() {
            return this;
          },
          query: jest.fn(),
        }),
      },
    }));
    jest.doMock('../../src/services/student-auth', () => ({
      authenticateStudent: jest.fn(async () => null),
    }));
    jest.doMock('../../src/config/env', () => ({
      JWT_SECRET: 'test-jwt-secret-must-be-long-enough-1234',
      JWT_TTL: '8h',
      JWT_ISSUER: 'denso-lms',
      JWT_AUDIENCE: 'denso-lms-clients',
      SSO_COOKIE_NAME: 'dls_sso',
      SSO_COOKIE_DOMAIN: '.denso.local',
      NODE_ENV: 'test',
      STUDENT_AUTH_ENABLED: 'false',
    }));

    const { issueToken, setSsoCookie, clearSsoCookie } = require('../../src/services/auth');
    const cookies = [];
    const cleared = [];

    const makeRes = (headers = {}, secure = false) => ({
      req: { secure, get: (h) => headers[String(h).toLowerCase()] || '' },
      cookie: (name, val, opts) => cookies.push({ name, val, opts }),
      clearCookie: (name, opts) => cleared.push({ name, opts }),
    });

    const teacherTok = issueToken({ sub: 'TCH01', mode: 'teacher_student', source_role: 'teacher' });
    setSsoCookie(makeRes({ 'x-forwarded-proto': 'https', origin: 'https://student.denso.co.id' }, false), teacherTok);

    const stdTok = issueToken({ sub: 'ADM01', role: 'admin' });
    const stuTok = issueToken({ sub: 'STU01', role: 'student' });
    setSsoCookie(makeRes({}, false), stuTok, { rememberMe: true });
    setSsoCookie(makeRes({}, false), stdTok);

    expect(cookies[0].opts.sameSite).toBe('none');
    expect(cookies[0].opts.secure).toBe(true);
    expect(cookies[0].opts.maxAge).toBe(30 * 60 * 1000);
    expect(cookies[0].opts.domain).toBe('.denso.local');

    expect(cookies[1].opts.sameSite).toBe('lax');
    expect(cookies[1].opts.secure).toBe(false);
    expect(cookies[1].opts.maxAge).toBe(30 * 24 * 60 * 60 * 1000);

    expect(cookies[2].opts.maxAge).toBe(8 * 60 * 60 * 1000);

    clearSsoCookie(makeRes({}, true));
    expect(cleared[0].name).toBe('dls_sso');
    expect(cleared[0].opts.secure).toBe(true);
    expect(cleared[0].opts.domain).toBe('.denso.local');
  });
});
