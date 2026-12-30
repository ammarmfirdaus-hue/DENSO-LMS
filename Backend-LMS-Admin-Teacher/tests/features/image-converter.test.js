// Service unit tests: image conversion, activity feed, web-push, mail worker, auth cookies, and review transfer.
const { test, afterAll } = require('@jest/globals');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const jwt = require('jsonwebtoken');
require('../helpers/security-test-helpers');

const {
  isConvertibleImage,
  convertImageBufferToWebP,
  convertDiskImageToWebP,
} = require('../../src/services/media/image-converter');
const { getActivityFeed } = require('../../src/services/activity-feed');
const {
  isPushConfigured,
  getVapidPublicKey,
  savePushSubscription,
  removePushSubscription,
  sendPushToAudience,
} = require('../../src/services/web-push');
const { isMailConfigured, startNotificationMailWorker } = require('../../src/services/mail/notification-mail');
const { issueToken, setSsoCookie, clearSsoCookie } = require('../../src/services/auth');
const { transferReviewerTasks } = require('../../src/services/review-transfer');
const { sql, pool } = require('../../src/config/database');
const studentAuth = require('../../src/services/student-auth');
const env = require('../../src/config/env');

afterAll(async () => {
  await studentAuth.closeStudentAuthPool().catch(() => {});
});

// Image converter detects convertible formats, rejects empty/invalid buffers, and replaces disk images with WebP.
test('image-converter detects formats and edge cases', async () => {
  assert.equal(isConvertibleImage('image/png', 'x.bin'), true);
  assert.equal(isConvertibleImage('application/octet-stream', 'photo.JPG'), true);
  assert.equal(isConvertibleImage('application/pdf', 'doc.pdf'), false);

  await assert.rejects(
    () => convertImageBufferToWebP(Buffer.alloc(0)),
    (e) => e.status === 400
  );
  await assert.rejects(
    () => convertImageBufferToWebP(Buffer.from('not-an-image')),
    (e) => e.status === 415
  );

  const bigPng = await sharp({
    create: { width: 200, height: 100, channels: 4, background: { r: 215, g: 25, b: 32, alpha: 1 } },
  })
    .png()
    .toBuffer();

  const webp = await convertImageBufferToWebP(bigPng, { quality: 80, maxEdge: 120 });
  assert.equal(webp.mimeType, 'image/webp');
  assert.equal(webp.extension, '.webp');
  assert.ok(webp.size > 0);
  assert.equal(webp.buffer.subarray(0, 4).toString('ascii'), 'RIFF');

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dls-img-test-'));
  try {
    const pdfPath = path.join(tmpDir, 'keep.pdf');
    await fs.writeFile(pdfPath, 'pdf');
    assert.equal(await convertDiskImageToWebP(pdfPath), null);

    const pngPath = path.join(tmpDir, 'source.png');
    await fs.writeFile(pngPath, bigPng);
    const converted = await convertDiskImageToWebP(pngPath, { maxEdge: 100 });
    assert.equal(converted.mimeType, 'image/webp');
    assert.ok(converted.filename.endsWith('.webp'));
    await assert.rejects(() => fs.access(pngPath));
    await fs.access(converted.filePath);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

// Activity feed merges employee and job events and tolerates missing student/job sources.
test('activity-feed merges employee and job events and survives missing', async () => {
  const origReq = pool.request;
  let callIndex = 0;
  pool.request = () => {
    const idx = callIndex++;
    const chain = {
      input() {
        return chain;
      },
      async query() {
        if (idx === 0) {
          return {
            recordset: [
              {
                activity_id: 1,
                activity_type: 'Login',
                description: 'Admin login',
                created_at: '2026-12-22T10:00:00Z',
                employee_npk: '100001',
                actor_name: 'Hendra',
                actor_role: 'admin',
              },
            ],
          };
        }
        return {
          recordset: [
            {
              event_id: 10,
              job_id: 5,
              item_no: 1,
              item_label: '400001',
              item_status: 'completed',
              message: 'OK',
              created_at: '2026-12-22T10:05:00Z',
              job_type: 'users',
              employee_npk: '100001',
              created_by_role: 'admin',
              actor_name: 'Hendra',
            },
            {
              event_id: 11,
              job_id: 6,
              item_no: 2,
              item_label: '400002',
              item_status: 'failed',
              message: '',
              created_at: '2026-12-22T10:02:00Z',
              job_type: 'unknown_type',
              employee_npk: '100001',
              created_by_role: 'admin',
              actor_name: null,
            },
            {
              event_id: 12,
              job_id: 7,
              item_no: 3,
              item_label: '400003',
              item_status: 'stopped',
              message: 'Cancel',
              created_at: '2026-12-22T10:01:00Z',
              job_type: 'backup_restore',
              employee_npk: '100001',
              created_by_role: 'admin',
              actor_name: 'Hendra',
            },
          ],
        };
      },
    };
    return chain;
  };
  const origWarn = console.warn;
  console.warn = () => {};
  try {
    const items = await getActivityFeed('admin', 50);
    assert.ok(items.length >= 4);
    assert.equal(items[0].activity_id, 'job-event-10');
    assert.equal(items[0].activity_type, 'Job Berhasil');
    assert.ok(items.some((i) => i.activity_type === 'Job Gagal' && i.actor_name === 'System'));
    assert.ok(items.some((i) => i.activity_type === 'Job Dihentikan'));
    assert.ok(items.some((i) => i.activity_id === 'employee-1'));
  } finally {
    pool.request = origReq;
    console.warn = origWarn;
  }
});

// Web-push validates subscriptions, merges/removes endpoints, and no-ops sends when unconfigured.
test('web-push validates subscriptions and edge cases', async () => {
  assert.equal(typeof isPushConfigured(), 'boolean');
  assert.equal(typeof getVapidPublicKey(), 'string');

  await assert.rejects(() => savePushSubscription({ npk: '100001', role: 'admin', subscription: {} }));

  const queries = [];
  const origReq = pool.request;
  pool.request = () => {
    const chain = {
      input() {
        return chain;
      },
      async query(q) {
        queries.push(q);
        return { recordset: [] };
      },
    };
    return chain;
  };
  try {
    await savePushSubscription({
      npk: '100001',
      role: 'unknown',
      subscription: { endpoint: 'https://push.example/1', keys: { p256dh: 'abc', auth: 'xyz' } },
      userAgent: 'TestAgent',
    });
    assert.ok(queries.some((q) => q.includes('MERGE dbo.push_subscriptions')));
    await removePushSubscription({ endpoint: '', npk: '100001' });
    await removePushSubscription({ endpoint: 'https://push.example/1', npk: '100001' });
    assert.ok(queries.some((q) => q.includes('DELETE FROM dbo.push_subscriptions')));

    const res = await sendPushToAudience({ audienceRole: 'admin', payload: { title: 'Test' } });
    assert.equal(res.sent, 0);
  } finally {
    pool.request = origReq;
  }
});

// Mail worker start returns a no-op cleanup function when SMTP is unconfigured.
test('notification-mail worker returns no-op cleanup when SMTP is', () => {
  if (!isMailConfigured()) {
    const stop = startNotificationMailWorker();
    assert.equal(typeof stop, 'function');
    assert.equal(stop(), undefined);
  }
});

// Auth helpers sign valid tokens and set SSO cookies with httpOnly, secure, SameSite=none flags.
test('auth token and SSO cookie helpers sign claims and apply proper', () => {
  const token = issueToken({ sub: '100001', role: 'admin', name: 'Admin' }, '1h');
  const verified = jwt.verify(token, env.JWT_SECRET, {
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
  assert.equal(verified.sub, '100001');

  const cookies = [];
  const cleared = [];
  const res = {
    req: { secure: false, get: (h) => (h === 'origin' ? 'https://lms.denso.co.id' : '') },
    cookie: (name, val, opts) => cookies.push({ name, val, opts }),
    clearCookie: (name, opts) => cleared.push({ name, opts }),
  };

  const studentToken = issueToken({ sub: '900001', role: 'student', name: 'Student' }, '1h');
  setSsoCookie(res, studentToken, { rememberMe: true });
  assert.equal(cookies.length, 1);
  assert.equal(cookies[0].name, env.SSO_COOKIE_NAME);
  assert.equal(cookies[0].opts.httpOnly, true);
  assert.equal(cookies[0].opts.secure, true);
  assert.equal(cookies[0].opts.sameSite, 'none');
  assert.equal(cookies[0].opts.maxAge, 30 * 24 * 60 * 60 * 1000);

  const studyToken = issueToken(
    { sub: '300001', role: 'student', mode: 'teacher_student', source_role: 'teacher' },
    '1h'
  );
  setSsoCookie(res, studyToken, { rememberMe: true });
  assert.equal(cookies[1].opts.maxAge, 30 * 60 * 1000);

  clearSsoCookie(res);
  assert.equal(cleared.length, 2);
  assert.equal(cleared[0].name, env.SSO_COOKIE_NAME);
  assert.equal(cleared[1].name, `${env.SSO_COOKIE_NAME}_refresh`);
});

// Review transfer rejects empty/same reviewer and reports zero transfers when no pending tasks exist.
test('review-transfer validates inputs and exits cleanly when no pending', async () => {
  await assert.rejects(
    () => transferReviewerTasks({ sourceNpk: '', targetReviewerNpk: '200002' }),
    (e) => e.code === 'INVALID_INPUT'
  );
  await assert.rejects(
    () => transferReviewerTasks({ sourceNpk: '200001', targetReviewerNpk: '200001' }),
    (e) => e.code === 'SAME_REVIEWER'
  );

  const origReqClass = sql.Request;
  let step = 0;
  sql.Request = class {
    input() {
      return this;
    }
    async query() {
      step += 1;
      if (step === 1) return { recordset: [{ employee_npk: '200001', fullname: 'Rev A' }] };
      if (step === 2) return { recordset: [{ employee_npk: '200002', fullname: 'Rev B', email: 'b@denso.co.id' }] };
      return { recordset: [] };
    }
  };
  try {
    const out = await transferReviewerTasks({ sourceNpk: '200001', targetReviewerNpk: '200002', tx: {} });
    assert.equal(out.transferred, 0);
  } finally {
    sql.Request = origReqClass;
  }
});
