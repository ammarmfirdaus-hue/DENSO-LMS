// Minimal S3/MinIO client with AWS Signature V4 signing for uploads and presigned URLs.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const env = require('../../config/env');

function isObjectStorageEnabled() {
  return Boolean(env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY && env.S3_SECRET_KEY);
}

function hmacSha256(key, data, encoding) {
  const mac = crypto.createHmac('sha256', key).update(data);
  return encoding ? mac.digest(encoding) : mac.digest();
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function formatAmzDate(date = new Date()) {
  const iso = date.toISOString().replaceAll(/[-:]/g, '');
  return { amzDate: `${iso.slice(0, 15)}Z`, dateStamp: iso.slice(0, 8) };
}

function normalizeEndpoint() {
  return new URL(env.S3_ENDPOINT);
}

function encodeObjectKey(key) {
  return String(key || '')
    .replace(/^\/+/, '')
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
}

function signS3PresignedUrl({ method = 'GET', key, expiresSeconds = 300, contentType = '' } = {}) {
  if (!isObjectStorageEnabled()) return null;
  const endpoint = normalizeEndpoint();
  const region = env.S3_REGION || 'us-east-1';
  const { amzDate, dateStamp } = formatAmzDate();
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const cleanKey = encodeObjectKey(key);
  const pathPrefix = endpoint.pathname.replace(/\/$/, '');
  const canonicalUri = `${pathPrefix}/${encodeURIComponent(env.S3_BUCKET)}/${cleanKey}`;
  const signedHeaders = contentType && method === 'PUT' ? 'content-type;host' : 'host';

  const queryParams = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${env.S3_ACCESS_KEY}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(Math.max(30, Math.min(3600, Number(expiresSeconds) || 300))),
    'X-Amz-SignedHeaders': signedHeaders,
  });
  queryParams.sort();
  const canonicalQuerystring = queryParams.toString();
  const canonicalHeaders =
    contentType && method === 'PUT'
      ? `content-type:${contentType}\nhost:${endpoint.host}\n`
      : `host:${endpoint.host}\n`;
  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    canonicalQuerystring,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');

  const kDate = hmacSha256(`AWS4${env.S3_SECRET_KEY}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = hmacSha256(kSigning, stringToSign, 'hex');

  return `${endpoint.origin}${canonicalUri}?${canonicalQuerystring}&X-Amz-Signature=${signature}`;
}

async function putObjectBuffer(key, buffer, contentType = 'application/octet-stream') {
  if (!isObjectStorageEnabled()) return { stored: false, mode: 'local', key };
  const putUrl = signS3PresignedUrl({ method: 'PUT', key, expiresSeconds: 300, contentType });
  const res = await fetch(putUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType, 'Content-Length': String(buffer.length) },
    body: buffer,
  });
  if (!res.ok) {
    throw new Error(`Object storage upload failed (${res.status})`);
  }
  const publicUrl = env.S3_PUBLIC_BASE_URL
    ? `${env.S3_PUBLIC_BASE_URL.replace(/\/$/, '')}/${encodeObjectKey(key)}`
    : null;
  return { stored: true, mode: 's3', key, publicUrl };
}

async function putObjectFromFile(key, filePath, contentType = 'application/octet-stream') {
  const buf = await fs.promises.readFile(filePath);
  return putObjectBuffer(key, buf, contentType);
}

async function deleteObject(key) {
  if (!isObjectStorageEnabled()) return false;
  const delUrl = signS3PresignedUrl({ method: 'DELETE', key, expiresSeconds: 120 });
  const res = await fetch(delUrl, { method: 'DELETE' }).catch(() => null);
  return Boolean(res?.ok || res?.status === 204);
}

function resolvePublicOrPresignedUrl(key, expiresSeconds = 600) {
  if (!isObjectStorageEnabled()) return null;
  if (env.S3_PUBLIC_BASE_URL) return `${env.S3_PUBLIC_BASE_URL.replace(/\/$/, '')}/${encodeObjectKey(key)}`;
  return signS3PresignedUrl({ method: 'GET', key, expiresSeconds });
}

function resolveSafeKeyFromLocal(prefix, filePath) {
  const base = path.basename(String(filePath || ''));
  return base ? `${prefix}/${base}` : '';
}

module.exports = {
  isObjectStorageEnabled,
  signS3PresignedUrl,
  putObjectBuffer,
  putObjectFromFile,
  deleteObject,
  resolvePublicOrPresignedUrl,
  resolveSafeKeyFromLocal,
};
