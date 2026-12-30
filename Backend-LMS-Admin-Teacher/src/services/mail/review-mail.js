const dns = require('node:dns').promises;
const nodemailer = require('nodemailer');
const env = require('../../config/env');

const EMAIL_SYNTAX_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const RESERVED_INVALID_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'localhost',
  'invalid',
  'test',
  'test.com',
  'local',
]);

// Races a promise against a timer and clears the timer on settle to avoid dangling handles.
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
    socketTimeout: 20000,
  });
}

function isSmtpConfigured() {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD);
}

// Checks email syntax, rejects reserved/placeholder domains, verifies live DNS MX records,
// and optionally performs an SMTP handshake check.
async function validateEmailDeliverability(rawEmail, { verifySmtp = false } = {}) {
  const recipient = String(rawEmail || '')
    .trim()
    .toLowerCase();
  const checkedAt = new Date().toISOString();
  const checks = {
    syntaxValid: false,
    mxValid: false,
    mxHosts: [],
    smtpConfigured: isSmtpConfigured(),
    smtpConnected: false,
    smtpAccepted: false,
  };

  if (!EMAIL_SYNTAX_REGEX.test(recipient)) {
    return {
      deliverable: false,
      status: 'syntax_invalid',
      recipient,
      domain: '',
      checks,
      error: 'Format alamat email reviewer tidak valid.',
      checkedAt,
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
      checkedAt,
    };
  }

  try {
    const mxRecords = await withTimeout(dns.resolveMx(domain), 5000, `DNS lookup MX untuk domain "${domain}" timeout.`);
    const sortedHosts = (Array.isArray(mxRecords) ? mxRecords : [])
      .filter((r) => r?.exchange)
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
        checkedAt,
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
      checkedAt,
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
      checkedAt,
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
        checkedAt,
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
    checkedAt,
  };
}

function buildInvitationFailedReport(precheck) {
  return {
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
    checkedAt: precheck.checkedAt,
  };
}

function escapeInvitationHtml(value) {
  return String(value).replaceAll(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char]
  );
}

function buildSmtpErrorReport(precheck, err) {
  return {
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
    checkedAt: new Date().toISOString(),
  };
}

// Sends a one-time reviewer portal invitation after deliverability prechecks and returns a delivery report.
// Throws with err.deliveryReport attached on failure when throwOnFailure is true.
async function sendReviewInvitation({
  to,
  reviewerName,
  materialTitle,
  courseTitle,
  reviewUrl,
  expiresAt,
  throwOnFailure = true,
}) {
  const precheck = await validateEmailDeliverability(to, { verifySmtp: true });
  if (!precheck.deliverable) {
    const failedReport = buildInvitationFailedReport(precheck);
    if (throwOnFailure) {
      const err = new Error(precheck.error);
      err.deliveryReport = failedReport;
      throw err;
    }
    return failedReport;
  }

  const transporter = createSmtpTransporter();
  const safeTitle = escapeInvitationHtml(materialTitle);
  const safeCourse = escapeInvitationHtml(courseTitle);
  const safeName = escapeInvitationHtml(reviewerName);
  const expiry = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(expiresAt);

  try {
    const info = await transporter.sendMail({
      from: env.SMTP_FROM,
      to: precheck.recipient,
      subject: `[DENSO LMS] Review: ${materialTitle}`,
      text: `Halo ${reviewerName},\n\nMohon tinjau "${materialTitle}" untuk course ${courseTitle}. Buka link aman berikut untuk memeriksa seluruh sesi, materi, soal, dan Post Test:\n${reviewUrl}\n\nLink berlaku sampai ${expiry} dan hanya dapat digunakan satu kali untuk memulai sesi reviewer.`,
      html: `<p>Halo <strong>${safeName}</strong>,</p><p>Mohon tinjau <strong>${safeTitle}</strong> untuk course <strong>${safeCourse}</strong>.</p><p><a href="${escapeInvitationHtml(reviewUrl)}" style="display:inline-block;padding:10px 18px;background:#d71920;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;">Buka Halaman Reviewer</a></p><p>Link berlaku sampai <strong>${escapeInvitationHtml(expiry)}</strong> dan hanya dapat digunakan satu kali untuk memulai sesi reviewer.</p><p style="color:#64748b;font-size:12px;">Jika Anda tidak mengharapkan email ini, abaikan pesan ini.</p>`,
    });

    function buildSmtpDeliveryReport(precheck, info) {
      const accepted = Array.isArray(info?.accepted) ? info.accepted.map((a) => String(a).toLowerCase()) : [];
      const rejected = Array.isArray(info?.rejected) ? info.rejected.map((a) => String(a).toLowerCase()) : [];
      const isAccepted = accepted.includes(precheck.recipient) && !rejected.includes(precheck.recipient);
      return {
        delivered: isAccepted,
        status: isAccepted ? 'accepted' : 'rejected',
        recipient: precheck.recipient,
        domain: precheck.domain,
        checks: { ...precheck.checks, smtpAccepted: isAccepted },
        messageId: info?.messageId || null,
        smtpResponse: info?.response ? String(info.response).slice(0, 480) : null,
        accepted,
        rejected,
        error: isAccepted
          ? null
          : `Server SMTP menolak alamat penerima "${precheck.recipient}" (${info?.response || 'rejected'}).`,
        checkedAt: new Date().toISOString(),
      };
    }

    const report = buildSmtpDeliveryReport(precheck, info);
    if (!report.delivered && throwOnFailure) {
      const err = new Error(report.error);
      err.deliveryReport = report;
      throw err;
    }
    return report;
  } catch (err) {
    if (err.deliveryReport) throw err;
    const failedReport = buildSmtpErrorReport(precheck, err);
    if (throwOnFailure) {
      err.deliveryReport = failedReport;
      throw err;
    }
    return failedReport;
  }
}

module.exports = { sendReviewInvitation, validateEmailDeliverability, isSmtpConfigured };
