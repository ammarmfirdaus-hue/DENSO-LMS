// Lightweight Sentry envelope reporter for unhandled backend exceptions.
const crypto = require('node:crypto');
const env = require('../config/env');

function parseSentryDsn(dsn = env.SENTRY_DSN) {
  if (!dsn || typeof dsn !== 'string') return null;
  try {
    const parsed = new URL(dsn.trim());
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, '');
    if (!publicKey || !projectId || !parsed.host) return null;
    return {
      envelopeUrl: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
      dsn: dsn.trim(),
    };
  } catch {
    return null;
  }
}

function buildSentryEventPayload(error, context = {}) {
  return {
    event_id: crypto.randomUUID().replaceAll('-', ''),
    timestamp: new Date().toISOString(),
    platform: 'node',
    level: 'error',
    environment: env.NODE_ENV || 'development',
    logger: 'denso-lms-api',
    exception: {
      values: [
        {
          type: error?.name || 'Error',
          value: String(error?.message || 'Unexpected error').slice(0, 500),
        },
      ],
    },
    tags: {
      service: 'denso-lms-api',
      ...(context.action ? { action: String(context.action) } : {}),
      ...(context.resource ? { resource: String(context.resource) } : {}),
    },
    request: context.path ? { method: context.method || 'GET', url: String(context.path).split('?')[0] } : undefined,
  };
}

function captureException(error, context = {}) {
  const cfg = parseSentryDsn();
  if (!cfg || process.env.NODE_ENV === 'test') return false;
  const payload = buildSentryEventPayload(error, context);
  const header = JSON.stringify({ event_id: payload.event_id, dsn: cfg.dsn });
  const itemHeader = JSON.stringify({ type: 'event' });
  const envelope = `${header}\n${itemHeader}\n${JSON.stringify(payload)}\n`;
  void fetch(cfg.envelopeUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-sentry-envelope' },
    body: envelope,
    signal: AbortSignal.timeout(4000),
  }).catch(() => {});
  return true;
}

module.exports = { parseSentryDsn, buildSentryEventPayload, captureException };
