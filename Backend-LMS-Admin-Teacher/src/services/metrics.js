// Tracks in-process HTTP request counts, error counts, and latency histogram buckets.
const LATENCY_BUCKETS_MS = [10, 50, 100, 250, 500, 1000, 2500, 5000];

const httpRequestsTotal = new Map();
const httpErrorsTotal = new Map();
let latencyCount = 0;
let latencySumMs = 0;
const latencyBucketCounts = LATENCY_BUCKETS_MS.map(() => 0);

function normalizeMetricRoute(rawUrl) {
  const pathOnly = String(rawUrl || '/').split('?')[0];
  if (!pathOnly.startsWith('/api/v1')) return pathOnly;
  const parts = pathOnly.split('/').slice(0, 5);
  return parts.map((p) => (/^\d+$/.test(p) ? ':id' : p)).join('/') || '/';
}

function recordHttpMetric(method, url, statusCode, durationMs) {
  const route = normalizeMetricRoute(url);
  if (route === '/metrics' || route === '/health' || route === '/ready') return;
  const key = `${String(method || 'GET').toUpperCase()}|${route}|${statusCode}`;
  httpRequestsTotal.set(key, (httpRequestsTotal.get(key) || 0) + 1);
  if (statusCode >= 400) {
    const errKey = String(statusCode);
    httpErrorsTotal.set(errKey, (httpErrorsTotal.get(errKey) || 0) + 1);
  }
  const ms = Math.max(0, Number(durationMs) || 0);
  latencyCount += 1;
  latencySumMs += ms;
  for (let i = 0; i < LATENCY_BUCKETS_MS.length; i += 1) {
    if (ms <= LATENCY_BUCKETS_MS[i]) latencyBucketCounts[i] += 1;
  }
}

function escLabel(value) {
  return String(value || '')
    .replaceAll('\\', String.raw`\\`)
    .replaceAll('"', String.raw`\"`);
}

function renderPrometheusMetrics(extra = {}) {
  const mem = process.memoryUsage();
  const lines = [
    '# HELP http_requests_total Total HTTP requests handled by route and status code.',
    '# TYPE http_requests_total counter',
  ];
  for (const [k, count] of httpRequestsTotal.entries()) {
    const [method, route, status] = k.split('|');
    lines.push(
      `http_requests_total{method="${escLabel(method)}",route="${escLabel(route)}",status="${escLabel(status)}"} ${count}`
    );
  }
  lines.push('# HELP http_errors_total Total HTTP 4xx/5xx error responses.', '# TYPE http_errors_total counter');
  for (const [status, count] of httpErrorsTotal.entries()) {
    lines.push(`http_errors_total{status="${escLabel(status)}"} ${count}`);
  }
  lines.push(
    '# HELP http_request_duration_ms HTTP request latency histogram in milliseconds.',
    '# TYPE http_request_duration_ms histogram'
  );
  for (let i = 0; i < LATENCY_BUCKETS_MS.length; i += 1) {
    lines.push(`http_request_duration_ms_bucket{le="${LATENCY_BUCKETS_MS[i]}"} ${latencyBucketCounts[i]}`);
  }
  lines.push(
    `http_request_duration_ms_bucket{le="+Inf"} ${latencyCount}`,
    `http_request_duration_ms_sum ${latencySumMs.toFixed(2)}`,
    `http_request_duration_ms_count ${latencyCount}`,
    '# HELP process_uptime_seconds Node process uptime in seconds.',
    '# TYPE process_uptime_seconds gauge',
    `process_uptime_seconds ${process.uptime().toFixed(2)}`,
    '# HELP process_resident_memory_bytes Resident set size bytes.',
    '# TYPE process_resident_memory_bytes gauge',
    `process_resident_memory_bytes ${mem.rss}`,
    '# HELP nodejs_heap_used_bytes Node heap used bytes.',
    '# TYPE nodejs_heap_used_bytes gauge',
    `nodejs_heap_used_bytes ${mem.heapUsed}`
  );
  if (typeof extra.queuedJobs === 'number') {
    lines.push(
      '# HELP lms_admin_jobs_queued Queued background jobs.',
      '# TYPE lms_admin_jobs_queued gauge',
      `lms_admin_jobs_queued ${extra.queuedJobs}`
    );
  }
  if (typeof extra.runningJobs === 'number') {
    lines.push(
      '# HELP lms_admin_jobs_running Running background jobs.',
      '# TYPE lms_admin_jobs_running gauge',
      `lms_admin_jobs_running ${extra.runningJobs}`
    );
  }
  if (typeof extra.sqlserverUp === 'number') {
    lines.push(
      '# HELP lms_db_sqlserver_up SQL Server connectivity (1=up, 0=down).',
      '# TYPE lms_db_sqlserver_up gauge',
      `lms_db_sqlserver_up ${extra.sqlserverUp}`
    );
  }
  if (typeof extra.redisUp === 'number') {
    lines.push(
      '# HELP lms_redis_up Redis connectivity (1=up, 0=down).',
      '# TYPE lms_redis_up gauge',
      `lms_redis_up ${extra.redisUp}`
    );
  }
  return `${lines.join('\n')}\n`;
}

module.exports = { normalizeMetricRoute, recordHttpMetric, renderPrometheusMetrics };
