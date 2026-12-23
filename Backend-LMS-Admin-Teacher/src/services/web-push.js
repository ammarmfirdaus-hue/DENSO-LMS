'use strict';

const webpush = require('web-push');
const { sql, pool } = require('../config/database');

const VAPID_PUBLIC_KEY = String(process.env.VAPID_PUBLIC_KEY || '').trim();
const VAPID_PRIVATE_KEY = String(process.env.VAPID_PRIVATE_KEY || '').trim();
const VAPID_SUBJECT = String(process.env.VAPID_SUBJECT || 'mailto:admin@denso-lms.co.id').trim();

const pushEnabled = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
if (pushEnabled) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

function isPushConfigured() {
  return pushEnabled;
}

function getVapidPublicKey() {
  return VAPID_PUBLIC_KEY;
}

// Upserts a Web Push subscription for the authenticated user and device endpoint.
async function savePushSubscription({ npk, role, subscription, userAgent = '' }) {
  const endpoint = String(subscription?.endpoint || '').trim();
  const p256dh = String(subscription?.keys?.p256dh || '').trim();
  const auth = String(subscription?.keys?.auth || '').trim();
  if (!endpoint || !p256dh || !auth) {
    throw new Error('Data langganan Web Push tidak lengkap.');
  }
  const safeRole = ['admin', 'teacher', 'reviewer', 'student'].includes(role) ? role : 'student';
  const safeUa = String(userAgent || '').slice(0, 300) || null;

  await pool
    .request()
    .input('npk', sql.VarChar(50), String(npk))
    .input('role', sql.VarChar(20), safeRole)
    .input('endpoint', sql.NVarChar(1000), endpoint)
    .input('p256dh', sql.VarChar(255), p256dh)
    .input('auth', sql.VarChar(255), auth)
    .input('ua', sql.NVarChar(300), safeUa)
    .query(`
      MERGE dbo.push_subscriptions AS target
      USING (SELECT @endpoint AS endpoint) AS source
      ON target.endpoint = source.endpoint
      WHEN MATCHED THEN
        UPDATE SET
          user_npk = @npk,
          user_role = @role,
          p256dh = @p256dh,
          auth = @auth,
          user_agent = @ua,
          updated_at = SYSUTCDATETIME()
      WHEN NOT MATCHED BY TARGET THEN
        INSERT (user_npk, user_role, endpoint, p256dh, auth, user_agent)
        VALUES (@npk, @role, @endpoint, @p256dh, @auth, @ua);
    `);
}

async function removePushSubscription({ endpoint, npk }) {
  if (!endpoint) return;
  await pool
    .request()
    .input('endpoint', sql.NVarChar(1000), String(endpoint).trim())
    .input('npk', sql.VarChar(50), String(npk))
    .query('DELETE FROM dbo.push_subscriptions WHERE endpoint = @endpoint AND user_npk = @npk;');
}

async function deleteExpiredSubscription(subscriptionId) {
  await pool
    .request()
    .input('id', sql.BigInt, subscriptionId)
    .query('DELETE FROM dbo.push_subscriptions WHERE subscription_id = @id;');
}

// Dispatches a Web Push notification to matching subscriptions and removes expired (404/410) endpoints.
async function sendPushToAudience({ audienceRole, recipientNpk = null, targetMembers = null, payload }) {
  if (!pushEnabled) return { sent: 0, skipped: true };

  try {
    let rows = [];
    if (Array.isArray(targetMembers) && targetMembers.length > 0) {
      const npks = [...new Set(targetMembers.map((m) => String(m?.npk || '').trim()).filter(Boolean))];
      if (!npks.length) return { sent: 0 };
      const req = pool.request();
      const placeholders = npks.map((npk, idx) => {
        req.input(`n${idx}`, sql.VarChar(50), npk);
        return `@n${idx}`;
      });
      const res = await req.query(
        `SELECT subscription_id, endpoint, p256dh, auth FROM dbo.push_subscriptions WHERE user_npk IN (${placeholders.join(',')});`
      );
      rows = res.recordset;
    } else if (recipientNpk) {
      const res = await pool
        .request()
        .input('npk', sql.VarChar(50), String(recipientNpk))
        .query('SELECT subscription_id, endpoint, p256dh, auth FROM dbo.push_subscriptions WHERE user_npk = @npk;');
      rows = res.recordset;
    } else if (audienceRole === 'all') {
      const res = await pool
        .request()
        .query('SELECT subscription_id, endpoint, p256dh, auth FROM dbo.push_subscriptions;');
      rows = res.recordset;
    } else if (audienceRole) {
      const res = await pool
        .request()
        .input('role', sql.VarChar(20), String(audienceRole))
        .query('SELECT subscription_id, endpoint, p256dh, auth FROM dbo.push_subscriptions WHERE user_role = @role;');
      rows = res.recordset;
    }

    if (!rows.length) return { sent: 0 };

    const message = JSON.stringify(payload || {});
    let sent = 0;
    await Promise.allSettled(
      rows.map(async (row) => {
        try {
          await webpush.sendNotification(
            { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
            message,
            { TTL: 86400 }
          );
          sent += 1;
        } catch (err) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await deleteExpiredSubscription(row.subscription_id).catch(() => {});
          }
        }
      })
    );
    return { sent };
  } catch {
    return { sent: 0, error: true };
  }
}

module.exports = {
  isPushConfigured,
  getVapidPublicKey,
  savePushSubscription,
  removePushSubscription,
  sendPushToAudience
};

