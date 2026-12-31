import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Activity, AlertTriangle, Building2, Download, Mail } from 'lucide-react';
import { api } from '../../../api/client';
import Button from '../../../components/Button';
import ListSkeleton from '../../../components/ListSkeleton';
import Modal from '../../../components/Modal';
import SearchInput from '../../../components/SearchInput';
import SearchableSelect from '../../../components/SearchableSelect';
import StatusBadge from '../../../components/StatusBadge';
import UserAvatar from '../../../components/UserAvatar';
import { formatActivityDate } from '../utils/activityUtils';
import {
  ACTIVITY_CATEGORY_META,
  exportUserActivityDetailExcel,
  formatReadingDuration,
  getRoleDisplayLabel,
} from '../utils/userActivityUtils';
import {
  StaffCoursesReviewsTab,
  StaffJobsNotificationsTab,
  StaffSessionsTab,
  StudentCoursesMaterialsTab,
  StudentExamsTab,
  StudentExtrasTab,
  TimelineEventItem,
} from './UserActivitySections';

const TIMELINE_PAGE_STEP = 25;
const VIEW_SELECT_CLASS =
  'h-10 w-full cursor-pointer rounded-md border border-outline bg-surface-lowest px-3 text-sm font-semibold text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 sm:w-72 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

function buildActivityViewOptions(isStudent, timelineCount, stats) {
  if (isStudent) {
    const examsCount = (stats.exam_attempts || 0) + (stats.exam_sessions || 0);
    const coursesCount = (stats.total_courses || 0) + (stats.materials_opened || 0);
    const extrasCount = (stats.certificates_count || 0) + (stats.forum_count || 0);
    return [
      { value: 'all', label: `Semua (${timelineCount})` },
      { value: 'timeline', label: `Timeline Lengkap (${timelineCount})` },
      { value: 'exams', label: `Ujian & Proctoring (${examsCount})` },
      { value: 'courses', label: `Course & Materi (${coursesCount})` },
      { value: 'extras', label: `Sertifikat & Lainnya (${extrasCount})` },
    ];
  }
  const coursesCount = (stats.courses_count || 0) + (stats.submissions_count || 0) + (stats.reviews_count || 0);
  const sessionsCount = stats.sessions_count || 0;
  const jobsCount = (stats.jobs_count || 0) + (stats.notifications_sent || 0) + (stats.forum_count || 0);
  return [
    { value: 'all', label: `Semua (${timelineCount})` },
    { value: 'timeline', label: `Timeline Lengkap (${timelineCount})` },
    { value: 'courses', label: `Course & Review (${coursesCount})` },
    { value: 'sessions', label: `Sesi & Login (${sessionsCount})` },
    { value: 'jobs', label: `Job & Notifikasi (${jobsCount})` },
  ];
}

function computeSectionFlags(isStudent, activeTab) {
  const showAll = activeTab === 'all';
  return {
    showAll,
    showTimeline: showAll || activeTab === 'timeline',
    showStudentExams: isStudent && (showAll || activeTab === 'exams'),
    showStudentCourses: isStudent && (showAll || activeTab === 'courses'),
    showStudentExtras: isStudent && (showAll || activeTab === 'extras'),
    showStaffCourses: !isStudent && (showAll || activeTab === 'courses'),
    showStaffSessions: !isStudent && (showAll || activeTab === 'sessions'),
    showStaffJobs: !isStudent && (showAll || activeTab === 'jobs'),
  };
}

function SectionHeading({ title }) {
  return (
    <h3 className="border-b border-outline/40 pb-1.5 text-xs font-bold uppercase tracking-wider text-muted dark:border-[#2e2e2e]">
      {title}
    </h3>
  );
}

SectionHeading.propTypes = {
  title: PropTypes.string.isRequired,
};

function KpiTile({ label, value, subtext, toneClass = 'text-on-surface' }) {
  return (
    <div className="rounded-xl border border-outline/40 bg-surface-low/60 px-3.5 py-2.5 dark:border-[#2e2e2e] dark:bg-[#242424]/50">
      <p className="text-[11px] font-medium text-muted">{label}</p>
      <p className={`mt-0.5 font-mono text-lg font-bold ${toneClass}`}>{value}</p>
      {subtext && <p className="truncate text-[10px] text-muted">{subtext}</p>}
    </div>
  );
}

KpiTile.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  subtext: PropTypes.string,
  toneClass: PropTypes.string,
};

// Keyed inner body so switching users resets filters & loading state cleanly without synchronous setState in effects.
function UserActivityModalContent({ selectedUser, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(TIMELINE_PAGE_STEP);

  const npk = selectedUser.npk;

  useEffect(() => {
    let active = true;
    api(`/dashboard/activity/users/${encodeURIComponent(npk)}`)
      .then((data) => {
        if (active) setDetail(data);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Gagal memuat riwayat aktivitas pengguna.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [npk]);

  const timeline = useMemo(() => detail?.timeline || [], [detail]);
  const isStudent = (detail?.kind || selectedUser?.role) === 'student';

  const availableCategories = useMemo(() => {
    const counts = new Map();
    for (const ev of timeline) {
      counts.set(ev.category, (counts.get(ev.category) || 0) + 1);
    }
    return [...counts.entries()].map(([key, count]) => ({
      key,
      count,
      label: ACTIVITY_CATEGORY_META[key]?.label || key,
    }));
  }, [timeline]);

  const filteredTimeline = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const fromTs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : 0;
    const toTs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : 0;

    return timeline.filter((ev) => {
      if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
      const evTs = ev.occurred_at ? new Date(ev.occurred_at).getTime() : 0;
      if (fromTs && evTs < fromTs) return false;
      if (toTs && evTs > toTs) return false;
      if (!q) return true;
      const haystack = [ev.title, ev.description, ev.source, ev.action_type, ev.meta?.course_code]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [timeline, categoryFilter, searchQuery, dateFrom, dateTo]);

  const visibleTimeline = filteredTimeline.slice(0, visibleLimit);
  const profile = detail?.user || selectedUser || {};
  const stats = detail?.stats || {};

  const viewOptions = buildActivityViewOptions(isStudent, timeline.length, stats);
  const {
    showAll: showAllSections,
    showTimeline,
    showStudentExams,
    showStudentCourses,
    showStudentExtras,
    showStaffCourses,
    showStaffSessions,
    showStaffJobs,
  } = computeSectionFlags(isStudent, activeTab);

  const handleExport = () => {
    if (!detail) return;
    exportUserActivityDetailExcel(detail, filteredTimeline);
  };

  return (
    <Modal
      isOpen={Boolean(selectedUser)}
      onClose={onClose}
      title="Riwayat Aktivitas Lengkap Pengguna"
      subtitle="Rekam jejak lintas modul: ujian, proctoring, kursus, materi, sertifikat, forum, sesi login, & antrean proses."
      maxWidth="5xl"
      icon={<Activity className="size-5" />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted">
            {detail
              ? `${filteredTimeline.length} dari ${timeline.length} event sesuai filter`
              : 'Memuat data aktivitas...'}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Download className="size-3.5" />}
              disabled={!detail || loading}
              onClick={handleExport}
            >
              Export Excel User
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={onClose}>
              Tutup
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Profile Header Banner */}
        <div className="flex flex-col gap-3 rounded-xl border border-outline/40 bg-surface-low/60 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <div className="flex min-w-0 items-center gap-3.5">
            <UserAvatar
              name={profile.fullname}
              avatarPath={profile.avatar_path}
              sizeClass="size-12"
              roundedClass="rounded-xl"
              textClass="text-base font-bold"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-base font-bold text-on-surface">{profile.fullname}</h3>
                <StatusBadge status={profile.role || 'student'} label={getRoleDisplayLabel(profile.role)} />
                <StatusBadge
                  status={profile.status === 'active' ? 'active' : 'inactive'}
                  label={profile.status === 'active' ? 'Aktif' : 'Nonaktif'}
                />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span className="font-mono font-semibold text-on-surface">NPK: {profile.npk}</span>
                {profile.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="size-3" /> {profile.email}
                  </span>
                )}
                {(profile.department || profile.position) && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="size-3" />{' '}
                    {[profile.department, profile.position].filter(Boolean).join(' · ')}
                  </span>
                )}
              </div>
            </div>
          </div>
          {profile.last_activity_at && (
            <div className="shrink-0 text-left sm:text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Aktivitas Terakhir</p>
              <p className="text-xs font-bold text-on-surface">{formatActivityDate(profile.last_activity_at)}</p>
            </div>
          )}
        </div>

        {loading && (
          <div className="py-4">
            <ListSkeleton variant="rows" count={5} />
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {!loading && !error && detail && (
          <>
            {/* KPI Summary Strip */}
            {isStudent ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <KpiTile label="Total Event" value={stats.total_events || 0} subtext="Timeline gabungan" />
                <KpiTile
                  label="Kursus"
                  value={`${stats.completed_courses || 0}/${stats.total_courses || 0}`}
                  subtext="Selesai / diikuti"
                  toneClass="text-blue-600 dark:text-blue-400"
                />
                <KpiTile
                  label="Materi Dibaca"
                  value={`${stats.materials_completed || 0}/${stats.materials_opened || 0}`}
                  subtext={formatReadingDuration(stats.total_reading_seconds)}
                />
                <KpiTile
                  label="Ujian / Quiz"
                  value={stats.exam_attempts || 0}
                  subtext={stats.avg_score != null ? `Rata-rata ${stats.avg_score}` : 'Belum ada nilai'}
                  toneClass="text-amber-600 dark:text-amber-400"
                />
                <KpiTile
                  label="Pelanggaran"
                  value={stats.violations_count || 0}
                  subtext="Proctoring ujian"
                  toneClass={
                    (stats.violations_count || 0) > 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }
                />
                <KpiTile
                  label="Sertifikat"
                  value={stats.certificates_count || 0}
                  subtext={`${stats.forum_count || 0} forum · ${stats.chat_count || 0} chat`}
                  toneClass="text-primary dark:text-red-400"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <KpiTile label="Total Event" value={stats.total_events || 0} subtext="Timeline gabungan" />
                <KpiTile
                  label="Kursus"
                  value={stats.courses_count || 0}
                  subtext={`${stats.published_courses || 0} published`}
                  toneClass="text-blue-600 dark:text-blue-400"
                />
                <KpiTile label="Pengajuan" value={stats.submissions_count || 0} subtext="Materi diajukan" />
                <KpiTile
                  label="Review"
                  value={stats.reviews_count || 0}
                  subtext="Materi direview"
                  toneClass="text-purple-600 dark:text-purple-400"
                />
                <KpiTile
                  label="Sesi Login"
                  value={stats.sessions_count || 0}
                  subtext="Auth sessions"
                  toneClass="text-emerald-600 dark:text-emerald-400"
                />
                <KpiTile
                  label="Job & Notif"
                  value={(stats.jobs_count || 0) + (stats.notifications_sent || 0)}
                  subtext={`${stats.forum_count || 0} aktivitas forum`}
                />
              </div>
            )}

            {/* Dropdown Selector */}
            <div className="flex flex-col gap-2 border-b border-outline/40 pb-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e2e2e]">
              <label htmlFor="user-activity-section-select" className="text-xs font-semibold text-muted">
                Tampilkan Bagian Aktivitas
              </label>
              <SearchableSelect
                id="user-activity-section-select"
                value={activeTab}
                onChange={(e) => {
                  setActiveTab(e.target.value);
                  setVisibleLimit(TIMELINE_PAGE_STEP);
                }}
                title="Pilih Bagian Aktivitas"
                placeholder="Semua"
                clearable={false}
                aria-label="Pilih bagian aktivitas pengguna"
                className={VIEW_SELECT_CLASS}
                options={viewOptions}
              />
            </div>

            {/* Section Panels */}
            {showTimeline && (
              <div className="space-y-3">
                {showAllSections && <SectionHeading title={`Timeline Lengkap (${timeline.length})`} />}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <SearchInput
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setVisibleLimit(TIMELINE_PAGE_STEP);
                      }}
                      onClear={() => {
                        setSearchQuery('');
                        setVisibleLimit(TIMELINE_PAGE_STEP);
                      }}
                      placeholder="Cari ujian, kursus, materi, sumber..."
                      aria-label="Cari dalam timeline"
                      className="h-10 w-full rounded-md border border-outline bg-surface-lowest pl-9 text-xs font-medium text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => {
                        setDateFrom(e.target.value);
                        setVisibleLimit(TIMELINE_PAGE_STEP);
                      }}
                      aria-label="Dari tanggal"
                      className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-xs font-medium text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => {
                        setDateTo(e.target.value);
                        setVisibleLimit(TIMELINE_PAGE_STEP);
                      }}
                      aria-label="Sampai tanggal"
                      className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-xs font-medium text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
                    />
                  </div>
                </div>

                {/* Category Filter Pills */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('all');
                      setVisibleLimit(TIMELINE_PAGE_STEP);
                    }}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      categoryFilter === 'all'
                        ? 'border-primary bg-red-50 text-primary dark:bg-red-950/50 dark:text-red-300'
                        : 'border-outline/50 bg-surface-lowest text-muted hover:text-on-surface dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                    }`}
                  >
                    Semua ({timeline.length})
                  </button>
                  {availableCategories.map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => {
                        setCategoryFilter(cat.key);
                        setVisibleLimit(TIMELINE_PAGE_STEP);
                      }}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                        categoryFilter === cat.key
                          ? 'border-primary bg-red-50 text-primary dark:bg-red-950/50 dark:text-red-300'
                          : 'border-outline/50 bg-surface-lowest text-muted hover:text-on-surface dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                      }`}
                    >
                      {cat.label} ({cat.count})
                    </button>
                  ))}
                </div>

                {visibleTimeline.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-outline/60 px-6 py-10 text-center text-xs text-muted dark:border-[#3f3f3f]">
                    <AlertTriangle className="mx-auto mb-2 size-6 text-muted/60" />
                    Tidak ada aktivitas yang cocok dengan filter saat ini.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {visibleTimeline.map((ev) => (
                      <TimelineEventItem key={ev.id} event={ev} />
                    ))}
                  </div>
                )}

                {filteredTimeline.length > visibleLimit && (
                  <div className="flex justify-center pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setVisibleLimit((prev) => prev + TIMELINE_PAGE_STEP)}
                    >
                      Muat Lebih Banyak ({filteredTimeline.length - visibleLimit} tersisa)
                    </Button>
                  </div>
                )}
              </div>
            )}

            {showStudentExams && (
              <div className="space-y-3">
                {showAllSections && <SectionHeading title="Ujian & Proctoring" />}
                <StudentExamsTab exams={detail.sections?.exams} />
              </div>
            )}
            {showStudentCourses && (
              <div className="space-y-3">
                {showAllSections && <SectionHeading title="Course & Materi" />}
                <StudentCoursesMaterialsTab courses={detail.sections?.courses} materials={detail.sections?.materials} />
              </div>
            )}
            {showStudentExtras && (
              <div className="space-y-3">
                {showAllSections && <SectionHeading title="Sertifikat & Lainnya" />}
                <StudentExtrasTab
                  certificates={detail.sections?.certificates}
                  scorm={detail.sections?.scorm}
                  forum={detail.sections?.forum}
                  requests={detail.sections?.requests}
                />
              </div>
            )}

            {showStaffCourses && (
              <div className="space-y-3">
                {showAllSections && <SectionHeading title="Course & Review" />}
                <StaffCoursesReviewsTab courses={detail.sections?.courses} submissions={detail.sections?.submissions} />
              </div>
            )}
            {showStaffSessions && (
              <div className="space-y-3">
                {showAllSections && <SectionHeading title="Sesi & Login" />}
                <StaffSessionsTab sessions={detail.sections?.sessions} />
              </div>
            )}
            {showStaffJobs && (
              <div className="space-y-3">
                {showAllSections && <SectionHeading title="Job & Notifikasi" />}
                <StaffJobsNotificationsTab
                  jobs={detail.sections?.jobs}
                  notifications={detail.sections?.notifications}
                  forum={detail.sections?.forum}
                />
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

UserActivityModalContent.propTypes = {
  selectedUser: PropTypes.object.isRequired,
  onClose: PropTypes.func.isRequired,
};

// Comprehensive tabbed audit modal showing every recorded activity for a Student or Staff user.
export default function UserActivityModal({ selectedUser, onClose }) {
  if (!selectedUser?.npk) return null;
  return <UserActivityModalContent key={selectedUser.npk} selectedUser={selectedUser} onClose={onClose} />;
}

UserActivityModal.propTypes = {
  selectedUser: PropTypes.object,
  onClose: PropTypes.func.isRequired,
};
