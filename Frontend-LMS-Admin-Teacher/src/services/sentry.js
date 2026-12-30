// Lightweight frontend Sentry error reporter using runtime DSN configuration.
function resolveFrontendSentryDsn() {
  const winDsn =
    typeof window !== 'undefined' && typeof window.__DLS_SENTRY_DSN__ === 'string' ? window.__DLS_SENTRY_DSN__ : '';
  return (winDsn || import.meta.env?.VITE_SENTRY_DSN || '').trim();
}

export function parseFrontendDsn(dsn = resolveFrontendSentryDsn()) {
  if (!dsn) return null;
  try {
    const parsed = new URL(dsn);
    const projectId = parsed.pathname.replace(/^\/+/, '');
    if (!parsed.username || !projectId) return null;
    return { dsn, envelopeUrl: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/` };
  } catch {
    return null;
  }
}

export function captureFrontendException(error, context = {}) {
  const cfg = parseFrontendDsn();
  if (!cfg) return false;
  const eventId = (globalThis.crypto?.randomUUID?.() || `${Date.now()}`)
    .replaceAll('-', '')
    .padEnd(32, '0')
    .slice(0, 32);
  const payload = {
    event_id: eventId,
    timestamp: new Date().toISOString(),
    platform: 'javascript',
    level: 'error',
    logger: 'denso-lms-frontend',
    exception: {
      values: [{ type: error?.name || 'Error', value: String(error?.message || error || 'UI Error').slice(0, 500) }],
    },
    extra: context,
  };
  const body = `${JSON.stringify({ event_id: eventId, dsn: cfg.dsn })}\n${JSON.stringify({ type: 'event' })}\n${JSON.stringify(payload)}\n`;
  void fetch(cfg.envelopeUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-sentry-envelope' },
    body,
    keepalive: true,
  }).catch(() => {});
  return true;
}

export function installFrontendSentryHandlers() {
  if (typeof window === 'undefined' || window.__dlsSentryInstalled || !parseFrontendDsn()) return false;
  window.__dlsSentryInstalled = true;
  window.addEventListener('error', (event) => {
    captureFrontendException(event.error || event.message, { filename: event.filename, lineno: event.lineno });
  });
  window.addEventListener('unhandledrejection', (event) => {
    captureFrontendException(event.reason, { type: 'unhandledrejection' });
  });
  return true;
}
