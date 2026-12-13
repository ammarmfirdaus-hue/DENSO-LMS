const dns = require('node:dns').promises;
const nodemailer = require('nodemailer');
const env = require('../config/env');

const EMAIL_SYNTAX_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const RESERVED_INVALID_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'localhost',
  'invalid',
  'test',
  'test.com',
  'local'
]);

function withTimeout(promise, ms, timeoutMessage) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function createSmtpTransporter() {
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE === 'true',
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000
  });
}

function isSmtpConfigured() {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD);
}

/**
 * Validasi mendalam kelayakan pengiriman email reviewer:
 * 1. Validasi format & domain (tolak domain placeholder/reserved).
 * 2. Cek DNS MX Record live untuk memastikan domain benar-benar memiliki mail server aktif.
 * 3. Opsional: cek koneksi & autentikasi SMTP (transporter.verify()).
 */
async function validateEmailDeliverability(rawEmail, { verifySmtp = false } = {}) {
  const recipient = String(rawEmail || '').trim().toLowerCase();
  const checkedAt = new Date().toISOString();
  const checks = {
    syntaxValid: false,
    mxValid: false,
    mxHosts: [],
    smtpConfigured: isSmtpConfigured(),
    smtpConnected: false,
    smtpAccepted: false
  };

  if (!EMAIL_SYNTAX_REGEX.test(recipient)) {
    return {
      deliverable: false,
      status: 'syntax_invalid',
      recipient,
      domain: '',
      checks,
      error: 'Format alamat email reviewer tidak valid.',
      checkedAt
    };
  }
  checks.syntaxValid = true;

  const domain = recipient.split('@')[1] || '';
  if (!domain || RESERVED_INVALID_DOMAINS.has(domain)) {
    return {
      deliverable: false,
      status: 'mx_invalid',
      recipient,
      domain,
      checks,
      error: `Domain "${domain}" adalah domain placeholder/lokal dan tidak dapat menerima email.`,
      checkedAt
    };
  }

  try {
    const mxRecords = await withTimeout(
      dns.resolveMx(domain),
      5000,
      `DNS lookup MX untuk domain "${domain}" timeout.`
    );
    const sortedHosts = (Array.isArray(mxRecords) ? mxRecords : [])
      .filter((r) => r && r.exchange)
      .sort((a, b) => Number(a.priority ?? 0) - Number(b.priority ?? 0))
      .map((r) => String(r.exchange).replace(/\.$/, ''));

    if (!sortedHosts.length) {
      return {
        deliverable: false,
        status: 'mx_invalid',
        recipient,
        domain,
        checks,
        error: `Domain "${domain}" tidak memiliki MX record aktif. Email tidak akan pernah masuk ke kotak masuk reviewer — ubah email reviewer ke alamat aktif (mis. Gmail/email perusahaan aktif).`,
        checkedAt
      };
    }
    checks.mxValid = true;
    checks.mxHosts = sortedHosts.slice(0, 5);
  } catch (err) {
    return {
      deliverable: false,
      status: 'mx_invalid',
      recipient,
      domain,
      checks,
      error: `Domain "${domain}" tidak ditemukan atau tidak memiliki mail server (MX record gagal: ${err.code || err.message}). Email tidak dapat dikirim ke kotak masuk.`,
      checkedAt
    };
  }

  if (!checks.smtpConfigured) {
    return {
      deliverable: false,
      status: 'smtp_unconfigured',
      recipient,
      domain,
      checks,
      error: 'SMTP server belum dikonfigurasi (SMTP_HOST, SMTP_USER, SMTP_PASSWORD kosong).',
      checkedAt
    };
  }

  if (verifySmtp) {
    try {
      const transporter = createSmtpTransporter();
      await withTimeout(transporter.verify(), 10000, 'Koneksi handshake SMTP timeout.');
      checks.smtpConnected = true;
    } catch (err) {
      return {
        deliverable: false,
        status: 'smtp_error',
        recipient,
        domain,
        checks,
        error: `Koneksi/autentikasi SMTP gagal (${env.SMTP_HOST}:${env.SMTP_PORT}): ${err.response || err.message}`,
        checkedAt
      };
    }
  }

  return {
    deliverable: true,
    status: 'ready',
    recipient,
    domain,
    checks,
    error: null,
    checkedAt
  };
}

/**
 * Mengirim undangan review course/materi dengan validasi penuh:
 * - Pre-check format + DNS MX record + SMTP handshake.
 * - Inspeksi hasil SMTP (info.accepted, info.rejected, info.messageId, info.response).
 * Mengembalikan laporan pengiriman lengkap; jika throwOnFailure=true akan melempar error saat gagal.
 */
async function sendReviewInvitation({
  to,
  reviewerName,
  materialTitle,
  courseTitle,
  reviewUrl,
  expiresAt,
  throwOnFailure = true
}) {
  const precheck = await validateEmailDeliverability(to, { verifySmtp: true });
  if (!precheck.deliverable) {
    const failedReport = {
      delivered: false,
      status: precheck.status,
      recipient: precheck.recipient,
      domain: precheck.domain,
      checks: precheck.checks,
      messageId: null,
      smtpResponse: null,
      accepted: [],
      rejected: [precheck.recipient].filter(Boolean),
      error: precheck.error,
      checkedAt: precheck.checkedAt
    };
    if (throwOnFailure) {
      const err = new Error(precheck.error);
      err.deliveryReport = failedReport;
      throw err;
    }
    return failedReport;
  }

  const transporter = createSmtpTransporter();
  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);
  const safeTitle = escapeHtml(materialTitle);
  const safeCourse = escapeHtml(courseTitle);
  const safeName = escapeHtml(reviewerName);
  const expiry = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta'
  }).format(expiresAt);

  try {
    const info = await transporter.sendMail({
      from: env.SMTP_FROM,
      to: precheck.recipient,
      subject: `[DENSO LMS] Review: ${materialTitle}`,
      text: `Halo ${reviewerName},\n\nMohon tinjau "${materialTitle}" untuk course ${courseTitle}. Buka link aman berikut untuk memeriksa seluruh sesi, materi, soal, dan Post Test:\n${reviewUrl}\n\nLink berlaku sampai ${expiry} dan hanya dapat digunakan satu kali untuk memulai sesi reviewer.`,
      html: `<p>Halo <strong>${safeName}</strong>,</p><p>Mohon tinjau <strong>${safeTitle}</strong> untuk course <strong>${safeCourse}</strong>.</p><p><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;padding:10px 18px;background:#d71920;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;">Buka Halaman Reviewer</a></p><p>Link berlaku sampai <strong>${escapeHtml(expiry)}</strong> dan hanya dapat digunakan satu kali untuk memulai sesi reviewer.</p><p style="color:#64748b;font-size:12px;">Jika Anda tidak mengharapkan email ini, abaikan pesan ini.</p>`
    });

    const accepted = Array.isArray(info?.accepted) ? info.accepted.map((a) => String(a).toLowerCase()) : [];
    const rejected = Array.isArray(info?.rejected) ? info.rejected.map((a) => String(a).toLowerCase()) : [];
    const isAccepted = accepted.includes(precheck.recipient) && !rejected.includes(precheck.recipient);

    const report = {
      delivered: isAccepted,
      status: isAccepted ? 'accepted' : 'rejected',
      recipient: precheck.recipient,
      domain: precheck.domain,
      checks: {
        ...precheck.checks,
        smtpAccepted: isAccepted
      },
      messageId: info?.messageId || null,
      smtpResponse: info?.response ? String(info.response).slice(0, 480) : null,
      accepted,
      rejected,
      error: isAccepted
        ? null
        : `Server SMTP menolak alamat penerima "${precheck.recipient}" (${info?.response || 'rejected'}).`,
      checkedAt: new Date().toISOString()
    };

    if (!isAccepted && throwOnFailure) {
      const err = new Error(report.error);
      err.deliveryReport = report;
      throw err;
    }
    return report;
  } catch (err) {
    if (err.deliveryReport) throw err;
    const failedReport = {
      delivered: false,
      status: 'smtp_error',
      recipient: precheck.recipient,
      domain: precheck.domain,
      checks: precheck.checks,
      messageId: null,
      smtpResponse: err.response ? String(err.response).slice(0, 480) : null,
      accepted: [],
      rejected: [precheck.recipient],
      error: `Gagal mengirim email melalui SMTP (${env.SMTP_HOST}): ${err.response || err.message}`,
      checkedAt: new Date().toISOString()
    };
    if (throwOnFailure) {
      err.deliveryReport = failedReport;
      throw err;
    }
    return failedReport;
  }
}

module.exports = { sendReviewInvitation, validateEmailDeliverability, isSmtpConfigured };
