'use strict';

// Consolidated material-workflow helpers test suite.

describe('material-workflow helpers (part 1)', () => {
  // Material workflow helper tests: review mail deliverability, review routes, and upload magic-byte checks.
  const fs = require('node:fs');
  const http = require('node:http');
  const os = require('node:os');
  const path = require('node:path');
  const express = require('express');

  const REVIEWER_TEST_EMAIL = 'rev@denso.co.id';
  const REVIEW_TEST_URL = 'http://localhost/review/1';

  async function invokeHttp(app, method, urlPath, body, headers = {}) {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const port = server.address().port;
      const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
        method,
        headers: {
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      let parsed = text;
      try {
        parsed = JSON.parse(text);
      } catch {}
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
        createTransport: jest.fn(() => ({ verify: verifyMock, sendMail: sendMailMock })),
      }));
      jest.doMock('../../src/config/env', () => ({
        SMTP_HOST: 'smtp.denso.local',
        SMTP_PORT: 587,
        SMTP_SECURE: 'false',
        SMTP_USER: 'mailer@denso.co.id',
        SMTP_PASSWORD: 'secret-smtp-password',
        SMTP_FROM: 'noreply@denso.co.id',
      }));

      const { validateEmailDeliverability, sendReviewInvitation } = require('../../src/services/mail/review-mail');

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
        to: REVIEWER_TEST_EMAIL,
        reviewerName: 'Rev',
        materialTitle: 'Mat',
        courseTitle: 'Course',
        reviewUrl: REVIEW_TEST_URL,
        expiresAt: new Date(),
        throwOnFailure: false,
      });
      expect(noThrow.delivered).toBe(false);

      resolveMxMock.mockResolvedValueOnce([{ exchange: 'mx.denso.co.id', priority: 10 }]);
      verifyMock.mockResolvedValueOnce(true);
      sendMailMock.mockResolvedValueOnce({
        accepted: [REVIEWER_TEST_EMAIL],
        rejected: [],
        messageId: 'msg-1',
        response: '250 OK',
      });
      const sent = await sendReviewInvitation({
        to: REVIEWER_TEST_EMAIL,
        reviewerName: 'Rev',
        materialTitle: 'Mat <1>',
        courseTitle: 'Course',
        reviewUrl: REVIEW_TEST_URL,
        expiresAt: new Date(),
      });
      expect(sent.delivered).toBe(true);
      expect(sent.status).toBe('accepted');

      resolveMxMock.mockResolvedValueOnce([{ exchange: 'mx.denso.co.id', priority: 10 }]);
      verifyMock.mockResolvedValueOnce(true);
      sendMailMock.mockResolvedValueOnce({
        accepted: [],
        rejected: [REVIEWER_TEST_EMAIL],
        response: '550 User unknown',
      });
      const rejectedReport = await sendReviewInvitation({
        to: REVIEWER_TEST_EMAIL,
        reviewerName: 'Rev',
        materialTitle: 'Mat',
        courseTitle: 'Course',
        reviewUrl: REVIEW_TEST_URL,
        expiresAt: new Date(),
        throwOnFailure: false,
      });
      expect(rejectedReport.status).toBe('rejected');
    });

    // Review routes send invitations, consume short links, list/decide submissions, and serve files.
    test('review routes cover send-review, consume link, and edge cases', async () => {
      jest.resetModules();
      const sendReviewInvitationMock = jest.fn(async () => ({ delivered: true }));
      const sendStoredFileMock = jest.fn((res) => res.status(200).send('PDF-BYTES'));

      jest.doMock('../../src/middleware/auth', () => ({
        authenticate: (req, _res, next) => {
          req.user = { sub: 'REV01', role: req.headers['x-role'] || 'reviewer' };
          next();
        },
        requirePermission: () => (_req, _res, next) => next(),
      }));
      jest.doMock('../../src/config/env', () => ({
        REVIEW_PORTAL_URL: 'http://127.0.0.1:5173',
        JWT_SECRET: 'test-jwt-secret-must-be-long-enough-1234',
        JWT_ISSUER: 'denso-lms',
        JWT_AUDIENCE: 'denso-lms-clients',
      }));
      jest.doMock('../../src/services/mail/review-mail', () => ({
        sendReviewInvitation: sendReviewInvitationMock,
      }));
      jest.doMock('../../src/routes/material-workflow/helpers', () => ({
        sendStoredFile: sendStoredFileMock,
      }));

      class MockTx {
        async begin() {}
        async commit() {}
        async rollback() {}
      }
      class MockReq {
        input() {
          return this;
        }
        async query(q) {
          if (q.includes('CROSS JOIN dbo.employee_accounts ea')) {
            return {
              recordset: [
                {
                  submission_id: 5,
                  title: 'Safety PDF',
                  status: 'pending_admin',
                  employee_npk: 'REV01',
                  fullname: 'Reviewer One',
                  email: REVIEWER_TEST_EMAIL,
                  course_title: 'Basic Safety',
                },
              ],
            };
          }
          if (q.includes('OUTPUT INSERTED.reviewer_npk')) {
            return { recordset: [{ reviewer_npk: 'REV01' }] };
          }
          if (q.includes('SELECT employee_npk,fullname,role,status')) {
            return {
              recordset: [{ employee_npk: 'REV01', fullname: 'Reviewer One', role: 'reviewer', status: 'active' }],
            };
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
          Request: MockReq,
        },
        pool: { request: () => new MockReq() },
      }));

      const { registerReviewRoutes } = require('../../src/routes/material-workflow/review');
      const app = express();
      app.use(express.json());
      const router = express.Router();
      registerReviewRoutes(router);
      app.use('/', router);

      const sent = await invokeHttp(app, 'POST', '/submissions/5/send-review', { reviewerEmail: REVIEWER_TEST_EMAIL });
      expect(sent.status).toBe(200);
      expect(sent.body.sent).toBe(true);

      sendReviewInvitationMock.mockRejectedValueOnce(new Error('SMTP down'));
      const failedSend = await invokeHttp(app, 'POST', '/submissions/5/send-review', {
        reviewerEmail: REVIEWER_TEST_EMAIL,
      });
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

      const badDec = await invokeHttp(app, 'POST', '/reviewer/submissions/5/decision', {
        decision: 'rejected',
        comment: 'no',
      });
      expect(badDec.status).toBe(400);

      const okDec = await invokeHttp(app, 'POST', '/reviewer/submissions/5/decision', {
        decision: 'approved',
        comment: 'Bagus',
      });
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
        ['m.exe', Buffer.from('MZ\x90\x00'), false],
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
});

describe('material-workflow helpers (part 2)', () => {
  // Material workflow helper tests: student-auth service, user job handler, and published material routes.
  const express = require('express');
  const http = require('node:http');
  const bcrypt = require('bcryptjs');

  async function invokeHttp(app, method, urlPath, headers = {}) {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const port = server.address().port;
      const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, { method, headers });
      const text = await res.text();
      let parsed = text;
      try {
        parsed = JSON.parse(text);
      } catch {}
      return { status: res.status, body: parsed };
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }

  // Service and route units for student auth, user jobs, and published materials.
  describe('services/student-auth, services/user-job-handler, and edge cases', () => {
    afterEach(() => {
      jest.restoreAllMocks();
      jest.resetModules();
    });

    // Student auth covers login, session checks, CRUD, NPK collision, delete FK history, and promotion transaction.
    test('student-auth handles authenticate, session checks, and edge cases', async () => {
      jest.resetModules();
      const validHash = bcrypt.hashSync('StuPass123!', 4);
      const existingSelect = [
        {
          student_id: 7,
          npk: 'STU01',
          department: 'IT',
          position_name: 'Staff',
          phone_number: '081',
          birth_date: null,
          birth_place: null,
          plant: 'Fajar',
          avatar_path: null,
        },
      ];
      let deleteErr = null;
      let promoteRow = [{ student_id: 7, account_type: 'student' }];

      const mockConn = {
        beginTransaction: jest.fn(async () => {}),
        commit: jest.fn(async () => {}),
        rollback: jest.fn(async () => {}),
        release: jest.fn(),
        execute: jest.fn(async (q) => {
          if (q.includes('FOR UPDATE')) return [promoteRow];
          return [{ affectedRows: 1 }];
        }),
      };

      const mockMysqlPool = {
        execute: jest.fn(async (q, params) => {
          if (q.includes("account_type='student' AND (npk=? OR email=?)")) {
            return [
              [
                {
                  student_id: 7,
                  npk: 'STU01',
                  fullname: 'Student Satu',
                  email: 's1@denso.co.id',
                  password_hash: validHash,
                  status: 'active',
                },
              ],
            ];
          }
          if (q.includes('SELECT 1 FROM student_accounts')) {
            return [[{ 1: 1 }]];
          }
          if (q.includes('SELECT npk,fullname,email FROM student_accounts')) {
            return [[{ npk: 'STU01', fullname: 'Student Satu', email: 's1@denso.co.id' }]];
          }
          if (q.includes('SELECT npk,fullname FROM student_accounts')) {
            return [[{ npk: 'STU01', fullname: 'Student Satu' }]];
          }
          if (q.includes("WHERE npk=? AND account_type='student' LIMIT 1") && q.includes('department')) {
            return [existingSelect];
          }
          if (q.includes('SELECT student_id FROM student_accounts WHERE npk=?')) {
            return params[0] === 'COLLIDE' ? [[{ student_id: 99 }]] : [[]];
          }
          if (q.includes('DELETE FROM student_accounts')) {
            if (deleteErr) throw deleteErr;
            return [{ affectedRows: 1 }];
          }
          return [{ affectedRows: 1 }];
        }),
        query: jest.fn(async (q) => {
          if (q.includes('FROM activity_logs')) return [[{ activity_id: 1, employee_npk: 'STU01' }]];
          return [[{ npk: 'STU01', fullname: 'Student Satu', email: 's1@denso.co.id' }]];
        }),
        getConnection: jest.fn(async () => mockConn),
      };

      jest.doMock('mysql2/promise', () => ({
        createPool: jest.fn(() => mockMysqlPool),
      }));
      jest.doMock('../../src/config/env', () => ({
        NODE_ENV: 'test',
        STUDENT_AUTH_ENABLED: 'true',
        STUDENT_DB_HOST: '127.0.0.1',
        STUDENT_DB_PORT: 3306,
        STUDENT_DB_NAME: 'dls_student',
        STUDENT_DB_USER: 'root',
        STUDENT_DB_PASSWORD: 'secret',
      }));

      const sa = require('../../src/services/student-auth');
      const authUser = await sa.authenticateStudent('STU01', 'StuPass123!');
      expect(authUser.student_id).toBe(7);
      expect(await sa.authenticateStudent('STU01', 'Wrong')).toBeNull();

      expect(await sa.isStudentSessionActive({ studentId: 7, npk: 'STU01' })).toBe(true);
      expect(
        await sa.isStudentSessionActive({ studentId: 7, npk: 'STU01', mode: 'teacher_student', sourceRole: 'teacher' })
      ).toBe(true);
      expect(await sa.isStudentSessionActive({ studentId: 7, npk: 'STU01', mode: 'bad', sourceRole: 'admin' })).toBe(
        false
      );

      expect(await sa.studentHasCourseAccess(7, 'C01')).toBe(true);
      expect(await sa.studentHasSessionAccess(7, 'C01', 'S01')).toBe(true);
      expect((await sa.getStudentIdentity(7)).npk).toBe('STU01');
      expect(await sa.listStudentActivityLogs(10)).toHaveLength(1);
      expect(await sa.listActiveStudentRecipients(10)).toHaveLength(1);
      await expect(sa.getActiveStudentRecipient('STU01')).resolves.toBeTruthy();

      await expect(
        sa.updateStudentAccount('STU01', { newNpk: 'COLLIDE', fullname: 'X', email: 'x@d.id', status: 'active' })
      ).rejects.toMatchObject({ code: 'NPK_EXISTS' });
      const upd = await sa.updateStudentAccount('STU01', {
        newNpk: 'STU02',
        fullname: 'Baru',
        email: 'b@d.id',
        status: 'active',
      });
      expect(upd.npk).toBe('STU02');

      expect(await sa.deactivateStudentAccount('STU01')).toBe(true);
      deleteErr = Object.assign(new Error('FK'), { errno: 1451 });
      await expect(sa.deleteStudentAccount('STU01')).rejects.toMatchObject({ code: 'USER_HAS_HISTORY' });

      expect(
        await sa.promoteStudentAccountToTeacherShadow('STU01', {
          fullname: 'X',
          email: 'x@d.id',
          passwordHash: 'h',
          status: 'active',
        })
      ).toBe(true);
      promoteRow = [];
      expect(
        await sa.promoteStudentAccountToTeacherShadow('STU01', {
          fullname: 'X',
          email: 'x@d.id',
          passwordHash: 'h',
          status: 'active',
        })
      ).toBe(false);
    });

    // User job handler runs email, delete fallback, reviewer transfer, and upsert branches with mocked DB.
    test('user-job-handler executes email and edge cases', async () => {
      jest.resetModules();
      const handlers = {};
      const transferMock = jest.fn(async () => {});
      const sendCredsMock = jest.fn(async () => {});
      const studentState = {
        status: 'active',
        hasPassword: true,
        fullname: 'Stu',
        email: 's@denso.co.id',
        role: 'student',
      };
      const employeeRows = [{ employee_npk: 'REV01', role: 'reviewer', status: 'active', password_hash: 'oldhash' }];
      const pendingReviews = [{ has_pending: 1 }];
      let deleteEmployeeErr = null;

      class MockTx {
        async begin() {}
        async commit() {}
        async rollback() {}
      }
      class MockReq {
        input() {
          return this;
        }
        async query(q) {
          if (q.includes('SELECT TOP 1 1 AS has_pending')) return { recordset: pendingReviews };
          if (q.includes('SELECT role,status FROM dbo.employee_accounts')) return { recordset: employeeRows };
          if (q.includes('SELECT employee_npk,role,status,password_hash')) return { recordset: employeeRows };
          if (q.includes('SELECT COUNT(*) AS total')) return { recordset: [{ total: 1 }] };
          if (q.includes('DELETE FROM dbo.employee_accounts')) {
            if (deleteEmployeeErr) throw deleteEmployeeErr;
            return { rowsAffected: [1] };
          }
          return { recordset: [], rowsAffected: [1] };
        }
      }

      jest.doMock('../../src/config/database', () => ({
        sql: {
          ISOLATION_LEVEL: { READ_COMMITTED: 1 },
          Transaction: MockTx,
          Request: MockReq,
          VarChar: () => 'V',
          NVarChar: () => 'NV',
          Bit: 'B',
        },
        pool: { request: () => new MockReq() },
      }));
      jest.doMock('../../src/services/review-transfer', () => ({ transferReviewerTasks: transferMock }));
      jest.doMock('../../src/services/mail/account-mail', () => ({ sendAccountCredentials: sendCredsMock }));
      jest.doMock('../../src/services/student-auth', () => ({
        createStudentAccount: jest.fn(async () => {}),
        updateStudentAccount: jest.fn(async () => ({ npk: 'STU01' })),
        getStudentAccountState: jest.fn(async () => studentState),
        deactivateStudentAccount: jest.fn(async () => true),
        deleteStudentAccount: jest.fn(async () => {
          throw Object.assign(new Error('FK'), { code: 'USER_HAS_HISTORY' });
        }),
      }));

      const { registerUserJobHandler } = require('../../src/services/jobs/user-job-handler');
      registerUserJobHandler((name, fn) => {
        handlers[name] = fn;
      });
      const run = handlers.users;

      // Email validation & student email reset
      await expect(
        run({ action: 'email', npk: 'S1', role: 'student', password: 'short' }, { ownerNpk: 'ADM01' })
      ).rejects.toThrow('12 karakter');
      const emRes = await run(
        { action: 'email', npk: 'STU01', role: 'student', password: 'Password123456' },
        { ownerNpk: 'ADM01' }
      );
      expect(emRes).toContain('terkirim');

      // Delete student falls back to deactivate on history FK
      const stuDel = await run({ action: 'delete', npk: 'STU01', role: 'student' }, { ownerNpk: 'ADM01' });
      expect(stuDel).toContain('riwayat');

      // Delete reviewer transfers tasks when targetReviewerNpk provided, then FK 547 falls back to deactivate
      deleteEmployeeErr = Object.assign(new Error('FK'), { number: 547 });
      const revDel = await run(
        { action: 'delete', npk: 'REV01', role: 'reviewer', targetReviewerNpk: 'REV02' },
        { ownerNpk: 'ADM01' }
      );
      expect(transferMock).toHaveBeenCalled();
      expect(revDel).toContain('riwayat');

      // Upsert self protection & student upsert
      await expect(
        run({ action: 'upsert', npk: 'ADM01', role: 'teacher', status: 'inactive' }, { ownerNpk: 'ADM01' })
      ).rejects.toThrow('sedang digunakan');
      const upRes = await run(
        {
          action: 'upsert',
          npk: 'STU01',
          fullname: 'Stu',
          email: 's@denso.co.id',
          role: 'student',
          status: 'active',
          sendEmail: false,
        },
        { ownerNpk: 'ADM01' }
      );
      expect(upRes).toBe('Akun berhasil disimpan.');
    });

    // Published routes enforce teacher ownership on DELETE and gate file access by role for draft materials.
    test('material-workflow/published handles DELETE published material', async () => {
      jest.resetModules();
      const deleteStudentMaterialMock = jest.fn(async () => {});
      const sendStoredFileMock = jest.fn((res) => res.status(200).send('FILE-OK'));
      const hasAccess = true;

      class MockTx {
        async begin() {}
        async commit() {}
        async rollback() {}
      }
      class MockReq {
        input() {
          return this;
        }
        async query(q) {
          if (q.includes('m.material_id, m.title, m.file_path')) {
            return {
              recordset: [
                {
                  material_id: 12,
                  title: 'SOP Safety',
                  file_path: '',
                  session_id: 2,
                  course_id: 1,
                  course_created_by: 'ADM01',
                  assigned_trainer_npk: 'TCH01',
                  sub_file_path: '',
                },
              ],
            };
          }
          if (q.includes('SELECT m.file_path,c.course_code')) {
            return {
              recordset: [
                {
                  file_path: 'uploads/12.pdf',
                  course_code: 'C01',
                  created_by: 'ADM01',
                  assigned_trainer_npk: 'TCH01',
                  review_status: 'draft',
                },
              ],
            };
          }
          return { recordset: [] };
        }
      }

      jest.doMock('../../src/middleware/auth', () => ({
        authenticate: (req, _res, next) => {
          req.user = {
            sub: req.headers['x-sub'] || 'ADM01',
            role: req.headers['x-role'] || 'admin',
            student_id: Number(req.headers['x-sid'] || 0),
            mode: req.headers['x-mode'] || '',
            source_role: req.headers['x-srole'] || '',
          };
          next();
        },
        requirePermission: () => (_req, _res, next) => next(),
        allowRoles: () => (_req, _res, next) => next(),
        requestHasPermission: jest.fn(async () => true),
      }));
      jest.doMock('../../src/services/student-sync', () => ({ deleteStudentMaterial: deleteStudentMaterialMock }));
      jest.doMock('../../src/services/student-auth', () => ({
        studentHasCourseAccess: jest.fn(async () => hasAccess),
      }));
      jest.doMock('../../src/routes/material-workflow/helpers', () => ({
        fileOnDisk: () => null,
        sendStoredFile: sendStoredFileMock,
      }));
      jest.doMock('../../src/config/database', () => ({
        sql: {
          BigInt: 'BigInt',
          VarChar: () => 'VarChar',
          NVarChar: () => 'NVarChar',
          Transaction: MockTx,
          Request: MockReq,
        },
        pool: { request: () => new MockReq() },
      }));

      const { registerPublishedRoutes } = require('../../src/routes/material-workflow/published');
      const app = express();
      const router = express.Router();
      registerPublishedRoutes(router);
      app.use('/', router);

      const badTeacherDel = await invokeHttp(app, 'DELETE', '/published/12', { 'x-role': 'teacher', 'x-sub': 'OTHER' });
      expect(badTeacherDel.status).toBe(403);

      const okDel = await invokeHttp(app, 'DELETE', '/published/12');
      expect(okDel.status).toBe(200);
      expect(deleteStudentMaterialMock).toHaveBeenCalledWith(12);

      const stuDraft404 = await invokeHttp(app, 'GET', '/published/12/file', { 'x-role': 'student', 'x-sid': '7' });
      expect(stuDraft404.status).toBe(404);

      const tchDraft403 = await invokeHttp(app, 'GET', '/published/12/file', { 'x-role': 'teacher', 'x-sub': 'OTHER' });
      expect(tchDraft403.status).toBe(403);

      const admOk = await invokeHttp(app, 'GET', '/published/12/file');
      expect(admOk.status).toBe(200);
    });
  });
});

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

describe('material-workflow helpers (100% target)', () => {
  beforeEach(() => {
    jest.dontMock('../../src/routes/material-workflow/helpers');
    jest.dontMock('../../src/config/env');
    jest.dontMock('../../src/middleware/material-upload');
    jest.dontMock('../../src/services/media/image-converter');
    jest.dontMock('../../src/services/security/malware-scan');
    jest.dontMock('../../src/services/media/object-storage');
    jest.resetModules();
  });
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
  });

  function setup({ sigOk = true, scanClean = true, webp = null, uploadDir } = {}) {
    const dir = uploadDir || fs.mkdtempSync(path.join(os.tmpdir(), 'dls-mw-'));
    const hasExpectedFileSignature = jest.fn(async () => sigOk);
    const scanFileForMalware = jest.fn(async () => (scanClean ? { clean: true } : { clean: false, virus: 'EICAR' }));
    const convertDiskImageToWebP = jest.fn(async () => webp);
    const putObjectFromFile = jest.fn(async () => {});

    jest.doMock('../../src/config/env', () => ({
      FRONTEND_ORIGIN: 'http://127.0.0.1:5173',
      STUDENT_APP_URL: 'http://localhost:8000',
    }));
    jest.doMock('../../src/middleware/material-upload', () => ({
      uploadDirectory: dir,
      hasExpectedFileSignature,
    }));
    jest.doMock('../../src/services/media/image-converter', () => ({ convertDiskImageToWebP }));
    jest.doMock('../../src/services/security/malware-scan', () => ({ scanFileForMalware }));
    jest.doMock('../../src/services/media/object-storage', () => ({ putObjectFromFile }));

    return {
      helpers: require('../../src/routes/material-workflow/helpers'),
      dir,
      hasExpectedFileSignature,
      scanFileForMalware,
      convertDiskImageToWebP,
      putObjectFromFile,
    };
  }

  function makeRes() {
    const headers = {};
    const res = {
      statusCode: 200,
      body: null,
      headers,
      status(code) {
        res.statusCode = code;
        return res;
      },
      json(data) {
        res.body = data;
        return res;
      },
      setHeader(k, v) {
        headers[k] = v;
      },
      removeHeader(k) {
        delete headers[k];
      },
      type(t) {
        headers['Content-Type'] = t;
        return res;
      },
      sendFile(p) {
        res.sentFile = p;
        return res;
      },
    };
    return res;
  }

  test('covers isYouTubeUrl, fileOnDisk, validateTextOrLinkMaterial, and buildAllowedFrameAncestors', () => {
    const origExtra = process.env.CORS_EXTRA_ORIGINS;
    process.env.CORS_EXTRA_ORIGINS = 'https://portal.example,invalid-url';
    const { helpers, dir } = setup();
    try {
      expect(helpers.isYouTubeUrl('https://www.youtube.com/watch?v=123')).toBe(true);
      expect(helpers.isYouTubeUrl('http://youtu.be/123')).toBe(false);
      expect(helpers.isYouTubeUrl('not-a-url')).toBe(false);

      expect(helpers.fileOnDisk('../secret.pdf')).toBeNull();
      expect(helpers.fileOnDisk('doc.pdf')).toBe(path.join(dir, 'doc.pdf'));

      expect(helpers.validateTextOrLinkMaterial('text', '   ', null).status).toBe(400);
      expect(helpers.validateTextOrLinkMaterial('text', 'Isi materi', null)).toBeNull();
      expect(helpers.validateTextOrLinkMaterial('link', 'http://insecure.test', null).status).toBe(400);
      expect(helpers.validateTextOrLinkMaterial('link', 'https://valid.test/page', null)).toBeNull();

      const csp = helpers.buildAllowedFrameAncestors();
      expect(csp).toContain('http://localhost:5173');
      expect(csp).toContain('http://127.0.0.1:8000');
      expect(csp).toContain('https://portal.example');
    } finally {
      if (origExtra === undefined) delete process.env.CORS_EXTRA_ORIGINS;
      else process.env.CORS_EXTRA_ORIGINS = origExtra;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('covers processUploadedSubmissionFile (invalid magic byte, malware, WebP conversion, S3 upload)', async () => {
    // Invalid signature -> 415.
    let ctx = setup({ sigOk: false });
    const f1 = path.join(ctx.dir, 'bad.pdf');
    fs.writeFileSync(f1, 'not-pdf');
    expect(
      (await ctx.helpers.processUploadedSubmissionFile({ file: { path: f1, filename: 'bad.pdf' } }, 'pdf')).status
    ).toBe(415);
    fs.rmSync(ctx.dir, { recursive: true, force: true });

    // Malware detected -> 422.
    jest.resetModules();
    ctx = setup({ sigOk: true, scanClean: false });
    const f2 = path.join(ctx.dir, 'eicar.pdf');
    fs.writeFileSync(f2, '%PDF-');
    expect(
      (await ctx.helpers.processUploadedSubmissionFile({ file: { path: f2, filename: 'eicar.pdf' } }, 'pdf')).status
    ).toBe(422);
    fs.rmSync(ctx.dir, { recursive: true, force: true });

    // Image converted to WebP and uploaded to S3.
    jest.resetModules();
    ctx = setup({
      sigOk: true,
      scanClean: true,
      webp: { filePath: '/tmp/out.webp', filename: 'out.webp', mimeType: 'image/webp', size: 123 },
    });
    const req = { file: { path: path.join(ctx.dir, 'a.png'), filename: 'a.png', mimetype: 'image/png', size: 456 } };
    expect(await ctx.helpers.processUploadedSubmissionFile(req, 'image')).toBeNull();
    expect(req.file.filename).toBe('out.webp');
    expect(ctx.putObjectFromFile).toHaveBeenCalledWith('materials/out.webp', '/tmp/out.webp', 'image/webp');
    fs.rmSync(ctx.dir, { recursive: true, force: true });
  });

  test('covers sendStoredFile (404 missing, inline PDF, attachment docx) and prepareSubmissionRequest', async () => {
    const ctx = setup({ sigOk: true, scanClean: true });
    try {
      const pdfFile = path.join(ctx.dir, 'guide.pdf');
      const docxFile = path.join(ctx.dir, 'sop.docx');
      fs.writeFileSync(pdfFile, '%PDF-1.4');
      fs.writeFileSync(docxFile, 'pk');

      // Missing traversal / nonexistent.
      let res = makeRes();
      await ctx.helpers.sendStoredFile(res, { file_path: '../evil.pdf' });
      expect(res.statusCode).toBe(404);

      res = makeRes();
      await ctx.helpers.sendStoredFile(res, { file_path: 'missing.pdf' });
      expect(res.statusCode).toBe(404);

      // Inline PDF.
      res = makeRes();
      await ctx.helpers.sendStoredFile(res, { file_path: 'guide.pdf' });
      expect(res.headers['Content-Disposition']).toContain('inline');
      expect(res.sentFile).toBe(pdfFile);

      // Attachment DOCX.
      res = makeRes();
      await ctx.helpers.sendStoredFile(res, { file_path: 'sop.docx' });
      expect(res.headers['Content-Disposition']).toContain('attachment');

      // prepareSubmissionRequest invalid input, valid upload, upload error, text error, and caught exception.
      res = makeRes();
      const next = jest.fn();
      expect(await ctx.helpers.prepareSubmissionRequest({ body: {} }, res, next, 'bad')).toBeNull();
      expect(res.statusCode).toBe(400);

      res = makeRes();
      const ok = await ctx.helpers.prepareSubmissionRequest(
        {
          body: { title: 'SOP K3', type: 'pdf' },
          file: { path: pdfFile, filename: 'guide.pdf', mimetype: 'application/pdf' },
        },
        res,
        next,
        '5'
      );
      expect(ok).toMatchObject({ id: 5, extension: '.pdf' });

      res = makeRes();
      expect(
        await ctx.helpers.prepareSubmissionRequest(
          { body: { title: 'Kosong', type: 'text', content: '' } },
          res,
          next,
          '5'
        )
      ).toBeNull();
      expect(res.statusCode).toBe(400);

      ctx.hasExpectedFileSignature.mockResolvedValueOnce(false);
      res = makeRes();
      expect(
        await ctx.helpers.prepareSubmissionRequest(
          { body: { title: 'Bad', type: 'pdf' }, file: { path: pdfFile, filename: 'guide.pdf' } },
          res,
          next,
          '5'
        )
      ).toBeNull();
      expect(res.statusCode).toBe(415);

      ctx.hasExpectedFileSignature.mockRejectedValueOnce(new Error('disk io'));
      res = makeRes();
      expect(
        await ctx.helpers.prepareSubmissionRequest(
          { body: { title: 'Err', type: 'pdf' }, file: { path: pdfFile, filename: 'guide.pdf' } },
          res,
          next,
          '5'
        )
      ).toBeNull();
      expect(next).toHaveBeenCalledWith(expect.any(Error));
    } finally {
      fs.rmSync(ctx.dir, { recursive: true, force: true });
    }
  });
});
