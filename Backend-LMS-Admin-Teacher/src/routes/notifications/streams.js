const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const { authenticate, requirePermission } = require('../../middleware/auth');
const { convertImageBufferToWebP } = require('../../services/media/image-converter');
const { notificationEvents } = require('../../services/events/notification-events');
const { sendImmutableMediaFile, attachSseHeartbeatAndExpiry } = require('../../services/media/static-media');
const {
  isPushConfigured,
  getVapidPublicKey,
  savePushSubscription,
  removePushSubscription,
} = require('../../services/web-push');
const { uploadDirectory, notificationImageUpload, trustedWriteOrigin } = require('./helpers');

const activeStreams = new Map();

// Registers public notification attachment serving, SSE stream, image upload, and Web Push endpoints.
function registerNotificationMediaAndStreamRoutes(router) {
  router.get('/uploads/:filename', async (req, res, next) => {
    const filename = z
      .string()
      .regex(/^[0-9a-f-]{36}\.(jpg|png|gif|webp)$/i)
      .safeParse(req.params.filename);
    if (!filename.success) return res.sendStatus(404);
    try {
      const publicPath = `/notifications/uploads/${filename.data}`;
      const found = await pool
        .request()
        .input('path', sql.NVarChar(500), publicPath)
        .query(`SELECT TOP 1 notification_id FROM dbo.lms_notifications WHERE image_url=@path`);
      if (!found.recordset[0]) return res.sendStatus(404);
      const filePath = path.join(uploadDirectory, filename.data);
      return sendImmutableMediaFile(res, next, filePath);
    } catch (error) {
      next(error);
    }
  });

  // Protected notification routes below this line
  router.use(authenticate);

  router.post(
    '/upload-image',
    requirePermission('notifications.send'),
    trustedWriteOrigin,
    notificationImageUpload.single('image'),
    async (req, res, next) => {
      if (!req.file) {
        return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'File gambar wajib disertakan.' } });
      }
      try {
        const webp = await convertImageBufferToWebP(req.file.buffer, { quality: 85, maxEdge: 1920 });
        const fileName = `${crypto.randomUUID()}${webp.extension}`;
        await fs.mkdir(uploadDirectory, { recursive: true });
        await fs.writeFile(path.join(uploadDirectory, fileName), webp.buffer, { flag: 'wx', mode: 0o640 });
        res.status(201).json({ imageUrl: `/notifications/uploads/${fileName}` });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get('/events', requirePermission('notifications.view'), (req, res) => {
    const streamKey = `${req.user.role}:${req.user.sub}`;
    const current = activeStreams.get(streamKey) || 0;
    if (current >= 10)
      return res.status(429).json({ error: { code: 'STREAM_LIMIT', message: 'Batas koneksi realtime tercapai.' } });
    activeStreams.set(streamKey, current + 1);
    res.status(200).set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();
    res.write('event: ready\ndata: {}\n\n');
    const send = (event) => {
      if (!event.roles.includes(req.user.role)) return;
      if (event.recipientNpk && event.recipientNpk !== String(req.user.sub)) return;
      res.write(
        `id: ${event.id}\nevent: notification\ndata: ${JSON.stringify({ type: event.type, showPopup: Boolean(event.showPopup) })}\n\n`
      );
    };
    notificationEvents.on('change', send);
    attachSseHeartbeatAndExpiry(req, res, {
      streamKey,
      activeStreams,
      onClose: () => notificationEvents.off('change', send),
    });
  });

  router.get('/push/vapid-public-key', (_req, res) => {
    res.json({ enabled: isPushConfigured(), publicKey: isPushConfigured() ? getVapidPublicKey() : null });
  });

  router.post('/push/subscribe', trustedWriteOrigin, async (req, res, next) => {
    try {
      if (!isPushConfigured()) {
        return res
          .status(503)
          .json({ error: { code: 'PUSH_DISABLED', message: 'Web Push belum dikonfigurasi pada server.' } });
      }
      const parsed = z
        .object({
          endpoint: z.string().trim().pipe(z.url().max(1000)),
          keys: z.object({ p256dh: z.string().trim().min(10).max(255), auth: z.string().trim().min(6).max(255) }),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: { code: 'INVALID_SUBSCRIPTION', message: 'Format subscription Web Push tidak valid.' } });
      }
      await savePushSubscription({
        npk: req.user.sub,
        role: req.user.role,
        subscription: parsed.data,
        userAgent: req.headers['user-agent'] || '',
      });
      res.json({ subscribed: true });
    } catch (error) {
      next(error);
    }
  });

  router.post('/push/unsubscribe', trustedWriteOrigin, async (req, res, next) => {
    try {
      const endpoint = String(req.body?.endpoint || '').trim();
      if (endpoint) await removePushSubscription({ endpoint, npk: req.user.sub });
      res.json({ unsubscribed: true });
    } catch (error) {
      next(error);
    }
  });
}

module.exports = { registerNotificationMediaAndStreamRoutes };
