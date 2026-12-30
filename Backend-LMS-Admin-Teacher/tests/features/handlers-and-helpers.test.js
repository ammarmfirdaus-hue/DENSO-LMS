// Helper unit tests: course helpers, notification/backup job handlers, and avatar service lifecycle.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const sharp = require('sharp');
require('../helpers/security-test-helpers');

const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const courseHelpers = require('../../src/routes/courses/helpers');
const { registerNotificationJobHandler } = require('../../src/services/jobs/notification-job-handler');
const { registerBackupJobHandler } = require('../../src/services/jobs/backup-job-handler');
const { resolveAvatarFilePath, saveAccountAvatar, deleteAccountAvatar } = require('../../src/services/media/avatar');
const { encodePublicId } = require('../../src/utils/public-route-id');

// Course helpers validate YouTube URLs, route IDs, thumbnail paths, review sessions, and edit locks.
test('courses helpers validate URLs, route IDs, and edge cases', async () => {
  assert.equal(courseHelpers.isYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), true);
  assert.equal(courseHelpers.isYouTubeUrl('https://youtu.be/dQw4w9WgXcQ'), true);
  assert.equal(courseHelpers.isYouTubeUrl('http' + '://youtube.com/watch?v=1'), false);
  assert.equal(courseHelpers.isYouTubeUrl('https://evil.example/watch?v=1'), false);
  assert.equal(courseHelpers.isYouTubeUrl('not-a-url'), false);

  assert.deepEqual(courseHelpers.parseCourseRouteId('42'), { success: true, data: 42 });
  const encoded = encodePublicId('course', 77);
  assert.deepEqual(courseHelpers.parseCourseRouteId(encoded), { success: true, data: 77 });
  assert.equal(courseHelpers.parseCourseRouteId('invalid-token').success, false);

  const uuid = '123e4567-e89b-12d3-a456-426614174000';
  assert.ok(courseHelpers.resolveStoredThumbnailPath(`/courses/thumbnails/${uuid}.webp`));
  assert.equal(courseHelpers.resolveStoredThumbnailPath('/courses/thumbnails/../../etc/passwd'), null);
  assert.equal(courseHelpers.resolveStoredThumbnailPath('other/path.webp'), null);

  assert.equal(courseHelpers.materialFileOnDisk('../secret.pdf'), null);
  assert.ok(courseHelpers.materialFileOnDisk('abc.pdf'));
  assert.equal(courseHelpers.isReviewSession({ user: { role: 'reviewer', scope: 'reviewer_portal' } }), true);
  assert.equal(courseHelpers.isReviewSession({ user: { role: 'admin' } }), false);

  const parsedCourse = courseHelpers.courseInput.safeParse({
    courseCode: 'DX-TST-01',
    title: 'Testing Course',
    category: 'Opsional',
  });
  assert.equal(parsedCourse.success, true);
  assert.equal(parsedCourse.data.category, 'Pilihan');

  const origReq = pool.request;
  let nextStatus = 'published';
  pool.request = () => {
    const chain = {
      input() {
        return chain;
      },
      async query(q) {
        if (q.includes('allowed')) return { recordset: [{ allowed: 1 }] };
        if (q.includes('SELECT review_status')) return { recordset: nextStatus ? [{ review_status: nextStatus }] : [] };
        if (q.includes('SELECT @@ROWCOUNT')) return { recordset: [{ affected: 1 }] };
        return { rowsAffected: [1], recordset: [] };
      },
    };
    return chain;
  };
  try {
    assert.equal(await courseHelpers.courseAccess(1, { role: 'admin', sub: '100001' }), true);
    assert.equal(await courseHelpers.getCourseEditLock(1), 'published');
    assert.equal(await courseHelpers.isCoursePublished(1), true);
    nextStatus = 'pending_review';
    assert.equal(await courseHelpers.getCourseEditLock(1), 'pending_review');
    nextStatus = 'draft';
    assert.equal(await courseHelpers.getCourseEditLock(1), null);
    nextStatus = null;
    assert.equal(await courseHelpers.getCourseEditLock(1), null);
    assert.equal(await courseHelpers.resetCourseReviewForTeacherEdit(1, { role: 'admin', sub: '100001' }), false);
    assert.equal(
      await courseHelpers.resetCourseReviewForTeacherEdit(1, { role: 'teacher', sub: '300001' }, 'Edit'),
      true
    );
  } finally {
    pool.request = origReq;
  }
});

// Notification handler rejects empty content and inserts notification plus email outbox rows.
test('notification-job-handler inserts notifications and email outbox', async () => {
  const handlers = {};
  registerNotificationJobHandler((name, fn) => {
    handlers[name] = fn;
  });
  assert.equal(typeof handlers.notifications_broadcast, 'function');

  await assert.rejects(() =>
    handlers.notifications_broadcast({ title: '', message: '' }, { ownerNpk: '100001', ownerRole: 'admin' })
  );

  const queries = [];
  const origReq = pool.request;
  pool.request = () => {
    const chain = {
      input() {
        return chain;
      },
      async query(q) {
        queries.push(q);
        if (q.includes('OUTPUT INSERTED.notification_id')) return { recordset: [{ notification_id: 55 }] };
        return { recordset: [] };
      },
    };
    return chain;
  };
  try {
    const msg = await handlers.notifications_broadcast(
      {
        title: 'Pengumuman',
        message: 'Isi pesan',
        priority: 'urgent',
        role: 'student',
        npk: '400001',
        email: 'dina@denso.co.id',
        fullname: 'Dina',
        sendEmail: true,
        showPopup: true,
      },
      { ownerNpk: '100001', ownerRole: 'admin' }
    );
    assert.match(msg, /Dina/);
    assert.ok(queries.some((q) => q.includes('INSERT INTO dbo.lms_notifications')));
    assert.ok(queries.some((q) => q.includes('INSERT INTO dbo.lms_notification_email_outbox')));
  } finally {
    pool.request = origReq;
  }
});

// Backup restore validates datasets, rejects bad row structure, and MERGEs encrypted rows in a transaction.
test('backup-job-handler validates datasets and restores rows inside', async () => {
  const handlers = {};
  registerBackupJobHandler((name, fn) => {
    handlers[name] = fn;
  });

  assert.equal(await handlers.backup_restore({ dataset: 'unknown', rows: [] }), 'Tidak ada baris untuk dipulihkan.');
  await assert.rejects(
    () =>
      handlers.backup_restore({
        dataset: 'employees',
        rows: [{ wrong_col: 1 }],
      }),
    /Struktur backup/
  );

  const key = crypto.createHash('sha256').update(String(env.JWT_SECRET)).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update('hashed-pw', 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const packed = `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;

  const queries = [];
  let committed = false;
  const origTx = sql.Transaction;
  const origReq = sql.Request;
  sql.Transaction = class {
    async begin() {}
    async commit() {
      committed = true;
    }
    async rollback() {}
  };
  sql.Request = class {
    input() {
      return this;
    }
    async query(q) {
      queries.push(q);
      if (q.includes('is_identity = 1')) return { recordset: [{ name: 'activity_id' }] };
      return { recordset: [] };
    }
  };
  try {
    const out = await handlers.backup_restore({
      dataset: 'employees',
      rows: [{ employee_npk: '100099', fullname: 'Test', password_hash: packed }],
    });
    assert.equal(out, '1 baris dipulihkan.');
    assert.equal(committed, true);
    assert.ok(queries.some((q) => q.includes('MERGE dbo.[employee_accounts]')));
  } finally {
    sql.Transaction = origTx;
    sql.Request = origReq;
  }
});

// Avatar service blocks traversal paths, rejects non-images, and saves/deletes WebP files cleanly.
test('avatar service guards path traversal and handles save/delete', async () => {
  const uuid = '123e4567-e89b-12d3-a456-426614174000';
  assert.ok(resolveAvatarFilePath(`/auth/avatars/${uuid}.webp`));
  assert.equal(resolveAvatarFilePath('/auth/avatars/../../etc/passwd'), null);
  assert.equal(resolveAvatarFilePath(null), null);

  await assert.rejects(
    () => saveAccountAvatar({ npk: '100001', isStudent: false, file: null }),
    (e) => e.status === 400
  );
  await assert.rejects(
    () =>
      saveAccountAvatar({
        npk: '100001',
        isStudent: false,
        file: { mimetype: 'text/plain', buffer: Buffer.from('not-img') },
      }),
    (e) => e.status === 415
  );

  const pngBuf = await sharp({
    create: { width: 64, height: 64, channels: 4, background: { r: 20, g: 40, b: 80, alpha: 1 } },
  })
    .png()
    .toBuffer();

  const origReq = pool.request;
  let exists = true;
  pool.request = () => {
    const chain = {
      input() {
        return chain;
      },
      async query(q) {
        if (q.includes('SELECT avatar_path')) return { recordset: exists ? [{ avatar_path: null }] : [] };
        return { recordset: [] };
      },
    };
    return chain;
  };
  try {
    const saved = await saveAccountAvatar({
      npk: '100001',
      isStudent: false,
      file: { mimetype: 'image/png', buffer: pngBuf },
    });
    assert.match(saved, /^\/auth\/avatars\/.+\.webp$/);
    const diskPath = resolveAvatarFilePath(saved);
    await fs.access(diskPath);
    await deleteAccountAvatar({ npk: '100001', isStudent: false });
    await fs.unlink(diskPath).catch(() => {});

    exists = false;
    await assert.rejects(
      () =>
        saveAccountAvatar({
          npk: '999999',
          isStudent: false,
          file: { mimetype: 'image/png', buffer: pngBuf },
        }),
      (e) => e.status === 404
    );
    await assert.rejects(
      () => deleteAccountAvatar({ npk: '999999', isStudent: false }),
      (e) => e.status === 404
    );
  } finally {
    pool.request = origReq;
  }
});
