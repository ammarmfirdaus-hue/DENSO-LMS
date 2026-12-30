// Consolidated test suite.
const assert = require('node:assert/strict');
const { test } = require('@jest/globals');
const { getSubmissionEditDecision } = require('../../src/utils/material-workflow-rules');
const { reviewerSchema, reviewerUpdateSchema } = require('../../src/utils/reviewer-rules');
const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const emailService = require('../../src/services/mail/review-mail');

// Consolidated section 1
// Material workflow rules tests: submission edit permission matrix and reviewer validation schemas.

// Edit decisions follow role/status rules: owners may edit rejected items, admins may edit pending/rejected, finals are locked.
test('material edit permissions use the production workflow rules', async () => {
  const cases = [
    [
      'teacher owns rejected submission',
      { userRole: 'teacher', isSubmitter: true, status: 'rejected' },
      { allowed: true },
    ],
    [
      'teacher owns pending admin submission',
      { userRole: 'teacher', isSubmitter: true, status: 'pending_admin' },
      { allowed: false, code: 'CANNOT_EDIT_PENDING_APPROVAL' },
    ],
    [
      'teacher owns pending reviewer submission',
      { userRole: 'teacher', isSubmitter: true, status: 'pending_review' },
      { allowed: false, code: 'CANNOT_EDIT_IN_REVIEW' },
    ],
    [
      'teacher owns approved submission',
      { userRole: 'teacher', isSubmitter: true, status: 'approved' },
      { allowed: false, code: 'CANNOT_EDIT_FINAL' },
    ],
    [
      'teacher owns published submission',
      { userRole: 'teacher', isSubmitter: true, status: 'published' },
      { allowed: false, code: 'CANNOT_EDIT_FINAL' },
    ],
    [
      'teacher tries another submitter material',
      { userRole: 'teacher', isSubmitter: false, status: 'rejected' },
      { allowed: false, code: 'FORBIDDEN' },
    ],
    [
      'admin edits pending admin submission',
      { userRole: 'admin', isSubmitter: false, status: 'pending_admin' },
      { allowed: true },
    ],
    [
      'admin edits rejected submission',
      { userRole: 'admin', isSubmitter: false, status: 'rejected' },
      { allowed: true },
    ],
    [
      'admin cannot edit during review',
      { userRole: 'admin', isSubmitter: false, status: 'pending_review' },
      { allowed: false, code: 'CANNOT_EDIT_IN_REVIEW' },
    ],
    [
      'admin cannot edit final submission',
      { userRole: 'admin', isSubmitter: false, status: 'published' },
      { allowed: false, code: 'CANNOT_EDIT_FINAL' },
    ],
    [
      'unexpected workflow status is denied',
      { userRole: 'teacher', isSubmitter: true, status: 'archived' },
      { allowed: false, code: 'INVALID_STATUS' },
    ],
    [
      'non-editor role is denied',
      { userRole: 'student', isSubmitter: true, status: 'rejected' },
      { allowed: false, code: 'FORBIDDEN' },
    ],
  ];

  for (const [, input, expected] of cases) {
    assert.deepEqual(getSubmissionEditDecision(input), expected);
  }
});

// Reviewer schemas normalize emails, enforce password strength, and reject invalid statuses on update.
test('reviewer creation and update use production validation schemas', async () => {
  await (async () => {
    const parsed = reviewerSchema.safeParse({
      npk: 'REV-001',
      fullname: 'Budi Santoso',
      email: 'BUDI@DENSO.CO.ID',
      password: 'StrongPassword123!',
      department: 'Human Resources',
      position: 'HRD Manager',
    })();
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.email, 'budi@denso.co.id');
    assert.equal(parsed.data.department, 'Human Resources');
    assert.equal(parsed.data.position, 'HRD Manager');
  });

  await (async () => {
    assert.equal(
      reviewerSchema.safeParse({
        npk: 'REV-002',
        fullname: 'Siti Aminah',
        email: 'siti@example.test',
        password: 'short',
      }).success,
      false
    );
    assert.equal(
      reviewerSchema.safeParse({
        npk: 'REV-003',
        fullname: 'Ahmad Dahlan',
        email: 'not-an-email',
        password: 'SecureLongPassword2026!',
      }).success,
      false
    );
  })();

  await (async () => {
    const parsed = reviewerUpdateSchema.safeParse({
      fullname: 'Siti Aminah',
      email: 'SITI@DENSO.CO.ID',
      status: 'inactive',
    });
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.email, 'siti@denso.co.id');
    assert.equal(parsed.data.password, undefined);
    assert.equal(
      reviewerUpdateSchema.safeParse({ fullname: 'Siti Aminah', email: 'siti@denso.co.id', status: 'root' }).success,
      false
    );
  })();
});

// Consolidated section 2
// Material workflow route tests: submission lifecycle, review, publish, and published CRUD with mocked DB.
require('../helpers/security-test-helpers');

let failMail = false;
const origSendReview = emailService.sendReviewInvitation;
emailService.sendReviewInvitation = async () => {
  if (failMail) throw new Error('SMTP fail');
};

for (const mod of [
  '../../src/routes/material-workflow',
  '../../src/routes/material-workflow/review',
  '../../src/routes/material-workflow/submissions',
  '../../src/routes/material-workflow/published',
]) {
  delete require.cache[require.resolve(mod)];
}
const workflowRouter = require('../../src/routes/material-workflow');

async function withServer(user, fn) {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/material-workflow', workflowRouter);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1/material-workflow`;
  const token = issueToken({ sub: user.sub, role: user.role, name: 'Admin', sessionVersion: 1 });
  const headers = {
    Authorization: `Bearer ${token}`,
    Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173',
    'Content-Type': 'application/json',
  };
  try {
    return await fn(baseUrl, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// Full workflow: submissions validate content, admin reject/update, send-review (503 on mail failure), reviewer decision, publish, delete, and 404/409 on missing items.
test('material-workflow submission, review, and edge cases', async () => {
  const origReq = pool.request;
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;

  let submissionStatus = 'pending_admin';
  let reviewItemExists = true;
  let publishedItemExists = true;
  failMail = false;

  sql.Transaction = class {
    async begin() {}
    async commit() {}
    async rollback() {}
  };
  sql.Request = class {
    input() {
      return this;
    }
    async query(q) {
      if (q.includes('CROSS JOIN dbo.employee_accounts ea')) {
        return {
          recordset: reviewItemExists
            ? [
                {
                  submission_id: 1,
                  title: 'Mat 1',
                  status: 'pending_admin',
                  employee_npk: '200001',
                  fullname: 'Rev',
                  email: 'rev@d.co',
                  course_title: 'LOTO',
                },
              ]
            : [],
        };
      }
      if (q.includes("WHERE submission_id=@id AND status='approved'")) {
        return {
          recordset: [
            {
              session_id: 1,
              title: 'Mat 1',
              material_type: 'text',
              min_read_minutes: 1,
              content: 'Isi',
              file_path: null,
              sort_order: 1,
            },
          ],
        };
      }
      if (q.includes('OUTPUT INSERTED.material_id')) return { recordset: [{ material_id: 88 }] };
      return { recordset: [] };
    }
  };

  function resolveSubmissionSql(q) {
    if (q.includes('UPDATE ms') && q.includes("SET ms.status = 'rejected'")) {
      if (!reviewItemExists || submissionStatus !== 'pending_admin') return { recordset: [{ affected: 0 }] };
      submissionStatus = 'rejected';
      return { recordset: [{ affected: 1 }] };
    }
    if (q.includes('INSERT INTO dbo.material_submissions')) {
      return {
        recordset: [
          { submission_id: 12, title: 'Bacaan 1', material_type: 'text', min_read_minutes: 2, status: 'pending_admin' },
        ],
      };
    }
    if (
      q.includes('FROM dbo.material_submissions ms') &&
      !q.includes('WHERE ms.submission_id=@id') &&
      !q.includes('WHERE ms.submission_id = @id') &&
      !q.includes('WHERE ms.reviewer_npk')
    ) {
      return {
        recordset: [
          { submission_id: 12, title: 'Bacaan 1', material_type: 'text', status: submissionStatus, course_id: 1 },
        ],
      };
    }
    if (q.includes('WHERE ms.submission_id=@id') && q.includes('SELECT TOP 1')) {
      return { recordset: [{ submission_id: 12, title: 'Bacaan 1', file_path: null, status: submissionStatus }] };
    }
    if (
      (q.includes('WHERE ms.submission_id = @id') || q.includes('WHERE submission_id = @id')) &&
      !q.includes('JOIN')
    ) {
      return {
        recordset: reviewItemExists
          ? [
              {
                submission_id: 12,
                session_id: 1,
                title: 'Bacaan 1',
                material_type: 'text',
                content: 'abc',
                file_path: null,
                status: submissionStatus,
                submitted_by: '100001',
                published_material_id: null,
              },
            ]
          : [],
      };
    }
    if (q.includes('UPDATE dbo.material_submissions') && q.includes('OUTPUT INSERTED.submission_id')) {
      submissionStatus = 'pending_admin';
      return {
        recordset: [{ submission_id: 12, title: 'Bacaan Update', material_type: 'text', status: 'pending_admin' }],
      };
    }
    return null;
  }

  function resolveCourseMaterialsSql(q) {
    if (q.includes('WHERE ms.reviewer_npk=@npk') && q.includes('CASE WHEN')) {
      return { recordset: [{ submission_id: 12, title: 'Bacaan 1', status: 'pending_review' }] };
    }
    if (q.includes('WHERE ms.submission_id=@id AND (ms.reviewer_npk=@npk')) {
      return { recordset: reviewItemExists ? [{ submission_id: 12, title: 'Bacaan 1', file_path: null }] : [] };
    }
    if (q.includes('FROM dbo.course_materials m') && q.includes('ORDER BY')) {
      return { recordset: [{ material_id: 88, title: 'Mat Final', file_path: null, submitted_by: '100001' }] };
    }
    if (q.includes('FROM dbo.course_materials m') && q.includes('WHERE m.material_id = @id')) {
      return {
        recordset: publishedItemExists
          ? [{ material_id: 88, title: 'Mat Final', file_path: null, submitted_by: '100001' }]
          : [],
      };
    }
    if (q.includes('FROM dbo.course_materials m') && q.includes('WHERE m.material_id=@id')) {
      return { recordset: [] };
    }
    return null;
  }

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes("WHERE role='reviewer'")) {
        return {
          recordset: [{ employee_npk: '200001', fullname: 'Rev', email: 'r@d.co', department: 'HRD', position: 'Spv' }],
        };
      }
      if (q.includes("WHERE role='teacher'")) return { recordset: [{ employee_npk: '300001', fullname: 'Raka' }] };
      if (q.includes('SELECT s.session_id FROM dbo.course_sessions s')) return { recordset: [{ session_id: 1 }] };
      const subRes = resolveSubmissionSql(q);
      if (subRes) return subRes;
      if (q.includes('SELECT @@ROWCOUNT AS affected')) return { recordset: [{ affected: reviewItemExists ? 1 : 0 }] };
      if (q.includes('OUTPUT INSERTED.reviewer_npk')) {
        return { recordset: reviewItemExists ? [{ reviewer_npk: '200001' }] : [] };
      }
      if (q.includes("WHERE employee_npk=@npk AND role='reviewer'")) {
        return { recordset: [{ employee_npk: '200001', fullname: 'Rev', role: 'reviewer', status: 'active' }] };
      }
      const matRes = resolveCourseMaterialsSql(q);
      if (matRes) return matRes;
      return { recordset: [] };
    },
  });

  try {
    await withServer({ sub: '100001', role: 'admin' }, async (baseUrl, headers) => {
      assert.equal((await fetch(`${baseUrl}/reviewers`, { headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/trainers`, { headers })).status, 200);

      assert.equal(
        (
          await fetch(`${baseUrl}/sessions/1/submissions`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title: 'Teks', type: 'text', content: '' }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/sessions/1/submissions`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title: 'Link', type: 'link', content: 'http://localhost/bad' }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/sessions/1/submissions`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title: 'Vid', type: 'video', content: 'https://evil.com/v' }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/sessions/1/submissions`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title: 'Materi OK', type: 'text', content: 'Konten lengkap materi' }),
          })
        ).status,
        201
      );

      assert.equal((await fetch(`${baseUrl}/submissions`, { headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/submissions/12`, { headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/submissions/bad`, { headers })).status, 400);

      assert.equal(
        (
          await fetch(`${baseUrl}/submissions/12/admin-reject`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ comment: 'Perbaiki format PDF.' }),
          })
        ).status,
        200
      );

      assert.equal(
        (
          await fetch(`${baseUrl}/submissions/12`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ title: 'Bacaan Update', type: 'text', content: 'Sudah diperbaiki' }),
          })
        ).status,
        200
      );

      assert.equal(
        (
          await fetch(`${baseUrl}/submissions/12/send-review`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ reviewerEmail: 'rev@d.co' }),
          })
        ).status,
        200
      );

      failMail = true;
      assert.equal(
        (
          await fetch(`${baseUrl}/submissions/12/send-review`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ reviewerEmail: 'rev@d.co' }),
          })
        ).status,
        503
      );
      failMail = false;

      const tokenStr = 'A'.repeat(45);
      const consumeRes = await fetch(`${baseUrl}/links/${tokenStr}/consume`, { method: 'POST', headers });
      assert.equal(consumeRes.status, 200);

      assert.equal((await fetch(`${baseUrl}/reviewer/submissions`, { headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/reviewer/submissions/12`, { headers })).status, 200);
      assert.equal(
        (
          await fetch(`${baseUrl}/reviewer/submissions/12/decision`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ decision: 'approved', comment: 'OK' }),
          })
        ).status,
        200
      );

      assert.equal((await fetch(`${baseUrl}/submissions/12/publish`, { method: 'POST', headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/published`, { headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/published/88`, { method: 'DELETE', headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/published/88/file`, { headers })).status, 404);
      assert.equal((await fetch(`${baseUrl}/submissions/12`, { method: 'DELETE', headers })).status, 200);

      reviewItemExists = false;
      publishedItemExists = false;
      assert.equal(
        (
          await fetch(`${baseUrl}/submissions/12/admin-reject`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ comment: 'Tolak' }),
          })
        ).status,
        409
      );
      assert.equal((await fetch(`${baseUrl}/published/88`, { method: 'DELETE', headers })).status, 404);
    });
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    emailService.sendReviewInvitation = origSendReview;
    for (const mod of [
      '../../src/routes/material-workflow',
      '../../src/routes/material-workflow/review',
      '../../src/routes/material-workflow/submissions',
      '../../src/routes/material-workflow/published',
    ]) {
      delete require.cache[require.resolve(mod)];
    }
  }
});
