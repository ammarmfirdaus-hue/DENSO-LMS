const net = require('node:net');
const env = require('../config/env');
const { wantsHtml, sendErrorPage } = require('../errors/error-pages');
const { logAppEvent } = require('../services/app-logger');

const DEFAULT_TRUSTED_PROXIES = '127.0.0.1,::1,172.16.0.0/12';
const NOT_FOUND_HTML_MESSAGE = 'Halaman yang Anda cari tidak tersedia, telah dipindahkan, atau alamat URL tidak valid.';
const NOT_FOUND_API_MESSAGE = 'Endpoint yang Anda cari tidak tersedia atau alamat URL tidak valid.';

function normalizeIp(raw) {
  let value = String(raw || '').trim();
  if (!value) return '';
  if (value.startsWith('[') && value.endsWith(']')) value = value.slice(1, -1);
  const zoneIdx = value.indexOf('%');
  if (zoneIdx !== -1) value = value.slice(0, zoneIdx);
  if (value.toLowerCase().startsWith('::ffff:')) {
    const mapped = value.slice(7);
    if (net.isIPv4(mapped)) return mapped;
  }
  return net.isIP(value) ? value : '';
}

function ipv4ToBigInt(ip) {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return parts.reduce((acc, part) => (acc << 8n) | BigInt(part), 0n);
}

function expandIpv6(ip) {
  if (ip.includes('.')) {
    const lastColon = ip.lastIndexOf(':');
    const v4 = ipv4ToBigInt(ip.slice(lastColon + 1));
    if (v4 === null) return null;
    const hi = ((v4 >> 16n) & 0xffffn).toString(16);
    const lo = (v4 & 0xffffn).toString(16);
    ip = `${ip.slice(0, lastColon)}:${hi}:${lo}`;
  }
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 && missing !== 0) return null;
  if (halves.length === 2 && missing < 0) return null;
  const groups = halves.length === 2 ? [...left, ...new Array(missing).fill('0'), ...right] : left;
  if (groups.length !== 8) return null;
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(`0x${g || '0'}`), 0n);
}

function ipToBigInt(ip) {
  const norm = normalizeIp(ip);
  if (!norm) return null;
  if (net.isIPv4(norm)) return { family: 4, value: ipv4ToBigInt(norm) };
  if (net.isIPv6(norm)) {
    const value = expandIpv6(norm);
    return value === null ? null : { family: 6, value };
  }
  return null;
}

function parseCidrEntry(entry) {
  const trimmed = String(entry || '').trim();
  if (!trimmed) return null;
  const slashIdx = trimmed.indexOf('/');
  const ipPart = slashIdx === -1 ? trimmed : trimmed.slice(0, slashIdx);
  const parsed = ipToBigInt(ipPart);
  if (!parsed) return null;
  const maxBits = parsed.family === 4 ? 32 : 128;
  let prefix = maxBits;
  if (slashIdx !== -1) {
    const rawPrefix = trimmed.slice(slashIdx + 1).trim();
    if (!/^\d+$/.test(rawPrefix)) return null;
    prefix = Number.parseInt(rawPrefix, 10);
    if (prefix < 0 || prefix > maxBits) return null;
  }
  const hostBits = BigInt(maxBits - prefix);
  const mask = prefix === 0 ? 0n : (((1n << BigInt(maxBits)) - 1n) >> hostBits) << hostBits;
  return { family: parsed.family, network: parsed.value & mask, mask };
}

function compileIpList(rawList) {
  return String(rawList || '')
    .split(',')
    .map((entry) => parseCidrEntry(entry))
    .filter(Boolean);
}

function isIpInList(ip, matchers) {
  if (!matchers.length) return false;
  const parsed = ipToBigInt(ip);
  if (!parsed) return false;
  return matchers.some((m) => m.family === parsed.family && (parsed.value & m.mask) === m.network);
}

// Resolves the real client IP while preventing spoofed forwarding headers from untrusted peers.
function resolveEffectiveClientIp(req, trustedProxyMatchers) {
  const peerIp = normalizeIp(req.socket?.remoteAddress || req.ip);
  if (!peerIp || !isIpInList(peerIp, trustedProxyMatchers)) {
    return { ip: peerIp, isInternalServerCall: false };
  }

  const cfIp = normalizeIp(req.headers?.['cf-connecting-ip']);
  if (cfIp) return { ip: cfIp, isInternalServerCall: false };

  const xffRaw = String(req.headers?.['x-forwarded-for'] || '').trim();
  if (xffRaw) {
    const chain = xffRaw
      .split(',')
      .map((part) => normalizeIp(part))
      .filter(Boolean);
    for (let i = chain.length - 1; i >= 0; i -= 1) {
      if (!isIpInList(chain[i], trustedProxyMatchers)) {
        return { ip: chain[i], isInternalServerCall: false };
      }
    }
    if (chain.length) return { ip: chain[0], isInternalServerCall: false };
  }

  const realIp = normalizeIp(req.headers?.['x-real-ip']);
  if (realIp) return { ip: realIp, isInternalServerCall: false };

  // Trusted Docker/loopback peer without any proxy headers = direct server-to-server call (e.g. Student PHP).
  return { ip: peerIp, isInternalServerCall: true };
}

function normalizePathname(req) {
  const raw = String(req.originalUrl || req.url || req.path || '/').split('?')[0];
  let path = raw || '/';
  while (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  return path;
}

const STUDENT_READ_PATTERNS = [
  /^\/health$/,
  /^\/ready$/,
  /^\/uploads\//,
  /^\/api\/v1\/uploads\/hls\/[^/]+\/[^/]+$/,
  /^\/api\/v1\/public\/certificates(?:\/|$)/,
  /^\/api\/v1\/settings\/runtime-config$/,
  /^\/api\/v1\/auth\/avatars\/[^/]+$/,
  /^\/api\/v1\/courses\/thumbnails\/[^/]+$/,
  /^\/api\/v1\/quizzes\/images\/[^/]+$/,
  /^\/api\/v1\/material-workflow\/published\/[^/]+\/file$/,
  /^\/api\/v1\/certificates$/,
  /^\/api\/v1\/certificates\/[^/]+\/(?:qr|file)$/,
  /^\/api\/v1\/scorm\/packages$/,
  /^\/api\/v1\/scorm\/content\/[^/]+\/.+$/,
  /^\/api\/v1\/scorm\/runtime\/[^/]+$/,
  /^\/api\/v1\/forum\/events$/,
  /^\/api\/v1\/forum\/courses\/[^/]+\/sessions\/[^/]+$/,
  /^\/api\/v1\/forum\/threads\/[^/]+$/,
  /^\/api\/v1\/forum\/uploads\/[^/]+$/,
  /^\/api\/v1\/notifications$/,
  /^\/api\/v1\/notifications\/unread-count$/,
  /^\/api\/v1\/notifications\/events$/,
  /^\/api\/v1\/notifications\/uploads\/[^/]+$/,
  /^\/api\/v1\/notifications\/push\/vapid-public-key$/,
  /^\/api\/v1\/support-chat\/presence$/,
  /^\/api\/v1\/support-chat\/messages$/,
  /^\/api\/v1\/support-chat\/attachments\/[^/]+$/,
  /^\/api\/v1\/support-chat\/stream$/,
];

const STUDENT_POST_PATTERNS = [
  /^\/api\/v1\/scorm\/runtime\/[^/]+$/,
  /^\/api\/v1\/scorm\/xapi\/statements$/,
  /^\/api\/v1\/forum\/courses\/[^/]+\/sessions\/[^/]+\/threads$/,
  /^\/api\/v1\/forum\/threads\/[^/]+\/replies$/,
  /^\/api\/v1\/forum\/likes$/,
  /^\/api\/v1\/notifications\/read-all$/,
  /^\/api\/v1\/notifications\/[^/]+\/read$/,
  /^\/api\/v1\/notifications\/push\/subscribe$/,
  /^\/api\/v1\/notifications\/push\/unsubscribe$/,
  /^\/api\/v1\/support-chat\/messages$/,
  /^\/api\/v1\/auth\/logout$/,
  /^\/api\/v1\/auth\/refresh$/,
];

const STUDENT_DELETE_PATTERNS = [/^\/api\/v1\/notifications$/, /^\/api\/v1\/notifications\/[^/]+$/];

function isStudentOrPublicEndpoint(method, pathname) {
  const m = String(method || '').toUpperCase();
  if (m === 'OPTIONS') return true;
  if (m === 'GET' || m === 'HEAD') return STUDENT_READ_PATTERNS.some((re) => re.test(pathname));
  if (m === 'POST') return STUDENT_POST_PATTERNS.some((re) => re.test(pathname));
  if (m === 'DELETE') return STUDENT_DELETE_PATTERNS.some((re) => re.test(pathname));
  return false;
}

function createAdminNetworkGuard(options = {}) {
  const allowedRaw = options.allowedIps ?? env.ADMIN_ALLOWED_IPS;
  const trustedRaw = options.trustedProxies ?? env.TRUSTED_PROXY_IPS ?? DEFAULT_TRUSTED_PROXIES;
  const allowedMatchers = compileIpList(allowedRaw);
  const trustedProxyMatchers = compileIpList(trustedRaw);

  if (!allowedMatchers.length) {
    return (_req, _res, next) => next();
  }

  return function adminNetworkGuard(req, res, next) {
    const pathname = normalizePathname(req);
    if (isStudentOrPublicEndpoint(req.method, pathname)) return next();

    const { ip, isInternalServerCall } = resolveEffectiveClientIp(req, trustedProxyMatchers);
    if (isInternalServerCall || isIpInList(ip, allowedMatchers)) return next();

    logAppEvent({
      level: 'WARNING',
      action: 'ADMIN_IP_BLOCKED',
      resource: 'NETWORK',
      message: `Blocked ${req.method} ${pathname} from ${ip || 'unknown'}`,
    });

    if (wantsHtml(req)) return sendErrorPage(res, 404, NOT_FOUND_HTML_MESSAGE);
    return res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: NOT_FOUND_API_MESSAGE,
      },
    });
  };
}

module.exports = {
  normalizeIp,
  compileIpList,
  isIpInList,
  resolveEffectiveClientIp,
  isStudentOrPublicEndpoint,
  createAdminNetworkGuard,
};
