export const FIELD_CLASS =
  'h-10 w-full rounded-lg border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

export const TEXTAREA_CLASS =
  'w-full resize-y rounded-lg border border-outline bg-surface-lowest p-3 text-sm leading-6 text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

export const THREAD_STATUS_META = {
  visible: { badge: 'open', label: 'Terbuka' },
  locked: { badge: 'locked', label: 'Ditutup' },
  hidden: { badge: 'hidden', label: 'Disembunyikan' },
};

export function sessionKey(item) {
  return item ? `${item.course_code}:${item.session_code}` : '';
}

export function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '' : date.toLocaleString('id-ID');
}

// Formats an ISO timestamp into a concise Indonesian relative time string, falling back after 7 days.
export function formatRelativeDate(value) {
  if (!value) return 'Belum ada aktivitas';
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return 'Belum ada aktivitas';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function normalizeCategoryLabel(category) {
  if (!category) return 'Umum';
  if (category === 'Wajib') return 'Mandatory';
  if (category === 'Pilihan' || category === 'Opsional') return 'Opsional';
  return category;
}

export function isMandatoryCategory(category) {
  return String(category || '').toLowerCase() === 'wajib';
}

// Aggregates flat session rows from /forum/management/courses into course cards with combined metrics.
export function groupSessionsByCourse(sessions = []) {
  const map = new Map();

  sessions.forEach((item) => {
    const existing = map.get(item.course_code) || {
      course_code: item.course_code,
      course_title: item.course_title,
      course_description: item.course_description || '',
      category: item.category || 'Opsional',
      thumbnail_path: item.thumbnail_path || '',
      assigned_trainer_name: item.assigned_trainer_name || '',
      sessions: [],
      threads_count: 0,
      unanswered_count: 0,
      locked_count: 0,
      open_sessions_count: 0,
      last_activity_at: null,
    };

    const threadCount = Number(item.threads_count || 0);
    const unansweredCount = Number(item.unanswered_count || 0);
    const lockedCount = Number(item.locked_count || 0);

    existing.sessions.push({
      ...item,
      threads_count: threadCount,
      unanswered_count: unansweredCount,
      locked_count: lockedCount,
    });
    existing.threads_count += threadCount;
    existing.unanswered_count += unansweredCount;
    existing.locked_count += lockedCount;
    if (item.is_open) existing.open_sessions_count += 1;

    if (item.last_activity_at) {
      const nextTs = new Date(item.last_activity_at).getTime();
      const prevTs = existing.last_activity_at ? new Date(existing.last_activity_at).getTime() : 0;
      if (!Number.isNaN(nextTs) && nextTs > prevTs) {
        existing.last_activity_at = item.last_activity_at;
      }
    }

    map.set(item.course_code, existing);
  });

  return [...map.values()].sort((a, b) => {
    if (b.unanswered_count !== a.unanswered_count) return b.unanswered_count - a.unanswered_count;
    if (b.threads_count !== a.threads_count) return b.threads_count - a.threads_count;
    return String(a.course_title || '').localeCompare(String(b.course_title || ''), 'id');
  });
}
