import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Lock,
  MessageSquare,
  MessagesSquare,
  UserCheck
} from 'lucide-react';
import Card from '../../components/Card';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import SearchInput from '../../components/SearchInput';
import ListSkeleton from '../../components/ListSkeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import {
  FIELD_CLASS,
  formatDate,
  formatRelativeDate,
  isMandatoryCategory,
  normalizeCategoryLabel
} from './forum-utils';

const HUB_TABS = [
  { key: 'all', label: 'Semua Kursus' },
  { key: 'unanswered', label: 'Perlu Balasan' },
  { key: 'active', label: 'Ada Diskusi' },
  { key: 'closed', label: 'Sesi Ditutup' }
];

// Course card directory view replacing the course dropdown selector.
export default function ForumCourseHub({ courses = [], loading, onEnterCourse }) {
  const [search, setSearch] = useState('');
  const [scopeTab, setScopeTab] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const kpi = useMemo(() => {
    const totalCourses = courses.length;
    const totalThreads = courses.reduce((sum, c) => sum + c.threads_count, 0);
    const totalUnanswered = courses.reduce((sum, c) => sum + c.unanswered_count, 0);
    const openCourses = courses.filter((c) => c.open_sessions_count > 0).length;
    return { totalCourses, totalThreads, totalUnanswered, openCourses };
  }, [courses]);

  const tabCounts = useMemo(() => ({
    all: courses.length,
    unanswered: courses.filter((c) => c.unanswered_count > 0).length,
    active: courses.filter((c) => c.threads_count > 0).length,
    closed: courses.filter((c) => c.sessions.length > 0 && c.open_sessions_count === 0).length
  }), [courses]);

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((course) => {
      if (scopeTab === 'unanswered' && course.unanswered_count === 0) return false;
      if (scopeTab === 'active' && course.threads_count === 0) return false;
      if (scopeTab === 'closed' && !(course.sessions.length > 0 && course.open_sessions_count === 0)) {
        return false;
      }

      if (categoryFilter === 'Wajib' && !isMandatoryCategory(course.category)) return false;
      if (categoryFilter === 'Opsional' && isMandatoryCategory(course.category)) return false;

      if (!q) return true;
      return (
        String(course.course_code || '').toLowerCase().includes(q) ||
        String(course.course_title || '').toLowerCase().includes(q) ||
        String(course.course_description || '').toLowerCase().includes(q) ||
        String(course.assigned_trainer_name || '').toLowerCase().includes(q)
      );
    });
  }, [courses, search, scopeTab, categoryFilter]);

  const page = usePagination(filteredCourses, 9);

  return (
    <div className="min-w-0 space-y-5">
      {/* Compact KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Total Kursus"
          value={kpi.totalCourses}
          icon={<BookOpen className="size-5" />}
          tone="secondary"
          loading={loading}
          subtext="Ruang forum tersedia"
        />
        <StatCard
          label="Total Topik"
          value={kpi.totalThreads}
          icon={<MessagesSquare className="size-5" />}
          tone="neutral"
          loading={loading}
          subtext="Diskusi lintas semua sesi"
        />
        <StatCard
          label="Belum Dibalas"
          value={kpi.totalUnanswered}
          icon={<MessageSquare className="size-5" />}
          tone={kpi.totalUnanswered > 0 ? 'warning' : 'tertiary'}
          loading={loading}
          subtext={kpi.totalUnanswered > 0 ? 'Menunggu tanggapan staf' : 'Semua topik terbalas'}
        />
        <StatCard
          label="Forum Aktif"
          value={kpi.openCourses}
          icon={<Clock className="size-5" />}
          tone="tertiary"
          loading={loading}
          subtext="Kursus dengan sesi terbuka"
        />
      </div>

      {/* Unified Toolbar: Segmented Tabs + Search + Category */}
      <div className="dls-card-surface rounded-xl p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div
            role="tablist"
            aria-label="Filter status forum kursus"
            className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] xl:pb-0 [&::-webkit-scrollbar]:hidden"
          >
            {HUB_TABS.map((tab) => {
              const active = scopeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  data-dls-action-ignore="true"
                  aria-selected={active}
                  onClick={() => setScopeTab(tab.key)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-primary/25 bg-primary/10 text-primary dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                      : 'border-transparent bg-surface-low text-on-surface-variant hover:bg-outline/30 dark:bg-[#242424] dark:text-[#b8b8b8] dark:hover:bg-[#2e2e2e]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                      active
                        ? 'bg-white/80 text-primary dark:bg-red-950/70 dark:text-red-200'
                        : 'bg-white/70 text-muted dark:bg-[#1a1a1a] dark:text-[#9a9a9a]'
                    }`}
                  >
                    {tabCounts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-[minmax(250px,1fr)_165px] xl:w-[445px]">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              id="forum-course-search"
              name="forum_course_search"
              aria-label="Cari kode atau nama kursus"
              placeholder="Cari kode / nama kursus..."
              className={`${FIELD_CLASS} pl-9`}
            />
            <select
              aria-label="Filter kategori kursus"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={FIELD_CLASS}
            >
              <option value="all">Semua Kategori</option>
              <option value="Wajib">Mandatory</option>
              <option value="Opsional">Opsional</option>
            </select>
          </div>
        </div>
      </div>

      {/* Course Cards Grid */}
      {renderForumCourseGrid({
        loading,
        listLoading: page.listLoading,
        filteredCourses,
        coursesCount: courses.length,
        page,
        onEnterCourse,
      })}
    </div>
  );
}

function resolveCourseForumStatus(course) {
  const totalSessions = course.sessions.length;
  const allOpen = totalSessions > 0 && course.open_sessions_count === totalSessions;
  const allClosed = totalSessions > 0 && course.open_sessions_count === 0;
  if (allOpen) {
    return { allClosed: false, statusKey: 'open', statusLabel: 'Terbuka' };
  }
  if (allClosed) {
    return { allClosed: true, statusKey: 'closed', statusLabel: 'Ditutup' };
  }
  return {
    allClosed: false,
    statusKey: 'pending',
    statusLabel: `${course.open_sessions_count}/${totalSessions} Dibuka`,
  };
}

function renderForumCourseGrid({ loading, listLoading, filteredCourses, coursesCount, page, onEnterCourse }) {
  if (loading || listLoading) {
    return <ListSkeleton variant="cards" count={6} />;
  }
  if (!filteredCourses.length) {
    return (
      <Card className="border-dashed py-14 text-center">
        <MessagesSquare className="mx-auto mb-3 size-10 text-muted opacity-45" />
        <p className="text-sm font-semibold text-on-surface">
          {coursesCount
            ? 'Tidak ada forum kursus yang cocok dengan filter'
            : 'Belum ada ruang forum kursus tersedia'}
        </p>
        <p className="mt-1 text-xs text-muted">
          {coursesCount
            ? 'Coba ubah kata kunci pencarian atau pilih tab filter lain.'
            : 'Kursus aktif dengan sesi pembelajaran yang dapat Anda kelola akan tampil di sini.'}
        </p>
      </Card>
    );
  }
  return (
    <>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {page.pagedItems.map((course) => (
          <ForumCourseCard
            key={course.course_code}
            course={course}
            onEnterCourse={onEnterCourse}
          />
        ))}
      </div>

      <Card noPadding className="overflow-hidden">
        <Pagination
          {...page}
          onPageChange={page.setPage}
          onPageSizeChange={page.setPageSize}
          pageSizes={[9, 18, 36]}
        />
      </Card>
    </>
  );
}

// Single course forum card modeled on Frappe LMS and Discourse category directories.
function ForumCourseCard({ course, onEnterCourse }) {
  const totalSessions = course.sessions.length;
  const { allClosed, statusKey, statusLabel } = resolveCourseForumStatus(course);
  const mandatory = isMandatoryCategory(course.category);

  return (
    <article className="dls-card-surface dls-card-interactive group flex min-w-0 flex-col overflow-hidden rounded-xl">
      {/* Clean flat matte header strip (Frappe LMS style, zero garbled stock text or gradients) */}
      <button
        type="button"
        data-dls-action-ignore="true"
        onClick={() => onEnterCourse(course)}
        className={`relative flex h-24 w-full shrink-0 cursor-pointer items-center justify-between px-5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
          mandatory
            ? 'bg-[#2a1215] text-white hover:bg-[#35171b]'
            : 'bg-[#173e67] text-white hover:bg-[#1d4b7b]'
        }`}
        aria-label={`Masuk forum ${course.course_title}`}
      >
        <div className="min-w-0 pr-3">
          <span className="inline-block rounded-md border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide text-white">
            {course.course_code}
          </span>
          <p className="mt-1.5 text-[11px] font-medium text-white/75">
            {normalizeCategoryLabel(course.category)} · {totalSessions} Sesi Diskusi
          </p>
        </div>
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-white/90 transition group-hover:scale-105">
          <MessagesSquare className="size-5" aria-hidden="true" />
        </span>
      </button>

      {/* Body */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge
            status={mandatory ? 'wajib' : 'pilihan'}
            label={normalizeCategoryLabel(course.category)}
          />
          <StatusBadge status={statusKey} label={statusLabel} />
        </div>

        <h2 className="mt-3 line-clamp-2 min-h-[2.6rem] text-[15px] font-bold leading-snug text-on-surface">
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => onEnterCourse(course)}
            className="cursor-pointer text-left transition hover:text-primary focus:outline-none focus-visible:text-primary"
          >
            {course.course_title}
          </button>
        </h2>

        <p className="mt-1.5 line-clamp-2 min-h-[2.25rem] text-xs leading-relaxed text-muted">
          {course.course_description || 'Ruang tanya jawab dan koordinasi materi untuk peserta kursus ini.'}
        </p>

        {/* Tabular metrics row */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-outline/50 bg-surface-low/60 p-2.5 text-center dark:border-[#2e2e2e] dark:bg-[#242424]/45">
          <div>
            <span className="block font-mono text-sm font-bold tabular-nums text-on-surface">
              {course.threads_count}
            </span>
            <span className="block text-[10.5px] font-medium text-muted">Topik</span>
          </div>
          <div className="border-x border-outline/50 dark:border-[#343434]">
            <span
              className={`block font-mono text-sm font-bold tabular-nums ${
                course.unanswered_count > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-on-surface'
              }`}
            >
              {course.unanswered_count}
            </span>
            <span className="block text-[10.5px] font-medium text-muted">Belum Dibalas</span>
          </div>
          <div>
            <span className="block font-mono text-sm font-bold tabular-nums text-on-surface">
              {totalSessions}
            </span>
            <span className="block text-[10.5px] font-medium text-muted">Sesi</span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
          <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
            <UserCheck className="size-3.5 shrink-0" />
            <span className="truncate">{course.assigned_trainer_name || 'Belum ditugaskan'}</span>
          </span>
          <span
            className="inline-flex shrink-0 items-center gap-1 tabular-nums"
            title={course.last_activity_at ? formatDate(course.last_activity_at) : undefined}
          >
            {allClosed ? <Lock className="size-3" /> : <Clock className="size-3" />}
            <span>{formatRelativeDate(course.last_activity_at)}</span>
          </span>
        </div>

        {/* Aligned footer CTA */}
        <div className="mt-auto pt-4">
          <div className="border-t border-outline/50 pt-3.5 dark:border-[#2e2e2e]">
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={() => onEnterCourse(course)}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-transparent bg-[#25292e] px-4 text-sm font-semibold text-white transition hover:bg-[#d71920] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#ededed] dark:hover:border-[#d71920] dark:hover:bg-[#d71920] dark:hover:text-white"
            >
              <span>Masuk Forum</span>
              <ArrowRight className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

ForumCourseCard.propTypes = {
  course: PropTypes.shape({
    course_code: PropTypes.string,
    course_title: PropTypes.string,
    course_description: PropTypes.string,
    category: PropTypes.string,
    assigned_trainer_name: PropTypes.string,
    open_sessions_count: PropTypes.number,
    threads_count: PropTypes.number,
    unanswered_count: PropTypes.number,
    last_activity_at: PropTypes.string,
    sessions: PropTypes.array.isRequired,
  }).isRequired,
  onEnterCourse: PropTypes.func.isRequired,
};

ForumCourseHub.propTypes = {
  courses: PropTypes.array,
  loading: PropTypes.bool,
  onEnterCourse: PropTypes.func.isRequired,
};
