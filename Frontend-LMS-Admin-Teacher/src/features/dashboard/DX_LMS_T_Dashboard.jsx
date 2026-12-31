import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  BookOpen,
  Users,
  Layers,
  Award,
  ArrowRight,
  FileCheck2,
  UserPlus,
  PlusCircle,
  ClipboardCheck,
  BarChart3,
} from 'lucide-react';
import { api } from '../../api/client';
import PageHeader from '../../components/PageHeader';
import StatCard from '../../components/StatCard';
import Card from '../../components/Card';
import DeferredViewport from '../../components/DeferredViewport';
import { SectionErrorBoundary } from '../../errors/ErrorPage';
import showAlert from '../../utils/alert';
import { hasPermission } from '../../utils/access-control';
import DashboardRecentLists from './components/DashboardRecentLists';
import DashboardQuickActions from './components/DashboardQuickActions';

const ActivityTrendChart = lazy(() =>
  import('../../components/charts/DashboardCharts').then((m) => ({ default: m.ActivityTrendChart }))
);
const CoursePerformanceChart = lazy(() =>
  import('../../components/charts/DashboardCharts').then((m) => ({ default: m.CoursePerformanceChart }))
);
const MaterialPipelineChart = lazy(() =>
  import('../../components/charts/DashboardCharts').then((m) => ({ default: m.MaterialPipelineChart }))
);
const ProgressBucketChart = lazy(() =>
  import('../../components/charts/DashboardCharts').then((m) => ({ default: m.ProgressBucketChart }))
);
const MaterialTypeChart = lazy(() =>
  import('../../components/charts/DashboardCharts').then((m) => ({ default: m.MaterialTypeChart }))
);

const WINDOW_OPTIONS = [
  { value: 7, label: '7 Hari' },
  { value: 14, label: '14 Hari' },
  { value: 30, label: '30 Hari' },
];

// Computes first-to-last delta badge metadata for a KPI sparkline series.
function computeSeriesDelta(values = []) {
  if (!Array.isArray(values) || values.length < 2) return null;
  const first = Number(values[0] || 0);
  const last = Number(values.at(-1) || 0);
  const diff = last - first;
  if (diff > 0) return { text: `+${diff}`, tone: 'positive' };
  if (diff < 0) return { text: `${diff}`, tone: 'negative' };
  return { text: 'Stabil', tone: 'neutral' };
}

function buildDashboardQuickActions({
  user,
  isAdmin,
  pipelinePendingTotal,
  activeCoursesValue,
  pendingEnrollmentRequests,
}) {
  return [
    hasPermission(user, 'materials.review') && {
      key: 'materials',
      to: '/courses?reviewStatus=pending_review#courses-list',
      title: 'Tinjau course',
      description: 'Periksa kursus yang menunggu persetujuan reviewer.',
      count: pipelinePendingTotal,
      countLabel: 'menunggu',
      Icon: FileCheck2,
      iconColor: 'text-blue-600 dark:text-blue-400',
    },
    hasPermission(user, 'courses.create') && {
      key: 'course-create',
      to: '/courses/new',
      title: 'Buat course',
      description: 'Tambahkan kursus baru ke katalog pembelajaran.',
      Icon: PlusCircle,
      iconColor: 'text-emerald-600 dark:text-emerald-400',
    },
    hasPermission(user, 'courses.view') &&
      !hasPermission(user, 'courses.create') && {
        key: 'courses',
        to: '/courses#courses-list',
        title: 'Buka katalog kursus',
        description: 'Lihat kursus aktif dan sesi pembelajaran.',
        count: activeCoursesValue,
        countLabel: 'kursus aktif',
        Icon: BookOpen,
        iconColor: 'text-emerald-600 dark:text-emerald-400',
      },
    hasPermission(user, 'enrollments.view') && {
      key: 'enrollments',
      to: '/enrollments#enrollments-list',
      title: 'Persetujuan peserta',
      description: 'Tinjau permintaan akses ke kursus.',
      count: Number(pendingEnrollmentRequests || 0),
      countLabel: 'permintaan',
      Icon: ClipboardCheck,
      iconColor: 'text-amber-600 dark:text-amber-400',
    },
    isAdmin &&
      hasPermission(user, 'users.manage') && {
        key: 'users',
        to: '/users/new',
        title: 'Tambah pengguna',
        description: 'Buat akun Student, Teacher, Admin, atau Reviewer.',
        Icon: UserPlus,
        iconColor: 'text-purple-600 dark:text-purple-400',
      },
    hasPermission(user, 'quizzes.view') && {
      key: 'quizzes',
      to: '/quizzes#quizzes-list',
      title: 'Kelola quiz',
      description: 'Buat atau periksa quiz dalam kursus.',
      Icon: Award,
      iconColor: 'text-indigo-600 dark:text-indigo-400',
    },
    hasPermission(user, 'grades.view') && {
      key: 'grades',
      to: '/grades#grades-list',
      title: 'Lihat nilai',
      description: 'Pantau nilai dan progres peserta.',
      Icon: BarChart3,
      iconColor: 'text-slate-600 dark:text-[#8f8f8f]',
    },
  ].filter(Boolean);
}

function renderDistributionChartContent(loading, distTab, analytics) {
  if (loading) {
    return <div className="h-56 animate-pulse rounded-lg bg-surface-container" />;
  }
  const chartFallback = <div className="h-56 animate-pulse rounded-lg bg-surface-container" />;
  return (
    <DeferredViewport minHeight={224} fallback={chartFallback}>
      <Suspense fallback={chartFallback}>
        <div className="h-56 w-full">
          {distTab === 'progress' ? (
            <ProgressBucketChart buckets={analytics?.progressDistribution?.buckets || []} />
          ) : (
            <MaterialTypeChart materialTypes={analytics?.materialTypes || []} />
          )}
        </div>
      </Suspense>
    </DeferredViewport>
  );
}

// Operational dashboard combining analytics, course breakdown, live activity feed, and role-gated quick actions.
export default function DashboardPage() {
  const user = useOutletContext();
  const isAdmin = user?.role === 'admin';
  const [days, setDays] = useState(7);
  const [analytics, setAnalytics] = useState(null);
  const [fallbackSummary, setFallbackSummary] = useState(null);
  const [courses, setCourses] = useState([]);
  const [activities, setActivities] = useState([]);
  const [distTab, setDistTab] = useState('progress'); // 'progress' | 'formats'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Loads analytics, summary fallback, recent courses, and activity in parallel without failing the whole view if one endpoint errors.
  // loadSeqRef discards stale responses when the time window changes mid-flight.
  const loadSeqRef = useRef(0);
  const fetchDashboardBundle = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    try {
      const [analyticsRes, summaryRes, courseRes, activityRes] = await Promise.allSettled([
        api(`/dashboard/analytics?days=${days}`),
        api('/dashboard/summary'),
        api('/dashboard/courses?limit=8'),
        api('/dashboard/activity?limit=12'),
      ]);

      // Ignore responses from superseded loads so newer data never gets overwritten.
      if (seq !== loadSeqRef.current) return;

      if (analyticsRes.status === 'fulfilled') {
        setAnalytics(analyticsRes.value);
      }
      if (summaryRes.status === 'fulfilled') {
        setFallbackSummary(summaryRes.value.summary || null);
      }
      if (courseRes.status === 'fulfilled') {
        setCourses(courseRes.value.courses || []);
      }
      if (activityRes.status === 'fulfilled') {
        setActivities(activityRes.value.activities || []);
      }

      if (analyticsRes.status === 'rejected' && summaryRes.status === 'rejected') {
        const msg = analyticsRes.reason?.message || summaryRes.reason?.message || 'Gagal memuat ringkasan dashboard.';
        setError(msg);
        void showAlert.error('Gagal Memuat Dashboard', msg);
      } else {
        setError('');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [days]);

  const loadDashboard = useCallback(
    ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      return fetchDashboardBundle();
    },
    [fetchDashboardBundle]
  );

  useEffect(() => {
    void fetchDashboardBundle();
  }, [fetchDashboardBundle]);

  useEffect(() => {
    const onActivity = () => loadDashboard({ silent: true });
    window.addEventListener('dls_activity_changed', onActivity);
    return () => window.removeEventListener('dls_activity_changed', onActivity);
  }, [loadDashboard]);

  const s = analytics?.summary || {};
  const sp = analytics?.sparklines || {};
  const activeCoursesValue = s.activeCourses ?? fallbackSummary?.active_courses ?? 0;
  const activeUsersValue = s.activeUsersTotal ?? fallbackSummary?.active_employees ?? 0;
  const activeSessionsValue = s.activeSessions ?? fallbackSummary?.active_sessions ?? 0;
  const avgProgressValue = s.avgProgress ?? 0;

  const courseDelta = computeSeriesDelta(sp.activeCourses);
  const userDelta = computeSeriesDelta(sp.activeUsers);
  const sessionDelta = computeSeriesDelta(sp.activeSessions);

  const pipeline = analytics?.materialPipeline || {};
  const pipelinePendingTotal = Number(pipeline.pending_review || 0);

  const quickActions = buildDashboardQuickActions({
    user,
    isAdmin,
    pipelinePendingTotal,
    activeCoursesValue,
    pendingEnrollmentRequests: s.pendingEnrollmentRequests,
  });

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="RINGKASAN OPERASIONAL"
        title="Dashboard"
        description="Statistik pelatihan, pengguna, dan capaian peserta LMS."
        onRefresh={() => loadDashboard({ silent: false })}
        refreshing={loading || refreshing}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <fieldset
              className="m-0 min-w-0 inline-flex rounded-lg border border-outline bg-white p-1 dark:bg-[#1a1a1a]"
              aria-label="Rentang waktu grafik"
            >
              {WINDOW_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  data-dls-action-ignore="true"
                  aria-pressed={days === opt.value}
                  onClick={() => {
                    setRefreshing(true);
                    setDays(opt.value);
                  }}
                  className={`h-9 sm:h-8 cursor-pointer rounded-md px-3 text-xs font-semibold transition ${
                    days === opt.value ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-on-surface'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </fieldset>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Row 1: 4 Telemetry StatCards with real Chart.js sparklines */}
      <section
        id="tour-overview"
        className="scroll-mt-20 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
        aria-label="Statistik Utama"
      >
        <StatCard
          label="Kursus Aktif"
          to="/courses#courses-list"
          value={activeCoursesValue}
          icon={<BookOpen className="size-5" />}
          tone="primary"
          loading={loading}
          delta={courseDelta?.text}
          deltaTone={courseDelta?.tone || 'neutral'}
          deltaLabel={`${days} hari`}
          sparkline={sp.activeCourses}
          sparklineLabels={sp.labels}
          sparklineUnit="course"
          subtext={
            s.totalCourses !== undefined
              ? `${s.wajibCourses ?? 0} Wajib · ${s.pilihanCourses ?? 0} Pilihan`
              : 'Katalog kursus aktif'
          }
        />

        <StatCard
          label="Pengguna Aktif"
          to="/users?status=active#users-list"
          value={activeUsersValue}
          icon={<Users className="size-5" />}
          tone="secondary"
          loading={loading}
          delta={userDelta?.text}
          deltaTone={userDelta?.tone || 'neutral'}
          deltaLabel={`${days} hari`}
          sparkline={sp.activeUsers}
          sparklineLabels={sp.labels}
          sparklineUnit="akun"
          subtext={
            isAdmin
              ? `${s.activeEmployees ?? 0} Staff · ${s.activeStudents ?? 0} Student`
              : `${s.activeStudents ?? 0} peserta di kursus Anda`
          }
        />

        <StatCard
          label="Sesi Belajar"
          to="/courses#courses-list"
          value={activeSessionsValue}
          icon={<Layers className="size-5" />}
          tone="info"
          loading={loading}
          delta={sessionDelta?.text}
          deltaTone={sessionDelta?.tone || 'neutral'}
          deltaLabel={`${days} hari`}
          sparkline={sp.activeSessions}
          sparklineLabels={sp.labels}
          sparklineUnit="sesi"
          subtext={`${s.publishedMaterials ?? 0} materi terpublikasi`}
        />

        <StatCard
          label="Rata-rata Progres"
          to="/grades#grades-list"
          value={`${avgProgressValue}%`}
          icon={<Award className="size-5" />}
          tone="tertiary"
          loading={loading}
          delta={s.avgScore !== null && s.avgScore !== undefined ? `Nilai ${s.avgScore}` : 'Aktif'}
          deltaTone={Number(avgProgressValue) >= 50 ? 'positive' : 'neutral'}
          deltaLabel="Aktivitas"
          sparkline={sp.dailyActivities}
          sparklineLabels={sp.labels}
          sparklineUnit="aktivitas"
          subtext={`${s.completedEnrollments ?? 0} selesai dari ${s.totalEnrollments ?? 0}`}
        />
      </section>

      {/* Row 2: Activity Trend Line Chart + Material Moderation Doughnut */}
      <section
        id="tour-charts"
        className="scroll-mt-20 grid gap-4 lg:grid-cols-[1.5fr_1fr] items-stretch min-h-[320px]"
      >
        <Card
          title="Tren Aktivitas & Pembelajaran Harian"
          subtitle={`${days} hari terakhir`}
          action={
            <span className="rounded-full border border-outline bg-surface-low px-2.5 py-0.5 font-mono text-xs font-semibold text-on-surface">
              {(analytics?.trends || []).reduce((sum, d) => sum + d.activities + d.studentUpdates, 0)} kejadian
            </span>
          }
        >
          {loading ? (
            <div className="h-72 animate-pulse rounded-lg bg-surface-container" />
          ) : (
            <SectionErrorBoundary resetKey={days} title="Grafik tren aktivitas gagal dimuat.">
              <DeferredViewport
                minHeight={288}
                fallback={<div className="h-72 animate-pulse rounded-lg bg-surface-container" />}
              >
                <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-surface-container" />}>
                  <div className="h-72 w-full">
                    <ActivityTrendChart trends={analytics?.trends || []} />
                  </div>
                </Suspense>
              </DeferredViewport>
            </SectionErrorBoundary>
          )}
        </Card>

        <Card
          title="Alur Persetujuan Kursus"
          subtitle="Distribusi status persetujuan course oleh admin/trainer ke reviewer."
          action={
            <Link
              to="/courses"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>Kelola</span>
              <ArrowRight className="size-3.5" />
            </Link>
          }
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="font-semibold text-on-surface">{pipelinePendingTotal}</strong> course menunggu
                persetujuan reviewer
              </span>
              {s.pendingEnrollmentRequests > 0 && (
                <Link to="/enrollments" className="font-semibold text-primary hover:underline">
                  {s.pendingEnrollmentRequests} permintaan akses kursus →
                </Link>
              )}
            </div>
          }
        >
          {loading ? (
            <div className="h-64 animate-pulse rounded-lg bg-surface-container" />
          ) : (
            <SectionErrorBoundary resetKey={days} title="Grafik alur persetujuan gagal dimuat.">
              <DeferredViewport
                minHeight={256}
                fallback={<div className="h-64 animate-pulse rounded-lg bg-surface-container" />}
              >
                <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface-container" />}>
                  <div className="h-64 w-full">
                    <MaterialPipelineChart pipeline={pipeline} />
                  </div>
                </Suspense>
              </DeferredViewport>
            </SectionErrorBoundary>
          )}
        </Card>
      </section>

      {/* Row 3: Top Course Performance + Progress Distribution / Material Formats */}
      <section className="grid gap-4 lg:grid-cols-[1.5fr_1fr] items-stretch">
        <Card
          title="Perbandingan Course Teraktif"
          subtitle="Jumlah peserta terdaftar, peserta tuntas, dan materi terbit pada kursus teratas."
          action={
            <Link
              to="/courses"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>Lihat Katalog</span>
              <ArrowRight className="size-3.5" />
            </Link>
          }
        >
          {loading ? (
            <div className="h-72 animate-pulse rounded-lg bg-surface-container" />
          ) : (
            <SectionErrorBoundary resetKey={days} title="Grafik perbandingan kursus gagal dimuat.">
              <DeferredViewport
                minHeight={288}
                fallback={<div className="h-72 animate-pulse rounded-lg bg-surface-container" />}
              >
                <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-surface-container" />}>
                  <div className="h-72 w-full">
                    <CoursePerformanceChart courses={analytics?.courseBreakdown || []} />
                  </div>
                </Suspense>
              </DeferredViewport>
            </SectionErrorBoundary>
          )}
        </Card>

        <Card
          title={distTab === 'progress' ? 'Sebaran Progres Belajar' : 'Format Materi Terpublikasi'}
          subtitle={
            distTab === 'progress'
              ? 'Distribusi capaian pembelajaran peserta pada seluruh kursus aktif.'
              : 'Ragam jenis konten pembelajaran yang tersedia bagi peserta.'
          }
          action={
            <div className="inline-flex rounded-lg border border-outline bg-surface-low p-0.5">
              <button
                type="button"
                data-dls-action-ignore="true"
                aria-pressed={distTab === 'progress'}
                onClick={() => setDistTab('progress')}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  distTab === 'progress'
                    ? 'bg-white text-on-surface shadow-2xs dark:bg-[#242424]'
                    : 'text-muted hover:text-on-surface'
                }`}
              >
                Progres
              </button>
              <button
                type="button"
                data-dls-action-ignore="true"
                aria-pressed={distTab === 'formats'}
                onClick={() => setDistTab('formats')}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  distTab === 'formats'
                    ? 'bg-white text-on-surface shadow-2xs dark:bg-[#242424]'
                    : 'text-muted hover:text-on-surface'
                }`}
              >
                Format
              </button>
            </div>
          }
          footer={
            <div className="grid grid-cols-3 gap-1.5 text-center sm:gap-2">
              <div>
                <span className="block text-[11px] uppercase tracking-[0.04em] text-muted">Aktif</span>
                <strong className="font-mono text-sm font-bold text-on-surface">
                  {analytics?.progressDistribution?.status?.active ?? 0}
                </strong>
              </div>
              <div>
                <span className="block text-[11px] uppercase tracking-[0.04em] text-muted">Lulus</span>
                <strong className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  {analytics?.progressDistribution?.status?.completed ?? 0}
                </strong>
              </div>
              <div>
                <span className="block text-[11px] uppercase tracking-[0.04em] text-muted">Rata Nilai</span>
                <strong className="font-mono text-sm font-bold text-primary">
                  {s.avgScore !== null && s.avgScore !== undefined ? s.avgScore : '—'}
                </strong>
              </div>
            </div>
          }
        >
          <SectionErrorBoundary resetKey={distTab} title="Grafik distribusi gagal dimuat.">
            {renderDistributionChartContent(loading, distTab, analytics)}
          </SectionErrorBoundary>
        </Card>
      </section>

      <DashboardRecentLists loading={loading} courses={courses} activities={activities} />

      <DashboardQuickActions quickActions={quickActions} />
    </div>
  );
}
