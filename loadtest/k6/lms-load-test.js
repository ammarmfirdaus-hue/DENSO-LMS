// ============================================================================
// DENSO-LMS — k6 load test (CI & staging)
// ----------------------------------------------------------------------------
// Simulates hundreds of concurrent users across two scenarios:
//   1. login_burst  : ramp 0 -> 100+ VUs (measures bcrypt & JWT overhead)
//   2. browse       : 100 constant VUs querying primary read endpoints
//
// Prerequisites: install k6 (https://k6.io/docs/get-started/installation/)
// Usage:
//   k6 run loadtest/k6/lms-load-test.js
//   BASE_URL=http://127.0.0.1:3001 VUS=150 k6 run loadtest/k6/lms-load-test.js
//
// Thresholds match healthy SLOs: p95 < 500 ms, error rate < 1%.
// ============================================================================
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:3001';
const NPK = __ENV.NPK || '100001';
const PASSWORD = __ENV.PASSWORD || '1988-04-12';

const loginDuration = new Trend('login_duration', true);
const apiDuration = new Trend('api_duration', true);
const errorRate = new Rate('errors');

const JSON_HEADERS = { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } };

export const options = {
  scenarios: {
    // Phase 1: login burst measuring bcrypt CPU load and JWT issuance.
    login_burst: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 100 },
        { duration: '60s', target: 100 },
        { duration: '30s', target: 0 }
      ],
      exec: 'loginScenario'
    },
    // Phase 2: steady browsing load overlapping with logins.
    browse: {
      executor: 'constant-vus',
      vus: 100,
      duration: '2m',
      startTime: '30s',
      exec: 'browseScenario'
    }
  },
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
    errors: ['rate<0.01'],
    login_duration: ['p(95)<800'],
    api_duration: ['p(95)<500']
  }
};

// Weighted read endpoints returning HTTP 200 for authenticated users.
const BROWSE_ENDPOINTS = [
  '/api/v1/courses',
  '/api/v1/dashboard/summary',
  '/api/v1/notifications',
  '/api/v1/certificates',
  '/api/v1/auth/me'
];

// Performs a login request and records latency and status checks.
function login() {
  const res = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ npk: NPK, password: PASSWORD }),
    JSON_HEADERS
  );
  loginDuration.add(res.timings.duration);
  const ok = check(res, {
    'login status 200': (r) => r.status === 200,
    'login has token': (r) => {
      try { return Boolean(r.json('token')); } catch { return false; }
    }
  });
  errorRate.add(!ok);
  return res;
}

// Exercises standalone login traffic.
export function loginScenario() {
  login();
  sleep(1);
}

// Authenticates once per iteration and queries a random read endpoint.
export function browseScenario() {
  const res = login();
  let token = null;
  try { token = res.json('token'); } catch { token = null; }
  if (!token) { sleep(1); return; }

  const params = { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } };
  const endpoint = BROWSE_ENDPOINTS[Math.floor(Math.random() * BROWSE_ENDPOINTS.length)];
  const api = http.get(`${BASE_URL}${endpoint}`, params);
  apiDuration.add(api.timings.duration);
  const ok = check(api, { 'browse status 200': (r) => r.status === 200 });
  errorRate.add(!ok);
  sleep(0.5);
}
