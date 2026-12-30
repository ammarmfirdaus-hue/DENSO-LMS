const net = require('node:net');
const express = require('express');
const AdmZip = require('adm-zip');
const originalFetch = global.fetch;

const mockReq = {
  input: jest.fn(function () {
    return this;
  }),
  query: jest.fn(async () => ({ recordset: [] })),
};
const mockPool = {
  connected: true,
  request: jest.fn(() => mockReq),
};

jest.mock('../../src/config/database', () => ({
  sql: {
    Bit: 'Bit',
    BigInt: 'BigInt',
    Int: 'Int',
    Numeric: jest.fn(() => 'Numeric'),
    VarChar: jest.fn(() => 'VarChar'),
    NVarChar: jest.fn(() => 'NVarChar'),
    MAX: 'MAX',
  },
  pool: mockPool,
}));

jest.mock('../../src/middleware/auth', () => ({
  authenticate: (req, _res, next) => {
    req.user = { sub: 'ADM01', role: 'admin', name: 'Admin Test', permissions: ['materials.submit', 'courses.create'] };
    next();
  },
  requirePermission: () => (_req, _res, next) => next(),
}));

const redisStore = require('../../src/services/redis-store');
const objectStorage = require('../../src/services/media/object-storage');
const malwareScan = require('../../src/services/security/malware-scan');
const hlsTranscoder = require('../../src/services/media/hls-transcoder');
const metrics = require('../../src/services/metrics');
const sentry = require('../../src/services/sentry');
const { buildOpenApiSpec } = require('../../src/openapi/spec');
const certificateQr = require('../../src/services/certificate-qr');
const recertJob = require('../../src/services/jobs/recertification-job');
const scormService = require('../../src/services/scorm-service');
const publicVerifyRouter = require('../../src/routes/public-verify');
const scormRouter = require('../../src/routes/scorm');

async function callRoute(router, method, url, body = null) {
  const app = express();
  app.use(express.json());
  app.use('/', router);
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', async () => {
      try {
        const addr = server.address();
        const opts = { method, headers: {} };
        if (body !== null) {
          opts.headers['Content-Type'] = 'application/json';
          opts.body = JSON.stringify(body);
        }
        const res = await fetch(`http://127.0.0.1:${addr.port}${url}`, opts);
        const json = await res.json().catch(() => null);
        resolve({ status: res.status, body: json });
      } catch (err) {
        reject(err);
      } finally {
        server.close();
      }
    });
  });
}

describe('Redis fallback store, metrics, sentry & OpenAPI spec', () => {
  test('createRedisRateLimitStore tracks counts locally in test mode and resets keys', async () => {
    const store = redisStore.createRedisRateLimitStore('test:rl:');
    store.init({ windowMs: 30_000 });
    const hit1 = await store.increment('ip1');
    const hit2 = await store.increment('ip1');
    expect(hit1.totalHits).toBe(1);
    expect(hit2.totalHits).toBe(2);
    await store.decrement('ip1');
    await store.resetKey('ip1');
    const ping = await redisStore.pingRedis();
    expect(ping.ok).toBe(true);
  });

  test('metrics normalizes dynamic IDs and renders Prometheus exposition output', () => {
    expect(metrics.normalizeMetricRoute('/api/v1/courses/12345/detail')).toBe('/api/v1/courses/:id');
    metrics.recordHttpMetric('GET', '/api/v1/courses/99', 200, 42);
    metrics.recordHttpMetric('POST', '/api/v1/auth/login', 401, 15);
    const out = metrics.renderPrometheusMetrics({ queuedJobs: 1, runningJobs: 0, sqlserverUp: 1, redisUp: 0 });
    expect(out).toContain('http_requests_total');
    expect(out).toContain('http_errors_total');
    expect(out).toContain('lms_db_sqlserver_up 1');
  });

  test('sentry parses DSN, builds event payload, and OpenAPI renders HTML & JSON', () => {
    expect(sentry.parseSentryDsn('')).toBeNull();
    const parsed = sentry.parseSentryDsn('https://pub123@o1.ingest.sentry.io/45');
    expect(parsed.envelopeUrl).toBe('https://o1.ingest.sentry.io/api/45/envelope/');
    const ev = sentry.buildSentryEventPayload(new Error('Boom'), { path: '/api/v1/test?x=1', action: 'TEST' });
    expect(ev.request.url).toBe('/api/v1/test');

    const spec = buildOpenApiSpec('/api/v1');
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.paths['/public/certificates/verify/{code}']).toBeDefined();
  });
});

describe('Object storage, malware scan & HLS helpers', () => {
  const prevEnv = { ...process.env };
  afterEach(() => {
    Object.assign(process.env, prevEnv);
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('object-storage signs SigV4 presigned URLs and executes mock PUT/DELETE', async () => {
    const env = require('../../src/config/env');
    env.S3_ENDPOINT = 'https://minio.local:9000';
    env.S3_BUCKET = 'denso-bucket';
    env.S3_ACCESS_KEY = 'minioadmin';
    env.S3_SECRET_KEY = 'miniosecret';

    const signed = objectStorage.signS3PresignedUrl({
      method: 'PUT',
      key: 'materials/doc.pdf',
      contentType: 'application/pdf',
    });
    expect(signed).toContain('X-Amz-Algorithm=AWS4-HMAC-SHA256');
    expect(signed).toContain('/denso-bucket/materials/doc.pdf');

    global.fetch = jest.fn(async () => ({ ok: true, status: 200 }));
    const putRes = await objectStorage.putObjectBuffer('materials/doc.pdf', Buffer.from('hello'), 'text/plain');
    expect(putRes.stored).toBe(true);
    expect(await objectStorage.deleteObject('materials/doc.pdf')).toBe(true);
  });

  test('malware-scan blocks EICAR/MZ/ELF and communicates with TCP clamd socket', async () => {
    expect((await malwareScan.scanBufferForMalware(Buffer.from(malwareScan.EICAR_SIGNATURE))).clean).toBe(false);
    expect(malwareScan.detectDangerousBinarySignature(Buffer.from([0x4d, 0x5a, 0x90]))).toBe('Win.Executable.MZ');
    expect(malwareScan.detectDangerousBinarySignature(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))).toBe(
      'Unix.Executable.ELF'
    );
    expect((await malwareScan.scanBufferForMalware(Buffer.from('%PDF-1.4 clean pdf'))).clean).toBe(true);

    // Real TCP server simulating clamd OK and FOUND responses
    let nextReply = 'stream: OK\0';
    const srv = net.createServer((sock) => {
      const chunks = [];
      sock.on('data', (chunk) => {
        chunks.push(chunk);
        const total = Buffer.concat(chunks);
        if (total.length >= 4 && total.subarray(-4).equals(Buffer.alloc(4, 0))) {
          sock.end(nextReply);
        }
      });
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const { port } = srv.address();

    const okScan = await malwareScan.scanBufferViaClamd(Buffer.from('clean payload'), '127.0.0.1', port, 2000);
    expect(okScan).toEqual({ clean: true, engine: 'clamav' });

    nextReply = 'stream: Win.Test.EICAR_HDB-1 FOUND\0';
    const infected = await malwareScan.scanBufferViaClamd(Buffer.from('bad payload'), '127.0.0.1', port, 2000);
    expect(infected.clean).toBe(false);
    expect(infected.virus).toContain('EICAR');
    srv.close();
  });

  test('hls-transcoder sanitizes target dir and generates dual-bitrate ffmpeg args', async () => {
    expect(hlsTranscoder.safeHlsDir('../etc')).toBeTruthy();
    const args = hlsTranscoder.buildFfmpegArgs('/in/video.mp4', '/out/mat_1');
    expect(args).toContain('master.m3u8');
    expect(args.join(' ')).toContain('360');
    await expect(
      hlsTranscoder.transcodeVideoToHls({ submissionId: 1, sourceFilePath: '/nonexistent/video.mp4' })
    ).rejects.toThrow();
  });
});

describe('QR certificates, public verify, recertification & SCORM/xAPI', () => {
  test('certificate-qr generates SVG, verification URLs & masked NPKs', async () => {
    const code = certificateQr.generateVerificationCode();
    expect(code).toMatch(/^DLS-[A-F0-9]{12}$/);
    expect(certificateQr.buildVerificationUrl(code)).toContain(`/verify/${code}`);
    expect(certificateQr.maskEmployeeNpk('123456')).toBe('12**56');
    const svg = await certificateQr.generateQrSvg('https://example.test/verify/DLS-1');
    expect(svg).toContain('<svg');
  });

  test('public-verify route validates codes, returns 404, valid, and expired statuses', async () => {
    const bad = await callRoute(publicVerifyRouter, 'GET', '/verify/bad');
    expect(bad.status).toBe(400);

    mockReq.query.mockResolvedValueOnce({ recordset: [] });
    const missing = await callRoute(publicVerifyRouter, 'GET', '/verify/DLS-ABCDEF12');
    expect(missing.status).toBe(404);

    mockReq.query.mockResolvedValueOnce({
      recordset: [
        {
          certificate_id: 7,
          student_npk: '998877',
          student_name: 'Budi Santoso',
          title: 'Safety K3',
          award_type: 'certificate',
          certificate_no: 'CERT-01',
          course_title: 'Basic K3',
          course_code: 'DX-K3',
          issued_by_name: 'Admin',
          issued_at: new Date().toISOString(),
          expires_at: new Date(Date.now() - 86400_000).toISOString(),
          verification_code: 'DLS-12345678',
        },
      ],
    });
    const expired = await callRoute(publicVerifyRouter, 'GET', '/verify/DLS-12345678');
    expect(expired.status).toBe(200);
    expect(expired.body.valid).toBe(false);
    expect(expired.body.expired).toBe(true);
    expect(expired.body.certificate.recipient_npk_masked).toBe('99**77');
  });

  test('recertification worker processes expiring certificates and sends notifications', async () => {
    mockReq.query
      .mockResolvedValueOnce({
        recordset: [
          {
            certificate_id: 5,
            student_npk: 'EMP99',
            student_name: 'Siti',
            title: 'ISO 9001',
            course_id: 2,
            course_title: 'ISO Awareness',
            expires_at: new Date(Date.now() + 5 * 86400_000).toISOString(),
          },
        ],
      })
      .mockResolvedValueOnce({ rowsAffected: [1] })
      .mockResolvedValueOnce({ rowsAffected: [1] });

    const stats = await recertJob.processExpiringCertificates(30);
    expect(stats.processed).toBe(1);
    expect(stats.notified).toBe(1);
  });

  test('scorm-service parses imsmanifest, blocks traversal/EICAR, and extracts valid zip', async () => {
    const parsed = scormService.parseImsManifestXml(
      '<manifest><metadata><schemaversion>2004 4th Edition</schemaversion></metadata><organizations><organization><title>Safety 2004</title></organization></organizations><resources><resource href="player/start.html"/></resources></manifest>'
    );
    expect(parsed.scormVersion).toBe('2004');
    expect(parsed.launchHref).toBe('player/start.html');
    expect(scormService.resolveScormAssetPath('pkg_demo', '../secret')).toBeNull();

    const zip = new AdmZip();
    zip.addFile(
      'imsmanifest.xml',
      Buffer.from('<manifest><resources><resource href="index.html"/></resources></manifest>')
    );
    zip.addFile('index.html', Buffer.from('<html><title>SCORM</title><body>OK</body></html>'));
    const extracted = await scormService.extractScormZipPackage(zip.toBuffer(), 'Module SCORM');
    expect(extracted.scormVersion).toBe('1.2');
    expect(extracted.launchHref).toBe('index.html');

    const badZip = new AdmZip();
    badZip.addFile('payload.exe', Buffer.from('MZ'));
    await expect(scormService.extractScormZipPackage(badZip.toBuffer())).rejects.toThrow(/Ekstensi/i);
  });

  test('scorm router handles packages, runtime CMI commit, and xAPI statements', async () => {
    mockReq.query.mockResolvedValueOnce({ recordset: [{ package_id: 1, title: 'SCORM K3' }] });
    const listRes = await callRoute(scormRouter, 'GET', '/packages');
    expect(listRes.status).toBe(200);
    expect(listRes.body.packages).toHaveLength(1);

    mockReq.query.mockResolvedValueOnce({ rowsAffected: [1] });
    const commitRes = await callRoute(scormRouter, 'POST', '/runtime/1', {
      lessonStatus: 'completed',
      scoreRaw: 90,
      cmi: { 'cmi.core.lesson_status': 'completed' },
    });
    expect(commitRes.status).toBe(200);
    expect(commitRes.body.ok).toBe(true);

    mockReq.query.mockResolvedValueOnce({ rowsAffected: [1] });
    const xapiRes = await callRoute(scormRouter, 'POST', '/xapi/statements', {
      verbId: 'http://adlnet.gov/expapi/verbs/completed',
      objectId: 'urn:denso:course:1',
      result: { score: { raw: 95 }, completion: true },
    });
    expect(xapiRes.status).toBe(201);
  });
});
