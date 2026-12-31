const http = require('node:http');
const express = require('express');
const {
  compileIpList,
  isIpInList,
  resolveEffectiveClientIp,
  isStudentOrPublicEndpoint,
  createAdminNetworkGuard,
} = require('../../src/middleware/admin-network');

function sendReq(port, path, { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => resolve({ status: res.statusCode, text: body, headers: res.headers }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('admin-network IP allowlist middleware', () => {
  test('matches IPv4, CIDR subnets, IPv6 loopback, and IPv4-mapped IPv6', () => {
    const matchers = compileIpList('127.0.0.1, ::1, 10.115.86.0/24, 114.10.113.146');
    expect(isIpInList('127.0.0.1', matchers)).toBe(true);
    expect(isIpInList('::1', matchers)).toBe(true);
    expect(isIpInList('10.115.86.149', matchers)).toBe(true);
    expect(isIpInList('::ffff:10.115.86.22', matchers)).toBe(true);
    expect(isIpInList('114.10.113.146', matchers)).toBe(true);
    expect(isIpInList('10.115.87.10', matchers)).toBe(false);
    expect(isIpInList('180.250.10.5', matchers)).toBe(false);
  });

  test('ignores spoofed CF-Connecting-IP and X-Forwarded-For from untrusted peers', () => {
    const trusted = compileIpList('127.0.0.1,::1,172.16.0.0/12');
    const req = {
      socket: { remoteAddress: '192.168.1.50' },
      headers: {
        'cf-connecting-ip': '114.10.113.146',
        'x-forwarded-for': '114.10.113.146',
      },
    };
    expect(resolveEffectiveClientIp(req, trusted)).toEqual({
      ip: '192.168.1.50',
      isInternalServerCall: false,
    });
  });

  test('honors CF-Connecting-IP and treats headerless Docker peers as internal server calls', () => {
    const trusted = compileIpList('127.0.0.1,::1,172.16.0.0/12');
    expect(
      resolveEffectiveClientIp(
        {
          socket: { remoteAddress: '172.18.0.8' },
          headers: { 'cf-connecting-ip': '180.250.10.5' },
        },
        trusted
      )
    ).toEqual({ ip: '180.250.10.5', isInternalServerCall: false });

    expect(
      resolveEffectiveClientIp(
        {
          socket: { remoteAddress: '172.18.0.7' },
          headers: {},
        },
        trusted
      )
    ).toEqual({ ip: '172.18.0.7', isInternalServerCall: true });
  });

  test('allows Student/public routes and blocks Admin/Staff routes outside allowlist', () => {
    expect(isStudentOrPublicEndpoint('GET', '/health')).toBe(true);
    expect(isStudentOrPublicEndpoint('GET', '/api/v1/public/certificates/verify/abc')).toBe(true);
    expect(isStudentOrPublicEndpoint('GET', '/api/v1/forum/courses/DX-1/sessions/S1')).toBe(true);
    expect(isStudentOrPublicEndpoint('POST', '/api/v1/support-chat/messages')).toBe(true);
    expect(isStudentOrPublicEndpoint('GET', '/api/v1/material-workflow/published/12/file')).toBe(true);
    expect(isStudentOrPublicEndpoint('GET', '/api/v1/notifications/unread-count')).toBe(true);
    expect(isStudentOrPublicEndpoint('GET', '/api/v1/certificates/5/file')).toBe(true);

    expect(isStudentOrPublicEndpoint('GET', '/api/v1/users')).toBe(false);
    expect(isStudentOrPublicEndpoint('GET', '/api/v1/dashboard')).toBe(false);
    expect(isStudentOrPublicEndpoint('GET', '/api/v1/forum/management/courses')).toBe(false);
    expect(isStudentOrPublicEndpoint('POST', '/api/v1/notifications')).toBe(false);
    expect(isStudentOrPublicEndpoint('POST', '/api/v1/notifications/run-reminders')).toBe(false);
    expect(isStudentOrPublicEndpoint('GET', '/api/v1/support-chat/conversations')).toBe(false);
    expect(isStudentOrPublicEndpoint('POST', '/api/v1/scorm/packages')).toBe(false);
    expect(isStudentOrPublicEndpoint('POST', '/api/v1/auth/login')).toBe(false);
    expect(isStudentOrPublicEndpoint('POST', '/api/v1/auth/internal/send-2fa-otp')).toBe(false);
    expect(isStudentOrPublicEndpoint('GET', '/metrics')).toBe(false);
  });

  test('HTTP middleware blocks outsiders via proxied student nginx and allows Wi-Fi/internal callers', async () => {
    const app = express();
    app.use(
      createAdminNetworkGuard({
        allowedIps: '127.0.0.1,::1,10.115.86.0/24,114.10.113.146',
        trustedProxies: '127.0.0.1,::1,172.16.0.0/12',
      })
    );
    app.get('/api/v1/users', (_req, res) => res.json({ ok: true }));
    app.get('/api/v1/forum/threads/1', (_req, res) => res.json({ ok: true }));
    app.post('/api/v1/auth/login', (_req, res) => res.json({ ok: true }));

    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const { port } = server.address();

    try {
      // Outsider via Cloudflare Tunnel -> stealth 404 JSON (no Wi-Fi/admin disclosure)
      const blocked = await sendReq(port, '/api/v1/users', { headers: { 'CF-Connecting-IP': '180.250.10.5' } });
      expect(blocked.status).toBe(404);
      expect(JSON.parse(blocked.text)?.error?.code).toBe('NOT_FOUND');
      expect(blocked.text).not.toMatch(/wi-fi|admin\/backend/i);

      // Outsider requesting HTML -> stealth 404 HTML page
      const blockedHtml = await sendReq(port, '/api/v1/users', {
        headers: { Accept: 'text/html', 'CF-Connecting-IP': '180.250.10.5' },
      });
      expect(blockedHtml.status).toBe(404);
      expect(blockedHtml.text).toContain('Halaman Tidak Ditemukan');
      expect(blockedHtml.text).not.toMatch(/wi-fi|admin\/backend/i);

      // Outsider calling Student route -> 200 OK
      const studentOk = await sendReq(port, '/api/v1/forum/threads/1', {
        headers: { 'CF-Connecting-IP': '180.250.10.5' },
      });
      expect(studentOk.status).toBe(200);

      // Allowed public Wi-Fi IP via Cloudflare Tunnel -> 200 OK
      const wifiPubOk = await sendReq(port, '/api/v1/users', {
        headers: { 'CF-Connecting-IP': '114.10.113.146' },
      });
      expect(wifiPubOk.status).toBe(200);

      // Allowed LAN Wi-Fi IP via nginx X-Forwarded-For -> 200 OK
      const wifiLanOk = await sendReq(port, '/api/v1/users', {
        headers: { 'X-Forwarded-For': '10.115.86.149' },
      });
      expect(wifiLanOk.status).toBe(200);

      // Direct internal server-to-server call (no forwarding headers) -> 200 OK
      const internalOk = await sendReq(port, '/api/v1/auth/login', { method: 'POST' });
      expect(internalOk.status).toBe(200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
