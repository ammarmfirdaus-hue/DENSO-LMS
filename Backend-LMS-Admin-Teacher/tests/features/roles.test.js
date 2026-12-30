const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.VAPID_PUBLIC_KEY = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8';
process.env.VAPID_PRIVATE_KEY = 'test-vapid-private-key-12345';

const env = require('../../src/config/env');

const mockReq = {
  input: jest.fn(function () {
    return this;
  }),
  query: jest.fn(async () => ({ recordset: [] })),
};
const mockTx = {
  begin: jest.fn(async () => {}),
  commit: jest.fn(async () => {}),
  rollback: jest.fn(async () => {}),
};
const mockPool = { request: jest.fn(() => mockReq) };

jest.mock('../../src/config/database', () => ({
  sql: {
    Transaction: jest.fn(() => mockTx),
    Request: jest.fn(() => mockReq),
    ISOLATION_LEVEL: { SERIALIZABLE: 4 },
    Char: jest.fn(() => 'Char'),
    DateTime2: 'DateTime2',
    MAX: 'MAX',
    Bit: 'Bit',
    Date: 'Date',
    BigInt: 'BigInt',
    Int: 'Int',
    VarChar: jest.fn(() => 'VarChar'),
    NVarChar: jest.fn(() => 'NVarChar'),
    Decimal: jest.fn(() => 'Decimal'),
  },
  pool: mockPool,
}));

const mockSendMail = jest.fn(async () => ({ messageId: 'msg-1' }));
jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail: mockSendMail, close: jest.fn(async () => {}) })),
}));

jest.mock('web-push', () => ({
  setVapidDetails: jest.fn(),
  sendNotification: jest.fn(async (sub) => {
    if (sub.endpoint.includes('expired')) {
      const err = new Error('Gone');
      err.statusCode = 410;
      throw err;
    }
    return { statusCode: 201 };
  }),
}));

jest.mock('../../src/services/mail/review-mail', () => ({
  sendReviewInvitation: jest.fn(async () => ({ delivered: true })),
}));

jest.mock('../../src/services/role-permissions', () => ({
  ROLE_KEYS: ['admin', 'teacher', 'reviewer'],
  PERMISSION_KEY_SET: new Set(['courses.view', 'materials.review', 'grades.view']),
  ROLE_PRESETS: {
    teacher_default: {
      label: 'Teacher Default',
      applicableRoles: ['teacher'],
      resolve: () => ({ canAccessStaffPortal: true, permissions: ['courses.view', 'grades.view'] }),
    },
  },
  getRoleAccessProfile: jest.fn(async (role) => ({
    role_key: role,
    canAccessStaffPortal: true,
    permissions: ['courses.view'],
  })),
  hasRolePermission: jest.fn(async () => true),
  getRoleManagementSnapshot: jest.fn(async () => ({
    roles: [{ role_key: 'teacher', display_name: 'Teacher', description: '' }],
    auditLogs: [],
  })),
  getRoleAuditLogs: jest.fn(async () => [{ audit_id: 1, action: 'update' }]),
  updateRolePermissions: jest.fn(async () => ({ diff: { added: ['grades.view'], removed: [] }, summary: 'Updated' })),
}));

const { sendAccountCredentials, sendTwoFactorOtpEmail } = require('../../src/services/mail/account-mail');
const {
  isPushConfigured,
  getVapidPublicKey,
  savePushSubscription,
  removePushSubscription,
  sendPushToAudience,
} = require('../../src/services/web-push');
const { transferReviewerTasks } = require('../../src/services/review-transfer');
const { isMailConfigured, startNotificationMailWorker } = require('../../src/services/mail/notification-mail');
const { sendReviewInvitation } = require('../../src/services/mail/review-mail');
const rolesRouter = require('../../src/routes/roles');
const { errorHandler } = require('../../src/middleware/errors');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

beforeEach(() => {
  jest.clearAllMocks();
});

// Verifies account-mail sends credentials & 2FA OTP emails when SMTP is.
test('account-mail sends credentials & 2FA OTP emails when SMTP is', async () => {
  await expect(
    sendAccountCredentials({ to: 'a@b.c', fullname: 'A', npk: '1', password: '', role: 'teacher' })
  ).rejects.toMatchObject({ code: 'EMAIL_PASSWORD_REQUIRED' });

  const prev = { host: env.SMTP_HOST, user: env.SMTP_USER, pass: env.SMTP_PASSWORD };
  env.SMTP_HOST = '';
  await expect(
    sendAccountCredentials({ to: 'a@b.c', fullname: 'A', npk: '1', password: 'pw', role: 'teacher' })
  ).rejects.toMatchObject({ code: 'EMAIL_NOT_CONFIGURED' });
  await expect(sendTwoFactorOtpEmail({ to: 'a@b.c', code: '123456' })).rejects.toMatchObject({
    code: 'EMAIL_NOT_CONFIGURED',
  });

  env.SMTP_HOST = 'smtp.test.local';
  env.SMTP_USER = 'mailer';
  env.SMTP_PASSWORD = 'secret';
  await sendAccountCredentials({ to: 'u@denso.co.id', fullname: 'A<B>', npk: '100', password: 'pw', role: 'teacher' });
  await sendTwoFactorOtpEmail({
    to: 'u@denso.co.id',
    fullname: 'Dina',
    npk: '400',
    code: '654321',
    purpose: 'enable_verify',
  });
  expect(mockSendMail).toHaveBeenCalledTimes(2);
  Object.assign(env, { SMTP_HOST: prev.host, SMTP_USER: prev.user, SMTP_PASSWORD: prev.pass });
});

// Verifies web-push manages subscriptions and cleans expired 410 endpoints.
test('web-push manages subscriptions and cleans expired 410 endpoints', async () => {
  expect(isPushConfigured()).toBe(true);
  expect(getVapidPublicKey()).toContain('BEl62iUYg');

  await expect(savePushSubscription({ npk: '100', role: 'admin', subscription: {} })).rejects.toThrow();
  await savePushSubscription({
    npk: '100',
    role: 'invalid_fallback',
    subscription: { endpoint: 'https://push.local/ep1', keys: { p256dh: 'k1', auth: 'a1' } },
    userAgent: 'Jest',
  });
  await removePushSubscription({ endpoint: 'https://push.local/ep1', npk: '100' });

  mockReq.query.mockResolvedValue({
    recordset: [
      { subscription_id: 1, endpoint: 'https://push.local/ok', p256dh: 'p1', auth: 'a1' },
      { subscription_id: 2, endpoint: 'https://push.local/expired', p256dh: 'p2', auth: 'a2' },
    ],
  });
  const resMembers = await sendPushToAudience({ targetMembers: [{ npk: '100' }], payload: { title: 'Hi' } });
  expect(resMembers.sent).toBe(1);
  const resAll = await sendPushToAudience({ audienceRole: 'all', payload: { title: 'All' } });
  expect(resAll.sent).toBe(1);
  const resRole = await sendPushToAudience({ audienceRole: 'student', payload: { title: 'Stu' } });
  expect(resRole.sent).toBe(1);
});

// Verifies review-transfer validates reviewers and edge cases.
test('review-transfer validates reviewers and edge cases', async () => {
  await expect(transferReviewerTasks({ sourceNpk: '', targetReviewerNpk: 'R2' })).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
  await expect(transferReviewerTasks({ sourceNpk: 'R1', targetReviewerNpk: 'R1' })).rejects.toMatchObject({
    code: 'SAME_REVIEWER',
  });

  mockReq.query.mockImplementation(async (q) => {
    if (q.includes("role = 'reviewer'") && !q.includes("status = 'active'"))
      return { recordset: [{ employee_npk: 'R1', fullname: 'Rev 1' }] };
    if (q.includes("status = 'active'"))
      return { recordset: [{ employee_npk: 'R2', fullname: 'Rev 2', email: 'r2@denso.co.id' }] };
    if (q.includes("status = 'pending_review'"))
      return { recordset: [{ submission_id: 10, title: 'Mat 1', course_title: 'LOTO' }] };
    return { recordset: [{ affected: 1 }] };
  });

  const result = await transferReviewerTasks({ sourceNpk: 'R1', targetReviewerNpk: 'R2' });
  expect(result.transferred).toBe(1);
  expect(result.emailSent).toBe(true);

  sendReviewInvitation.mockRejectedValueOnce(new Error('SMTP offline'));
  const resultNoMail = await transferReviewerTasks({ sourceNpk: 'R1', targetReviewerNpk: 'R2' });
  expect(resultNoMail.emailSent).toBe(false);
});

// Verifies notification-mail worker claims batch and roles routes manage.
test('notification-mail worker claims batch and roles routes manage', async () => {
  const prev = { host: env.SMTP_HOST, user: env.SMTP_USER, pass: env.SMTP_PASSWORD };
  env.SMTP_HOST = 'smtp.test.local';
  env.SMTP_USER = 'mailer';
  env.SMTP_PASSWORD = 'secret';
  expect(isMailConfigured()).toBe(true);

  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('DECLARE @claimed TABLE')) {
      return {
        recordset: [
          {
            email_id: 1,
            recipient_email: 'u@denso.co.id',
            recipient_name: 'Dina',
            attempts: 1,
            notification_title: 'Halo',
            notification_message: 'Isi\npesan',
            notification_category: 'course',
            sender_name: 'Admin',
          },
        ],
      };
    }
    return { recordset: [] };
  });

  const stopWorker = startNotificationMailWorker();
  await new Promise((r) => setTimeout(r, 80));
  await stopWorker();
  expect(mockSendMail).toHaveBeenCalled();

  const app = express();
  app.use(express.json());
  app.use('/api/v1/roles', rolesRouter);
  app.use(errorHandler);
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${srv.address().port}`;
  try {
    const revToken = signToken({ sub: 'R1', role: 'reviewer', scope: 'reviewer_portal' });
    const adminToken = signToken({ sub: '100001', role: 'admin', permissions: ['roles.manage'] });

    expect((await fetch(`${baseUrl}/api/v1/roles/me`, { headers: { Authorization: revToken } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/roles`, { headers: { Authorization: adminToken } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/roles/audit`, { headers: { Authorization: adminToken } })).status).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/roles/teacher`, {
          method: 'PUT',
          headers: { Authorization: adminToken, Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            displayName: 'Pengajar',
            description: 'Desc',
            canAccessStaffPortal: true,
            permissions: ['courses.view'],
          }),
        })
      ).status
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/roles/teacher/preset`, {
          method: 'POST',
          headers: { Authorization: adminToken, Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json' },
          body: JSON.stringify({ presetKey: 'teacher_default' }),
        })
      ).status
    ).toBe(200);
  } finally {
    await new Promise((r) => srv.close(r));
    Object.assign(env, { SMTP_HOST: prev.host, SMTP_USER: prev.user, SMTP_PASSWORD: prev.pass });
  }
});
