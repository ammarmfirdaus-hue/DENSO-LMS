// Material workflow helper tests: review mail deliverability, review routes, and upload magic-byte checks.
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const dns = require('node:dns');
const nodemailer = require('nodemailer');

async function invokeHttp(app, method, urlPath, body, headers = {}) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let parsed = text;
    try { parsed = JSON.parse(text); } catch {}
    return { status: res.status, body: parsed };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// Review mail, review routes, and file signature validation units.
describe('review-mail, review routes, and material-upload magic bytes', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetModules();
  });

  // Email validation flags bad syntax and missing MX; invitations report delivered/rejected SMTP states.
test('validateEmailDeliverability and sendReviewInvitation handle', async () => {
    jest.resetModules();
    const resolveMxMock = jest.fn();
    const verifyMock = jest.fn();
    const sendMailMock = jest.fn();

    jest.doMock('node:dns', () => ({ promises: { resolveMx: resolveMxMock } }));
    jest.doMock('nodemailer', () => ({
      createTransport: jest.fn(() => ({ verify: verifyMock, sendMail: sendMailMock }))
    }));
    jest.doMock('../../src/config/env', () => ({
      SMTP_HOST: 'smtp.denso.local',
      SMTP_PORT: 587,
      SMTP_SECURE: 'false',
      SMTP_USER: 'mailer@denso.co.id',
      SMTP_PASSWORD: 'secret-smtp-password',
      SMTP_FROM: 'noreply@denso.co.id'
    }));

    const {
      validateEmailDeliverability,
      sendReviewInvitation
    } = require('../../src/services/review-mail');

    const badSyntax = await validateEmailDeliverability('not-an-email');
    expect(badSyntax.status).toBe('syntax_invalid');

    const reserved = await validateEmailDeliverability('rev@example.com');
    expect(reserved.status).toBe('mx_invalid');

    resolveMxMock.mockResolvedValueOnce([]);
    const emptyMx = await validateEmailDeliverability('rev@nodns.co.id');
    expect(emptyMx.status).toBe('mx_invalid');

    resolveMxMock.mockRejectedValueOnce(new Error('ENOTFOUND'));
    const dnsErr = await validateEmailDeliverability('rev@broken.co.id');
    expect(dnsErr.status).toBe('mx_invalid');

    resolveMxMock.mockResolvedValueOnce([{ exchange: 'mx.denso.co.id', priority: 10 }]);
    verifyMock.mockRejectedValueOnce(new Error('SMTP Auth Failed'));
    const noThrow = await sendReviewInvitation({
      to: 'rev@denso.co.id',
      reviewerName: 'Rev',
      materialTitle: 'Mat',
      courseTitle: 'Course',
      reviewUrl: 'http://localhost/review/1',
      expiresAt: new Date(),
      throwOnFailure: false
    });
    expect(noThrow.delivered).toBe(false);

    resolveMxMock.mockResolvedValueOnce([{ exchange: 'mx.denso.co.id', priority: 10 }]);
    verifyMock.mockResolvedValueOnce(true);
    sendMailMock.mockResolvedValueOnce({
      accepted: ['rev@denso.co.id'],
      rejected: [],
      messageId: 'msg-1',
      response: '250 OK'
    });
    const sent = await sendReviewInvitation({
      to: 'rev@denso.co.id',
      reviewerName: 'Rev',
      materialTitle: 'Mat <1>',
      courseTitle: 'Course',
      reviewUrl: 'http://localhost/review/1',
      expiresAt: new Date()
    });
    expect(sent.delivered).toBe(true);
    expect(sent.status).toBe('accepted');

    resolveMxMock.mockResolvedValueOnce([{ exchange: 'mx.denso.co.id', priority: 10 }]);
    verifyMock.mockResolvedValueOnce(true);
    sendMailMock.mockResolvedValueOnce({
      accepted: [],
      rejected: ['rev@denso.co.id'],
      response: '550 User unknown'
    });
    const rejectedReport = await sendReviewInvitation({
      to: 'rev@denso.co.id',
      reviewerName: 'Rev',
      materialTitle: 'Mat',
      courseTitle: 'Course',
      reviewUrl: 'http://localhost/review/1',
      expiresAt: new Date(),
      throwOnFailure: false
    });
    expect(rejectedReport.status).toBe('rejected');
  });

  // Review routes send invitations, consume short links, list/decide submissions, and serve files.
test('review routes cover send-review, consume link, and edge cases', async () => {
    jest.resetModules();
    const sendReviewInvitationMock = jest.fn(async () => ({ delivered: true }));
    const sendStoredFileMock = jest.fn((res) => res.status(200).send('PDF-BYTES'));
    const queries = [];

    jest.doMock('../../src/middleware/auth', () => ({
      authenticate: (req, _res, next) => {
        req.user = { sub: 'REV01', role: req.headers['x-role'] || 'reviewer' };
        next();
      },
      requirePermission: () => (_req, _res, next) => next()
    }));
    jest.doMock('../../src/config/env', () => ({
      REVIEW_PORTAL_URL: 'http://127.0.0.1:5173',
      JWT_SECRET: 'test-jwt-secret-must-be-long-enough-1234',
      JWT_ISSUER: 'denso-lms',
      JWT_AUDIENCE: 'denso-lms-clients'
    }));
    jest.doMock('../../src/services/review-mail', () => ({
      sendReviewInvitation: sendReviewInvitationMock
    }));
    jest.doMock('../../src/routes/material-workflow/helpers', () => ({
      sendStoredFile: sendStoredFileMock
    }));

    class MockTx {
      async begin() {}
      async commit() {}
      async rollback() {}
    }
    class MockReq {
      input() { return this; }
      async query(q) {
        queries.push(q);
        if (q.includes('CROSS JOIN dbo.employee_accounts ea')) {
          return {
            recordset: [{
              submission_id: 5,
              title: 'Safety PDF',
              status: 'pending_admin',
              employee_npk: 'REV01',
              fullname: 'Reviewer One',
              email: 'rev@denso.co.id',
              course_title: 'Basic Safety'
            }]
          };
        }
        if (q.includes('OUTPUT INSERTED.reviewer_npk')) {
          return { recordset: [{ reviewer_npk: 'REV01' }] };
        }
        if (q.includes('SELECT employee_npk,fullname,role,status')) {
          return { recordset: [{ employee_npk: 'REV01', fullname: 'Reviewer One', role: 'reviewer', status: 'active' }] };
        }
        if (q.includes('SELECT ms.submission_id,ms.title') && q.includes('file_path')) {
          return { recordset: [{ submission_id: 5, title: 'Safety PDF', file_path: 'uploads/5.pdf' }] };
        }
        if (q.includes('SELECT ms.submission_id,ms.title')) {
          return { recordset: [{ submission_id: 5, title: 'Safety PDF', status: 'pending_review' }] };
        }
        if (q.includes('SELECT file_path FROM dbo.material_submissions')) {
          return { recordset: [{ file_path: 'uploads/5.pdf' }] };
        }
        if (q.includes('SELECT @@ROWCOUNT AS affected')) {
          return { recordset: [{ affected: 1 }] };
        }
        return { recordset: [] };
      }
    }

    jest.doMock('../../src/config/database', () => ({
      sql: {
        BigInt: 'BigInt',
        VarChar: () => 'VarChar',
        NVarChar: () => 'NVarChar',
        Char: () => 'Char',
        DateTime2: 'DateTime2',
        Bit: 'Bit',
        Transaction: MockTx,
        Request: MockReq
      },
      pool: { request: () => new MockReq() }
    }));

    const { registerReviewRoutes } = require('../../src/routes/material-workflow/review');
    const app = express();
    app.use(express.json());
    const router = express.Router();
    registerReviewRoutes(router);
    app.use('/', router);

    const sent = await invokeHttp(app, 'POST', '/submissions/5/send-review', { reviewerEmail: 'rev@denso.co.id' });
    expect(sent.status).toBe(200);
    expect(sent.body.sent).toBe(true);

    sendReviewInvitationMock.mockRejectedValueOnce(new Error('SMTP down'));
    const failedSend = await invokeHttp(app, 'POST', '/submissions/5/send-review', { reviewerEmail: 'rev@denso.co.id' });
    expect(failedSend.status).toBe(503);

    const badToken = await invokeHttp(app, 'POST', '/links/short/consume');
    expect(badToken.status).toBe(404);

    const rawTok = 'A'.repeat(45);
    const consumed = await invokeHttp(app, 'POST', `/links/${rawTok}/consume`);
    expect(consumed.status).toBe(200);
    expect(consumed.body.token).toBeTruthy();

    const list = await invokeHttp(app, 'GET', '/reviewer/submissions');
    expect(list.status).toBe(200);
    expect(list.body.submissions).toHaveLength(1);

    const detail = await invokeHttp(app, 'GET', '/reviewer/submissions/5', undefined, { 'x-role': 'admin' });
    expect(detail.status).toBe(200);
    expect(detail.body.submission.fileUrl).toContain('/file');

    const fileRes = await invokeHttp(app, 'GET', '/reviewer/submissions/5/file');
    expect(fileRes.status).toBe(200);

    const badDec = await invokeHttp(app, 'POST', '/reviewer/submissions/5/decision', { decision: 'rejected', comment: 'no' });
    expect(badDec.status).toBe(400);

    const okDec = await invokeHttp(app, 'POST', '/reviewer/submissions/5/decision', { decision: 'approved', comment: 'Bagus' });
    expect(okDec.status).toBe(200);
  });

  // Magic-byte check accepts common document/image/video formats and rejects MZ executables.
test('material-upload verifies leading magic bytes across supported', async () => {
    jest.resetModules();
    const { hasExpectedFileSignature } = require('../../src/middleware/material-upload');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dls-magic-'));

    const samples = [
      ['a.pdf', Buffer.from('%PDF-1.7\n'), true],
      ['b.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), true],
      ['c.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0]), true],
      ['d.gif', Buffer.from('GIF89a......'), true],
      ['e.webp', Buffer.from('RIFF\x00\x00\x00\x00WEBP'), true],
      ['f.mp4', Buffer.from('\x00\x00\x00\x18ftypmp42'), true],
      ['g.webm', Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f]), true],
      ['h.ogg', Buffer.from('OggS\x00\x02'), true],
      ['i.mp3', Buffer.from('ID3\x03\x00'), true],
      ['j.wav', Buffer.from('RIFF\x00\x00\x00\x00WAVE'), true],
      ['k.doc', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), true],
      ['l.docx', Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14]), true],
      ['m.exe', Buffer.from('MZ\x90\x00'), false]
    ];

    try {
      for (const [name, buf, expected] of samples) {
        const p = path.join(tmpDir, name);
        fs.writeFileSync(p, buf);
        const result = await hasExpectedFileSignature(p, path.extname(name));
        expect(result).toBe(expected);
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
