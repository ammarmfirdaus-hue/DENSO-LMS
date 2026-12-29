import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import {
  ArrowLeft,
  Lock,
  LockOpen,
  MessagesSquare,
  Plus,
  UserCheck
} from 'lucide-react';
import Card from '../../components/Card';
import Button from '../../components/Button';
import StatusBadge from '../../components/StatusBadge';
import SearchInput from '../../components/SearchInput';
import ListSkeleton from '../../components/ListSkeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import ForumThreadRow from './ForumThreadRow';
import {
  FIELD_CLASS,
  isMandatoryCategory,
  normalizeCategoryLabel,
  sessionKey
} from './forum-utils';

const STATUS_TABS = [
  { key: 'all', label: 'Semua' },
  { key: 'visible', label: 'Terbuka' },
  { key: 'unanswered', label: 'Belum Dibalas' },
  { key: 'locked', label: 'Ditutup' },
  { key: 'hidden', label: 'Disembunyikan' }
];

// Filters and sorts forum threads cleanly to keep component complexity low.
function filterAndSortForumThreads(threads, statusFilter, searchQuery, sortBy) {
  const q = searchQuery.trim().toLowerCase();
  const list = threads.filter((t) => {
    const repliesCount = Number(t.replies_count || 0);
    if (statusFilter === 'unanswered' && (repliesCount > 0 || t.status !== 'visible')) return false;
    if (statusFilter !== 'all' && statusFilter !== 'unanswered' && t.status !== statusFilter) return false;
    if (!q) return true;
    const text = `${t.title || ''} ${t.body || ''} ${t.author_name || ''}`.toLowerCase();
    return text.includes(q);
  });
  return [...list].sort((a, b) => {
    if (sortBy === 'replies') return Number(b.replies_count || 0) - Number(a.replies_count || 0);
    if (sortBy === 'unanswered') {
      const aUn = a.status === 'visible' && Number(a.replies_count || 0) === 0 ? 1 : 0;
      const bUn = b.status === 'visible' && Number(b.replies_count || 0) === 0 ? 1 : 0;
      if (bUn !== aUn) return bUn - aUn;
    }
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

function getSessionCountBadgeClass(active, hasUnanswered, isRail) {
  if (active) {
    return isRail ? 'bg-primary/15 text-primary dark:bg-red-950/70 dark:text-red-200' : 'bg-white/20 text-white';
  }
  if (hasUnanswered) {
    return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
  }
  return isRail
    ? 'bg-surface-low text-muted dark:bg-[#242424] dark:text-[#9a9a9a]'
    : 'bg-white/80 text-muted dark:bg-[#1a1a1a] dark:text-[#9a9a9a]';
}

// Inside-course forum detail view with session pills, thread filters, hairline feed, and summary rail.
export default function ForumCourseDetail({
  course,
  selectedSession,
  threads,
  details,
  expanded,
  loading,
  busy,
  canParticipate,
  canModerate,
  statusFilter,
  onStatusFilterChange,
  onBack,
  onSelectSession,
  onToggleSession,
  onOpenNewThread,
  onToggleExpand,
  onReply,
  onLike,
  onUpdateThreadStatus
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('latest');

  const counts = useMemo(() => ({
    all: threads.length,
    visible: threads.filter((t) => t.status === 'visible').length,
    unanswered: threads.filter((t) => t.status === 'visible' && Number(t.replies_count || 0) === 0).length,
    locked: threads.filter((t) => t.status === 'locked').length,
    hidden: threads.filter((t) => t.status === 'hidden').length,
    replies: threads.reduce((sum, t) => sum + Number(t.replies_count || 0), 0)
  }), [threads]);

  const filteredThreads = useMemo(
    () => filterAndSortForumThreads(threads, statusFilter, searchQuery, sortBy),
    [threads, statusFilter, searchQuery, sortBy]
  );

  const threadPage = usePagination(filteredThreads, 25);
  const activeKey = sessionKey(selectedSession);

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      {/* Breadcrumb Back */}
      <nav aria-label="Breadcrumb forum" className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <button
          type="button"
          data-dls-action-ignore="true"
          onClick={onBack}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 py-1.5 font-semibold text-on-surface transition hover:border-primary hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
        >
          <ArrowLeft className="size-3.5" />
          <span>Semua Kursus</span>
        </button>
        <span aria-hidden="true">/</span>
        <span className="font-mono font-semibold text-on-surface-variant">{course.course_code}</span>
        <span aria-hidden="true" className="hidden sm:inline">/</span>
        <span className="hidden truncate font-medium text-on-surface sm:inline">{course.course_title}</span>
      </nav>

      {/* Compact Course Forum Banner */}
      <section className="dls-card-surface rounded-xl p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div
              className={`hidden size-16 shrink-0 items-center justify-center rounded-xl text-white sm:flex ${
                isMandatoryCategory(course.category) ? 'bg-[#2a1215]' : 'bg-[#173e67]'
              }`}
              aria-hidden="true"
            >
              <MessagesSquare className="size-6 text-white/90" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-outline/50 bg-surface-low px-2 py-0.5 font-mono text-[11px] font-bold text-on-surface-variant dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#c8c8c8]">
                  {course.course_code}
                </span>
                <StatusBadge
                  status={isMandatoryCategory(course.category) ? 'wajib' : 'pilihan'}
                  label={normalizeCategoryLabel(course.category)}
                />
                {selectedSession && (
                  <StatusBadge
                    status={selectedSession.is_open ? 'open' : 'closed'}
                    label={selectedSession.is_open ? 'Forum Sesi Dibuka' : 'Forum Sesi Ditutup'}
                  />
                )}
              </div>

              <h2 className="mt-1.5 text-lg font-bold leading-snug text-on-surface sm:text-xl">
                {course.course_title}
              </h2>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted sm:text-sm">
                {course.course_description || 'Kelola diskusi, jawab pertanyaan peserta, dan moderasi topik tiap sesi.'}
              </p>
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-muted">
                <UserCheck className="size-3.5 shrink-0" />
                <span>
                  Teacher:{' '}
                  <strong className="font-semibold text-on-surface-variant">
                    {course.assigned_trainer_name || 'Belum ditugaskan'}
                  </strong>
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
            {canModerate && selectedSession && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={onToggleSession}
                icon={selectedSession.is_open ? <Lock className="size-4" /> : <LockOpen className="size-4" />}
              >
                {selectedSession.is_open ? 'Tutup Sesi' : 'Buka Sesi'}
              </Button>
            )}
            {canParticipate && selectedSession && (
              <Button
                type="button"
                variant="primary"
                onClick={onOpenNewThread}
                icon={<Plus className="size-4" />}
              >
                Tambah Topik
              </Button>
            )}
          </div>
        </div>

        {/* Horizontal Session Pills on Mobile/Tablet only (desktop uses clean vertical right rail) */}
        <div className="mt-4 border-t border-outline/50 pt-3.5 xl:hidden dark:border-[#2e2e2e]">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Pilih Sesi ({course.sessions.length})
          </p>
          <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {course.sessions.map((session) => {
              const key = sessionKey(session);
              const active = key === activeKey;
              return (
                <button
                  key={key}
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => onSelectSession(session)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border-primary bg-primary text-white shadow-xs dark:border-[#d71920] dark:bg-[#d71920]'
                      : 'border-outline/70 bg-surface-low text-on-surface-variant hover:border-primary/50 hover:text-on-surface dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#c8c8c8]'
                  }`}
                >
                  {!session.is_open && <Lock className="size-3.5 shrink-0 opacity-80" />}
                  <span className="max-w-[220px] truncate">{session.session_title}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums ${getSessionCountBadgeClass(active, session.unanswered_count > 0, false)}`}
                  >
                    {session.threads_count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main 2-Column Forum Layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_280px] xl:items-start">
        <div className="min-w-0 space-y-4">
          {/* Single Toolbar: Search + Sort + Status Pills */}
          <div className="dls-card-surface space-y-3 rounded-xl p-3.5 sm:p-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_190px]">
              <SearchInput
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClear={() => setSearchQuery('')}
                placeholder="Cari judul, isi diskusi, atau nama pengirim..."
                className={`${FIELD_CLASS} pl-9`}
              />
              <select
                aria-label="Urutkan topik"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="latest">Terbaru</option>
                <option value="unanswered">Belum Dibalas Dulu</option>
                <option value="replies">Balasan Terbanyak</option>
              </select>
            </div>

            <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] sm:flex-wrap sm:pb-0 [&::-webkit-scrollbar]:hidden">
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => onStatusFilterChange(tab.key)}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? 'border-primary/30 bg-primary/10 text-primary dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                        : 'border-outline/60 bg-surface-lowest text-on-surface-variant hover:border-outline dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[10.5px] tabular-nums opacity-80">
                      {counts[tab.key]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hairline-divided Thread List (GitHub Discussions + Discourse style) */}
          {loading || threadPage.listLoading ? (
            <ListSkeleton variant="rows" count={4} />
          ) : null}
          {Boolean(filteredThreads.length) && (
            <Card noPadding className="overflow-hidden">
              <Pagination
                position="top"
                {...threadPage}
                onPageChange={threadPage.setPage}
                onPageSizeChange={threadPage.setPageSize}
                pageSizes={[25, 50, 100, 200]}
              />
            </Card>
          )}

          {!(loading || threadPage.listLoading) && filteredThreads.length > 0 && (
            <div className="dls-card-surface divide-y divide-outline/60 overflow-x-clip rounded-xl dark:divide-[#2e2e2e]">
              {threadPage.pagedItems.map((thread) => (
                <ForumThreadRow
                  key={thread.thread_id}
                  thread={thread}
                  detail={details[thread.thread_id]}
                  isExpanded={expanded === thread.thread_id}
                  sessionIsOpen={Boolean(selectedSession?.is_open)}
                  canParticipate={canParticipate}
                  canModerate={canModerate}
                  busy={busy}
                  onToggleExpand={() => onToggleExpand(thread.thread_id)}
                  onReply={(event) => onReply(event, thread.thread_id)}
                  onLike={onLike}
                  onUpdateStatus={(status) => onUpdateThreadStatus(thread, status)}
                />
              ))}
            </div>
          )}
          {!(loading || threadPage.listLoading) && filteredThreads.length === 0 && (
            <Card className="border-dashed py-14 text-center">
              <MessagesSquare className="mx-auto mb-3 size-9 text-muted opacity-45" />
              <p className="text-sm font-semibold text-on-surface">
                {threads.length
                  ? 'Tidak ada topik yang cocok dengan filter'
                  : 'Belum ada diskusi pada sesi ini'}
              </p>
              <p className="mt-1 text-xs text-muted">
                {threads.length
                  ? 'Coba ubah kata kunci pencarian atau pilih filter status lainnya.'
                  : 'Klik "Tambah Topik" untuk memulai diskusi pertama bersama peserta.'}
              </p>
              {!threads.length && canParticipate && (
                <div className="mt-4">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={onOpenNewThread}
                    icon={<Plus className="size-4" />}
                  >
                    Tambah Topik
                  </Button>
                </div>
              )}
            </Card>
          )}

          {Boolean(filteredThreads.length) && (
            <Card noPadding className="overflow-hidden">
              <Pagination
                {...threadPage}
                onPageChange={threadPage.setPage}
                onPageSizeChange={threadPage.setPageSize}
                pageSizes={[25, 50, 100, 200]}
              />
            </Card>
          )}
        </div>

        {/* Right Context Rail */}
        <aside className="min-w-0 space-y-4 xl:sticky xl:top-20">
          <Card title="Statistik Sesi" subtitle={selectedSession?.session_title || ''}>
            <div className="grid grid-cols-2 gap-2.5 text-center">
              <RailStat label="Total Topik" value={counts.all} />
              <RailStat
                label="Belum Dibalas"
                value={counts.unanswered}
                highlight={counts.unanswered > 0 ? 'amber' : undefined}
              />
              <RailStat label="Total Balasan" value={counts.replies} />
              <RailStat label="Ditutup" value={counts.locked} />
            </div>
          </Card>

          <Card
            title={`Daftar Sesi (${course.sessions.length})`}
            subtitle="Pilih sesi untuk melihat diskusi"
            noPadding
          >
            <div className="flex flex-col divide-y divide-outline/50 dark:divide-[#2e2e2e]">
              {course.sessions.map((session) => {
                const active = sessionKey(session) === activeKey;
                return (
                  <button
                    key={sessionKey(session)}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => onSelectSession(session)}
                    className={`flex w-full cursor-pointer items-start justify-between gap-2.5 border-l-2 px-4 py-3 text-left text-xs transition ${
                      active
                        ? 'border-l-primary bg-primary/8 font-semibold text-primary dark:bg-red-950/35 dark:text-red-300'
                        : 'border-l-transparent text-on-surface-variant hover:bg-surface-low dark:hover:bg-[#242424]'
                    }`}
                  >
                    <span className="flex min-w-0 items-start gap-2 leading-snug">
                      {!session.is_open && <Lock className="mt-0.5 size-3.5 shrink-0 text-muted" />}
                      <span className="break-words">{session.session_title}</span>
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${getSessionCountBadgeClass(active, session.unanswered_count > 0, true)}`}
                    >
                      {session.threads_count}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function RailStat({ label, value, highlight }) {
  return (
    <div className="rounded-lg border border-outline/50 bg-surface-low/60 px-2.5 py-2.5 dark:border-[#2e2e2e] dark:bg-[#242424]/45">
      <strong
        className={`block font-mono text-lg font-bold tabular-nums ${
          highlight === 'amber' ? 'text-amber-600 dark:text-amber-400' : 'text-on-surface'
        }`}
      >
        {value}
      </strong>
      <span className="block text-[10.5px] font-medium text-muted">{label}</span>
    </div>
  );
}

RailStat.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  highlight: PropTypes.string,
};

ForumCourseDetail.propTypes = {
  course: PropTypes.shape({
    course_code: PropTypes.string,
    course_title: PropTypes.string,
    course_description: PropTypes.string,
    category: PropTypes.string,
    assigned_trainer_name: PropTypes.string,
    sessions: PropTypes.array.isRequired,
  }).isRequired,
  selectedSession: PropTypes.shape({
    course_code: PropTypes.string,
    session_code: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    session_title: PropTypes.string,
    is_open: PropTypes.bool,
  }),
  threads: PropTypes.array.isRequired,
  details: PropTypes.object.isRequired,
  expanded: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  loading: PropTypes.bool,
  busy: PropTypes.bool,
  canParticipate: PropTypes.bool,
  canModerate: PropTypes.bool,
  statusFilter: PropTypes.string.isRequired,
  onStatusFilterChange: PropTypes.func.isRequired,
  onBack: PropTypes.func.isRequired,
  onSelectSession: PropTypes.func.isRequired,
  onToggleSession: PropTypes.func.isRequired,
  onOpenNewThread: PropTypes.func.isRequired,
  onToggleExpand: PropTypes.func.isRequired,
  onReply: PropTypes.func.isRequired,
  onLike: PropTypes.func.isRequired,
  onUpdateThreadStatus: PropTypes.func.isRequired,
};
