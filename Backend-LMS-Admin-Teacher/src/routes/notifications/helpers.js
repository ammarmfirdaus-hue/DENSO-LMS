const path = require('node:path');
const { sql } = require('../../config/database');
const { buildLimiter } = require('../../middleware/rate-limit');
const { createImageUpload } = require('../../middleware/forum-upload');
const { createTrustedOriginGuard } = require('../../middleware/trusted-origin');

const uploadDirectory = path.resolve(__dirname, '../../../uploads/notifications');
const notificationImageUpload = createImageUpload({
  errorMessage: 'Lampiran notifikasi hanya menerima file gambar JPG, PNG, GIF, atau WebP.',
  fieldSize: 10 * 1024 * 1024,
});

const sendLimiter = buildLimiter({
  prefix: 'notif_send',
  windowMs: 60 * 60 * 1000,
  limit: 10,
  message: 'Batas pengiriman notifikasi tercapai. Coba kembali nanti.',
  keyGenerator: (req) => `${req.user?.role || 'unknown'}:${String(req.user?.sub || 'unknown')}`,
});

const trustedWriteOrigin = createTrustedOriginGuard('Permintaan notifikasi ditolak.');

// Inserts email outbox entries in chunks of 500 to stay well under SQL Server's 2100-param limit.
async function insertEmailOutboxBatches(transaction, recipients, resolveNotificationId, offset = 0) {
  if (offset >= recipients.length) return;
  const request = new sql.Request(transaction);
  const values = recipients.slice(offset, offset + 500).map((recipient, index) => {
    const notificationId = resolveNotificationId(recipient);
    request
      .input(`notification${index}`, sql.BigInt, notificationId)
      .input(`email${index}`, sql.NVarChar(254), recipient.email)
      .input(
        `name${index}`,
        sql.NVarChar(150),
        String(recipient.fullname || recipient.name || recipient.npk || 'Pengguna').slice(0, 150)
      );
    return `(@notification${index},@email${index},@name${index})`;
  });
  await request.query(`INSERT INTO dbo.lms_notification_email_outbox(notification_id,recipient_email,recipient_name)
    VALUES ${values.join(',')}`);
  await insertEmailOutboxBatches(transaction, recipients, resolveNotificationId, offset + 500);
}

module.exports = {
  uploadDirectory,
  notificationImageUpload,
  sendLimiter,
  trustedWriteOrigin,
  insertEmailOutboxBatches,
};
