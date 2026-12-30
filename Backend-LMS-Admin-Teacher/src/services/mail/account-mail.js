const nodemailer = require('nodemailer');
const env = require('../../config/env');

// Escapes HTML special characters before interpolating user-supplied values into email markup.
function escapeHtml(value) {
  return String(value).replaceAll(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]
  );
}

// Emails newly issued credentials to a user over SMTP; requires a plaintext password and configured SMTP env vars.
async function sendAccountCredentials({ to, fullname, npk, password, role }) {
  if (!password) {
    const error = new Error(
      'Kata sandi baru wajib disertakan agar email memuat kredensial yang dapat langsung digunakan.'
    );
    error.code = 'EMAIL_PASSWORD_REQUIRED';
    throw error;
  }
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD) {
    const error = new Error('SMTP belum dikonfigurasi. Isi SMTP_HOST, SMTP_USER, dan SMTP_PASSWORD.');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE === 'true',
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
  const safeName = escapeHtml(fullname);
  const safeNpk = escapeHtml(npk);
  const passwordSection = `Kata sandi: ${password}`;
  const safePasswordSection = escapeHtml(passwordSection);
  const safeRole = escapeHtml(role);
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: '[DENSO LMS] Informasi akun Anda',
    text: `Halo ${fullname},\n\nInformasi akun DENSO LMS Anda.\nNPK: ${npk}\n${passwordSection}\nRole: ${role}\n\nSimpan informasi ini dengan aman.`,
    html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#20252b;max-width:600px;margin:auto"><h2>Informasi akun DENSO LMS</h2><p>Halo ${safeName}, berikut informasi akun Anda.</p><table style="border-collapse:collapse;width:100%"><tr><th style="text-align:left;padding:10px;border:1px solid #d9dee4;background:#f0f2f5">NPK</th><td style="padding:10px;border:1px solid #d9dee4">${safeNpk}</td></tr><tr><th style="text-align:left;padding:10px;border:1px solid #d9dee4;background:#f0f2f5">Kata sandi</th><td style="padding:10px;border:1px solid #d9dee4">${safePasswordSection}</td></tr><tr><th style="text-align:left;padding:10px;border:1px solid #d9dee4;background:#f0f2f5">Role</th><td style="padding:10px;border:1px solid #d9dee4">${safeRole}</td></tr></table><p>Simpan informasi ini dengan aman.</p></div>`,
  });
}

// Sends a 6-digit 2FA verification OTP email over SMTP with a clean corporate layout.
async function sendTwoFactorOtpEmail({ to, fullname, npk, code, purpose = 'login', expiresMinutes = 5 }) {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD) {
    const error = new Error('SMTP belum dikonfigurasi. Isi SMTP_HOST, SMTP_USER, dan SMTP_PASSWORD.');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE === 'true',
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
  const safeName = escapeHtml(fullname || 'Student');
  const safeNpk = escapeHtml(npk || '-');
  const safeCode = escapeHtml(code);
  const purposeText =
    purpose === 'enable_verify'
      ? 'aktivasi verifikasi dua langkah (2FA) Email OTP'
      : 'verifikasi masuk (login) portal Student';

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: `[DENSO LMS] Kode OTP 2FA: ${code}`,
    text: `Halo ${fullname || 'Student'} (${npk}),\n\nKode OTP Anda untuk ${purposeText} adalah: ${code}\n\nKode ini berlaku selama ${expiresMinutes} menit dan hanya dapat digunakan satu kali. Jangan bagikan kode ini kepada siapa pun.`,
    html: `
      <div style="font-family:Arial,Helvetica,sans-serif;line-height:1.6;color:#18181b;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e4e4e7;border-radius:12px;background:#ffffff">
        <p style="margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#c8102e">DENSO Learning LMS</p>
        <h2 style="margin:0 0 12px;font-size:18px;font-weight:700;color:#18181b">Kode Verifikasi OTP (2FA)</h2>
        <p style="margin:0 0 16px;font-size:13px;color:#52525b">Halo <strong>${safeName}</strong> (${safeNpk}), gunakan kode berikut untuk ${escapeHtml(purposeText)}:</p>
        <div style="margin:20px 0;padding:18px;text-align:center;border-radius:10px;border:1px solid #e4e4e7;background:#f4f4f5">
          <span style="font-size:32px;font-weight:800;letter-spacing:0.28em;color:#18181b;font-family:'Courier New',monospace">${safeCode}</span>
        </div>
        <p style="margin:0 0 8px;font-size:12px;color:#52525b">Kode berlaku selama <strong>${expiresMinutes} menit</strong> dan hanya dapat dipakai <strong>1 kali</strong>.</p>
        <p style="margin:0;font-size:12px;color:#71717a">Jika Anda tidak meminta kode ini, abaikan email ini dan segera hubungi Admin LMS.</p>
      </div>
    `,
  });
}

module.exports = { sendAccountCredentials, sendTwoFactorOtpEmail };
