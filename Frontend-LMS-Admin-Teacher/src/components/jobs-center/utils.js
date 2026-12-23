export const activeStatuses = new Set(['queued', 'running', 'stopping']);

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
  records_delete: 'Hapus Data Massal',
  enrollments_decision: 'Persetujuan Course',
  notifications_broadcast: 'Notifikasi Broadcast',
  backup_restore: 'Pemulihan Data Backup',
  demo_account_email: 'Email Akun Demo',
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

export function mergeJobSnapshot(previous, incoming) {
  if (!previous) return incoming;
  if (!incoming) return previous;
  if (Number(previous.job_id) !== Number(incoming.job_id)) return incoming;
  return { ...previous, ...incoming };
}

// Deduplicates and keeps the latest 40 job log events sorted chronologically by event_id.
export function mergeJobEvents(previous, incoming) {
  const events = new Map();
  [...incoming, ...previous].forEach((event) => events.set(String(event.event_id), event));
  return [...events.values()]
    .sort((first, second) => Number(first.event_id) - Number(second.event_id))
    .slice(-40);
}

export function labelEvent(event) {
  if (event.item_status === 'completed') return 'Selesai';
  if (event.item_status === 'failed') return 'Gagal';
  if (event.item_status === 'stopped') return 'Dihentikan';
  return 'Diproses';
}

