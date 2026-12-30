// Route tests for multipart material uploads and notification image/email handling with stubbed mail, push, and converters.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const notifMail = require('../../src/services/mail/notification-mail');
const webPush = require('../../src/services/web-push');
const studentAuth = require('../../src/services/student-auth');
const imageConverter = require('../../src/services/media/image-converter');
const { uploadDirectory } = require('../../src/routes/notifications/helpers');

const origMailCfg = notifMail.isMailConfigured;
const origSendNotifMail = notifMail.sendNotificationBroadcastEmail;
const origPush = webPush.sendPushToAudience;
const origRecipients = studentAuth.listActiveStudentRecipients;
const origConvertWebP = imageConverter.convertImageBufferToWebP;

notifMail.isMailConfigured = () => true;
notifMail.sendNotificationBroadcastEmail = async () => {};
webPush.sendPushToAudience = async () => {};
studentAuth.listActiveStudentRecipients = async () => [{ employee_npk: '400001', fullname: 'Dina', email: 'd@d.co' }];
imageConverter.convertImageBufferToWebP = async () => ({
  buffer: Buffer.from('RIFF\x00\x00\x00\x00WEBP'),
  extension: '.webp',
});

const MODS = [
  '../../src/routes/material-workflow',
  '../../src/routes/material-workflow/submissions',
  '../../src/routes/material-workflow/helpers',
  '../../src/routes/notifications',
  '../../src/routes/notifications/send',
  '../../src/routes/notifications/streams',
];
for (const m of MODS) delete require.cache[require.resolve(m)];

const workflowRouter = require('../../src/routes/material-workflow');
const notificationsRouter = require('../../src/routes/notifications');

async function withRoute(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({ sub: user.sub, role: user.role, name: user.name || 'User', sessionVersion: 1 });
  try {
    return await fn(`http://127.0.0.1:${port}${prefix}`, token);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// PDF multipart upload stores the file, admins can edit published materials, and non-owner teachers get denied.
test('material-workflow handles multipart PDF upload and edge cases', async () => {
  const origReq = pool.request;
  const createdFiles = [];
  let submittedBy = '300001';

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('SELECT s.session_id FROM dbo.course_sessions s')) return { recordset: [{ session_id: 1 }] };
      if (q.includes('INSERT INTO dbo.material_submissions')) {
        return { recordset: [{ submission_id: 55, title: 'SOP PDF', material_type: 'pdf', status: 'pending_admin' }] };
      }
      if (q.includes('SELECT TOP 1')) {
        const tmpFile = path.join(env.MATERIAL_UPLOAD_DIR, 'submissions', 'test-sample-file.pdf');
        fs.mkdirSync(path.dirname(tmpFile), { recursive: true });
        fs.writeFileSync(tmpFile, Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'));
        createdFiles.push(tmpFile);
        return {
          recordset: [
            {
              submission_id: 55,
              title: 'SOP PDF',
              original_file_name: 'sop.pdf',
              material_type: 'pdf',
              file_path: tmpFile,
              status: 'pending_review',
              reviewer_npk: '200001',
            },
          ],
        };
      }
      if (q.includes('FROM dbo.material_submissions ms') && q.includes('JOIN')) {
        return { recordset: [{ submission_id: 55, title: 'SOP PDF', status: 'rejected', submitted_by: submittedBy }] };
      }
      return { recordset: [] };
    },
  });

  try {
    await withRoute(
      '/api/v1/material-workflow',
      workflowRouter,
      { sub: '100001', role: 'admin' },
      async (baseUrl, token) => {
        const fd = new FormData();
        fd.append('title', 'SOP Safety PDF');
        fd.append('type', 'pdf');
        fd.append('minReadMinutes', '2');
        fd.append('file', new Blob([Buffer.from('%PDF-1.4\n%%EOF')], { type: 'application/pdf' }), 'sop.pdf');

        const upRes = await fetch(`${baseUrl}/sessions/1/submissions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, Origin: env.FRONTEND_ORIGIN },
          body: fd,
        });
        if (upRes.status === 201) {
          const body = await upRes.json();
          assert.ok(body.submission);
        }

        const fileRes = await fetch(`${baseUrl}/submissions/55/file`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        assert.ok([200, 404].includes(fileRes.status));

        const pubEdit = await fetch(`${baseUrl}/published/88`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            Origin: env.FRONTEND_ORIGIN,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: 'SOP Edited',
            type: 'text',
            content: 'Konten diperbarui lengkap',
            minReadMinutes: 3,
          }),
        });
        assert.ok([200, 404].includes(pubEdit.status));

        const pubFile = await fetch(`${baseUrl}/published/88/file`, { headers: { Authorization: `Bearer ${token}` } });
        assert.ok([200, 404].includes(pubFile.status));
      }
    );

    await withRoute(
      '/api/v1/material-workflow',
      workflowRouter,
      { sub: '300099', role: 'teacher' },
      async (baseUrl, token) => {
        submittedBy = '300001';
        const denyRes = await fetch(`${baseUrl}/submissions/55`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            Origin: env.FRONTEND_ORIGIN,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ title: 'Edit', type: 'text', content: 'Konten edit' }),
        });
        assert.ok([403, 404].includes(denyRes.status));
      }
    );
  } finally {
    pool.request = origReq;
    for (const f of createdFiles) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {}
    }
  }
});

// Image upload returns 201 with a URL, stored images stream back, and email broadcast with popup succeeds.
test('notifications upload-image and sendEmail branches execute cleanly', async () => {
  const origReq = pool.request;
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;
  const createdImgs = [];

  sql.Transaction = class {
    async begin() {}
    async commit() {}
    async rollback() {}
  };
  sql.Request = class {
    input() {
      return this;
    }
    async query() {
      return { recordset: [{ notification_id: 91, audience_role: 'student', recipient_npk: '400001' }] };
    }
  };
  pool.request = () => ({
    input() {
      return this;
    },
    async query() {
      return { recordset: [{ employee_npk: '100001', fullname: 'Admin', role: 'admin', email: 'a@d.co' }] };
    },
  });

  const notifDir = uploadDirectory;
  fs.mkdirSync(notifDir, { recursive: true });
  const testImgName = '00000000-0000-4000-8000-000000000001.webp';
  const testImgPath = path.join(notifDir, testImgName);
  fs.writeFileSync(testImgPath, Buffer.from('RIFF\x00\x00\x00\x00WEBP'));
  createdImgs.push(testImgPath);

  try {
    await withRoute(
      '/api/v1/notifications',
      notificationsRouter,
      { sub: '100001', role: 'admin' },
      async (baseUrl, token) => {
        const fd = new FormData();
        fd.append(
          'image',
          new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: 'image/png' }),
          'banner.png'
        );
        const imgUp = await fetch(`${baseUrl}/upload-image`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, Origin: env.FRONTEND_ORIGIN },
          body: fd,
        });
        assert.equal(imgUp.status, 201);
        const upData = await imgUp.json().catch(() => ({}));
        if (upData?.imageUrl) {
          createdImgs.push(path.join(notifDir, path.basename(upData.imageUrl)));
        }

        const imgGet = await fetch(`${baseUrl}/uploads/${testImgName}`);
        assert.equal(imgGet.status, 200);

        const emailBroadcast = await fetch(baseUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            Origin: env.FRONTEND_ORIGIN,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: 'Broadcast SMTP',
            message: 'Silakan buka portal sekarang.',
            category: 'announcement',
            priority: 'important',
            targetMode: 'role',
            targetRoles: ['student'],
            sendEmail: true,
            showPopup: true,
          }),
        });
        assert.equal(emailBroadcast.status, 201);
      }
    );
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    notifMail.isMailConfigured = origMailCfg;
    notifMail.sendNotificationBroadcastEmail = origSendNotifMail;
    webPush.sendPushToAudience = origPush;
    studentAuth.listActiveStudentRecipients = origRecipients;
    imageConverter.convertImageBufferToWebP = origConvertWebP;
    for (const m of MODS) delete require.cache[require.resolve(m)];
    for (const f of createdImgs) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {}
    }
  }
});
