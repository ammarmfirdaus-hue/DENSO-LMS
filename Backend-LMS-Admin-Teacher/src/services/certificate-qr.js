// Generates verification codes, public URLs, QR images, and masked NPK labels.
const crypto = require('node:crypto');
const QRCode = require('qrcode');
const env = require('../config/env');

function generateVerificationCode() {
  return `DLS-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

function buildVerificationUrl(verificationCode) {
  const base = (env.PUBLIC_VERIFY_BASE_URL || env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173').replace(/\/$/, '');
  return `${base}/verify/${encodeURIComponent(String(verificationCode || ''))}`;
}

async function generateQrSvg(text) {
  return QRCode.toString(String(text || ''), {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 180,
  });
}

async function generateQrDataUrl(text) {
  return QRCode.toDataURL(String(text || ''), {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 220,
  });
}

function maskEmployeeNpk(npk) {
  const raw = String(npk || '').trim();
  if (raw.length <= 2) return '**';
  return `${raw.slice(0, 2)}${'*'.repeat(Math.max(2, raw.length - 4))}${raw.slice(-2)}`;
}

module.exports = {
  generateVerificationCode,
  buildVerificationUrl,
  generateQrSvg,
  generateQrDataUrl,
  maskEmployeeNpk,
};
