export const activeStatuses = new Set(['queued', 'running', 'stopping']);
export const IDLE_AUTO_DISMISS_MS = 60_000;

export const statusLabels = {
  queued: 'Menunggu antrean',
  running: 'Sedang berjalan',
  stopping: 'Menghentikan antrean…',
  stopped: 'Dihentikan',
  completed: 'Selesai',
  completed_with_errors: 'Selesai dengan kendala',
  failed: 'Gagal',
};

export const jobTypeLabels = {
  users: 'Kelola Pengguna',
  user_import: 'Impor Pengguna',
  records_delete: 'Hapus Data Massal',
  enrollments_decision: 'Persetujuan Course',
  notifications_broadcast: 'Notifikasi Broadcast',
  backup_restore: 'Pemulihan Data Backup',
  demo_account_email: 'Email Akun Demo',
  video_hls_transcode: 'Konversi Video HLS',
};

export const positionStorageKey = 'dls_jobs_center_position';

export function loadPosition() {
  try {
    const value = JSON.parse(localStorage.getItem(positionStorageKey) || 'null');
    return Number.isFinite(value?.left) && Number.isFinite(value?.top) ? { left: value.left, top: value.top } : null;
  } catch {
    return null;
  }
}

// Clamps floating panel coordinates so the widget stays inside the viewport with a 12px margin.
export function clampPosition(left, top, element) {
  const margin = 12;
  const rect = element?.getBoundingClientRect();
  const width = rect?.width || Math.min(416, window.innerWidth - margin * 2);
  const height = rect?.height || Math.min(240, window.innerHeight - margin * 2);
  return {
    left: Math.max(margin, Math.min(left, window.innerWidth - width - margin)),
    top: Math.max(margin, Math.min(top, window.innerHeight - height - margin)),
  };
}

function nonNegInt(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.trunc(num) : 0;
}

// Returns normalized, bounds-safe progress metrics for any job snapshot.
export function normalizeJobProgress(job) {
  const total = nonNegInt(job?.total_items);
  const success = nonNegInt(job?.success_count);
  const failure = nonNegInt(job?.failure_count);
  const rawProcessed = Math.max(nonNegInt(job?.processed_items), success + failure);
  const processed = total > 0 ? Math.min(total, rawProcessed) : rawProcessed;
  const percent = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 0;
  return { total, processed, success, failure, percent };
}

// Resolves the local monotonic settlement timestamp using server-relative idle_ms when available
// so host-vs-DB container clock skew cannot prematurely expire a freshly finished job.
export function getJobSettledAtMs(job, observedAtMs = null) {
  if (observedAtMs) return observedAtMs;
  const serverIdleMs = Number(job?.idle_ms);
  if (Number.isFinite(serverIdleMs) && serverIdleMs >= 0) {
    return Date.now() - serverIdleMs;
  }
  const raw = job?.finished_at || job?.updated_at;
  if (raw) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

export function mergeJobSnapshot(previous, incoming) {
  if (!previous) return incoming;
  if (!incoming) return previous;
  if (Number(previous.job_id) !== Number(incoming.job_id)) return incoming;

  const prevTotal = nonNegInt(previous.total_items);
  const nextTotal = Math.max(prevTotal, nonNegInt(incoming.total_items));
  const nextSuccess = Math.max(nonNegInt(previous.success_count), nonNegInt(incoming.success_count));
  const nextFailure = Math.max(nonNegInt(previous.failure_count), nonNegInt(incoming.failure_count));
  const rawProcessed = Math.max(
    nonNegInt(previous.processed_items),
    nonNegInt(incoming.processed_items),
    nextSuccess + nextFailure
  );
  const nextProcessed = nextTotal > 0 ? Math.min(nextTotal, rawProcessed) : rawProcessed;

  const prevActive = activeStatuses.has(previous.status);
  const nextActive = activeStatuses.has(incoming.status);
  const wasResumed = !prevActive && nextActive && incoming.finished_at == null;
  const status = !prevActive && nextActive && !wasResumed ? previous.status : incoming.status || previous.status;

  return {
    ...previous,
    ...incoming,
    total_items: nextTotal,
    processed_items: nextProcessed,
    success_count: nextSuccess,
    failure_count: nextFailure,
    status,
  };
}

// Deduplicates and keeps the latest 40 job log events sorted chronologically by event_id.
export function mergeJobEvents(previous, incoming) {
  const events = new Map();
  [...incoming, ...previous].forEach((event) => events.set(String(event.event_id), event));
  return [...events.values()].sort((first, second) => Number(first.event_id) - Number(second.event_id)).slice(-40);
}

export function labelEvent(event) {
  if (event.item_status === 'completed') return 'Selesai';
  if (event.item_status === 'failed') return 'Gagal';
  if (event.item_status === 'stopped') return 'Dihentikan';
  return 'Diproses';
}
