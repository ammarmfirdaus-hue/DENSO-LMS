import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import {
  AlertTriangle,
  BookOpen,
  ClipboardCheck,
  Eye,
  GraduationCap,
  ShieldAlert,
  UserCheck,
  UserCog,
  Users,
} from 'lucide-react';
import { api } from '../../../api/client';
import Card from '../../../components/Card';
import ListSkeleton from '../../../components/ListSkeleton';
import Pagination from '../../../components/Pagination';
import SearchInput from '../../../components/SearchInput';
import SearchableSelect from '../../../components/SearchableSelect';
import StatCard from '../../../components/StatCard';
import StatusBadge from '../../../components/StatusBadge';
import UserAvatar from '../../../components/UserAvatar';
import showAlert from '../../../utils/alert';
import { formatActivityDate } from '../utils/activityUtils';
import { formatReadingDuration, formatRelativeTime, getRoleDisplayLabel } from '../utils/userActivityUtils';

function renderUserMetricChips(user) {
  const m = user.metrics || {};
  if (user.role === 'student') {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-md border border-outline/40 bg-surface-low px-2 py-0.5 text-[11px] font-semibold text-on-surface dark:border-[#3f3f3f] dark:bg-[#242424]">
          <BookOpen className="size-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          {m.completed_courses || 0}/{m.courses_count || 0} Course
        </span>
        <span className="inline-flex items-center gap-1 rounded-md border border-outline/40 bg-surface-low px-2 py-0.5 text-[11px] font-semibold text-on-surface dark:border-[#3f3f3f] dark:bg-[#242424]">
          <ClipboardCheck className="size-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          {m.exam_attempts || 0} Ujian{m.avg_score != null ? ` (${m.avg_score})` : ''}
        </span>
        {(m.violations_count || 0) > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <AlertTriangle className="size-3" aria-hidden="true" />
            {m.violations_count} Pelanggaran
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 rounded-md border border-outline/40 bg-surface-low px-2 py-0.5 text-[11px] font-semibold text-on-surface dark:border-[#3f3f3f] dark:bg-[#242424]">
        <BookOpen className="size-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        {m.courses_count || 0} Course
      </span>
      <span className="inline-flex items-center gap-1 rounded-md border border-outline/40 bg-surface-low px-2 py-0.5 text-[11px] font-semibold text-on-surface dark:border-[#3f3f3f] dark:bg-[#242424]">
        <UserCheck className="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        {(m.reviews_count || 0) + (m.submissions_count || 0)} Konten/Review
      </span>
      {(m.sessions_count || 0) > 0 && (
        <span className="inline-flex items-center gap-1 rounded-md border border-outline/40 bg-surface-low px-2 py-0.5 text-[11px] font-semibold text-muted dark:border-[#3f3f3f] dark:bg-[#242424]">
          {m.sessions_count} Sesi
        </span>
      )}
    </div>
  );
}

const SEARCH_INPUT_CLASS =
  'h-10 w-full rounded-md border border-outline bg-surface-lowest pl-9 text-sm font-medium text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';
const SELECT_INPUT_CLASS =
  'h-10 w-full cursor-pointer rounded-md border border-outline bg-surface-lowest px-3 text-sm font-semibold text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

// Standardized searchable/filterable directory table of students & staff with cross-DB activity telemetry.
export default function UserActivityDirectory({ isAdmin, refreshSignal, onSelectUser, onDataChange }) {
  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [sortBy, setSortBy] = useState('recent');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const requestParams = new URLSearchParams({
    page: String(page),
    limit: String(pageSize),
    role: roleFilter,
    status: statusFilter,
    department: deptFilter,
    sort: sortBy,
    _r: String(refreshSignal || 0),
  });
  if (searchQuery) requestParams.set('search', searchQuery);
  const requestKey = requestParams.toString();
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;

    api(`/dashboard/activity/users?${requestKey}`)
      .then((data) => {
        if (!active) return;
        const nextUsers = data.users || [];
        setUsers(nextUsers);
        setSummary(data.summary || null);
        setDepartments(data.departments || []);
        setPagination(data.pagination || { page, limit: pageSize, total: nextUsers.length, totalPages: 1 });
        setError('');
        onDataChange?.({ users: nextUsers, summary: data.summary || null, loading: false });
      })
      .catch((e) => {
        if (!active) return;
        setError(e.message);
        onDataChange?.({ users: [], summary: null, loading: false });
        void showAlert.error('Gagal Memuat Daftar Aktivitas User', e.message);
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [requestKey, page, pageSize, onDataChange]);

  const handleRowKeyDown = (event, user) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelectUser(user);
    }
  };

  const roleOptions = isAdmin
    ? [
        { value: 'all', label: 'Semua Peran' },
        { value: 'student', label: 'Student' },
        { value: 'teacher', label: 'Teacher' },
        { value: 'reviewer', label: 'Reviewer' },
        { value: 'admin', label: 'Admin' },
      ]
    : [
        { value: 'all', label: 'Student & Akun Saya' },
        { value: 'student', label: 'Student' },
        { value: 'teacher', label: 'Teacher' },
      ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Total Pengguna"
          value={summary?.total_users ?? 0}
          icon={<Users className="size-5" />}
          tone="secondary"
          subtext={`${summary?.active_7d ?? 0} aktif dalam 7 hari terakhir`}
          loading={loading && !summary}
        />
        <StatCard
          label="Student Terpantau"
          value={summary?.total_students ?? 0}
          icon={<GraduationCap className="size-5" />}
          tone="info"
          subtext="Akun peserta pembelajaran aktif"
          loading={loading && !summary}
        />
        <StatCard
          label="Teacher & Staff"
          value={summary?.total_staff ?? 0}
          icon={<UserCog className="size-5" />}
          tone="tertiary"
          subtext={
            isAdmin
              ? `${summary?.total_teachers ?? 0} Teacher · ${summary?.total_reviewers ?? 0} Reviewer`
              : 'Cakupan akun Anda'
          }
          loading={loading && !summary}
        />
        <StatCard
          label="Pelanggaran Ujian"
          value={summary?.total_violations ?? 0}
          icon={<ShieldAlert className="size-5" />}
          tone={(summary?.total_violations ?? 0) > 0 ? 'primary' : 'neutral'}
          subtext={
            (summary?.total_violations ?? 0) > 0 ? 'Klik user untuk audit proctoring' : 'Tidak ada pelanggaran tercatat'
          }
          loading={loading && !summary}
        />
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <Card
        id="user-activity-list"
        className="scroll-mt-20"
        noPadding
        title="Daftar Aktivitas Pengguna"
        subtitle={`Menampilkan ${users.length} dari ${pagination.total} pengguna. Klik baris atau ikon detail untuk membuka riwayat aktivitas lengkap (ujian, kursus, materi, forum, sesi login, & lainnya).`}
      >
        <div className="border-b border-outline/40 p-4 sm:p-5 dark:border-[#2e2e2e]">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
            <div className="md:col-span-2 xl:col-span-4">
              <SearchInput
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onClear={() => setSearchInput('')}
                placeholder="Cari NPK, nama, email, departemen, jabatan..."
                aria-label="Cari pengguna"
                className={SEARCH_INPUT_CLASS}
              />
            </div>

            <div className="xl:col-span-2">
              <SearchableSelect
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                title="Filter Peran"
                placeholder="Semua Peran"
                clearable={false}
                aria-label="Filter peran pengguna"
                className={SELECT_INPUT_CLASS}
                options={roleOptions}
              />
            </div>

            <div className="xl:col-span-2">
              <SearchableSelect
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                title="Filter Status Akun"
                placeholder="Semua Status"
                clearable={false}
                aria-label="Filter status akun"
                className={SELECT_INPUT_CLASS}
                options={[
                  { value: 'all', label: 'Semua Status' },
                  { value: 'active', label: 'Aktif' },
                  { value: 'inactive', label: 'Nonaktif' },
                ]}
              />
            </div>

            <div className="xl:col-span-2">
              <SearchableSelect
                value={deptFilter}
                onChange={(e) => {
                  setDeptFilter(e.target.value);
                  setPage(1);
                }}
                title="Filter Departemen"
                placeholder="Semua Departemen"
                clearable={false}
                aria-label="Filter departemen"
                className={SELECT_INPUT_CLASS}
                options={[
                  { value: 'all', label: 'Semua Departemen' },
                  ...departments.map((dept) => ({ value: dept, label: dept })),
                ]}
              />
            </div>

            <div className="xl:col-span-2">
              <SearchableSelect
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value);
                  setPage(1);
                }}
                title="Urutkan Pengguna"
                placeholder="Aktivitas Terbaru"
                clearable={false}
                aria-label="Urutkan pengguna"
                className={SELECT_INPUT_CLASS}
                options={[
                  { value: 'recent', label: 'Aktivitas Terbaru' },
                  { value: 'activities_desc', label: 'Total Log Terbanyak' },
                  { value: 'violations_desc', label: 'Pelanggaran Terbanyak' },
                  { value: 'name_asc', label: 'Nama (A–Z)' },
                  { value: 'npk_asc', label: 'NPK (Terkecil)' },
                ]}
              />
            </div>
          </div>
        </div>

        {loading && (
          <div className="p-4">
            <ListSkeleton variant="rows" count={5} />
          </div>
        )}

        {!loading && users.length === 0 && (
          <div className="px-6 py-12 text-center">
            <Users className="mx-auto size-10 text-muted/60" />
            <h3 className="mt-3 font-bold text-on-surface">Tidak ada pengguna ditemukan</h3>
            <p className="mt-1 text-xs text-muted">Coba ubah kata kunci pencarian atau filter peran/departemen.</p>
          </div>
        )}

        {!loading && users.length > 0 && (
          <>
            <Pagination
              position="top"
              page={pagination.page}
              pageSize={pagination.limit}
              total={pagination.total}
              pageCount={pagination.totalPages}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(Number(nextSize));
                setPage(1);
              }}
            />
            {/* Desktop table view */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-outline/60 bg-surface-low/70 text-[11px] font-bold uppercase tracking-wider text-muted dark:border-[#2e2e2e] dark:bg-[#242424]/50">
                    <th className="px-5 py-3">Pengguna</th>
                    <th className="px-3 py-3">NPK</th>
                    <th className="px-3 py-3">Peran</th>
                    <th className="px-3 py-3">Departemen &amp; Jabatan</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Ringkasan Aktivitas</th>
                    <th className="px-3 py-3 text-center">Total</th>
                    <th className="px-3 py-3">Aktivitas Terakhir</th>
                    <th className="px-4 py-3 text-center">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline/30 dark:divide-[#2e2e2e]">
                  {users.map((u) => (
                    <tr
                      key={`${u.role}-${u.npk}`}
                      tabIndex={0}
                      onClick={() => onSelectUser(u)}
                      onKeyDown={(e) => handleRowKeyDown(e, u)}
                      className="cursor-pointer transition hover:bg-surface-low/80 focus-visible:bg-surface-low focus-visible:outline-none dark:hover:bg-[#242424]/60"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            name={u.fullname}
                            avatarPath={u.avatar_path}
                            sizeClass="size-9"
                            roundedClass="rounded-lg"
                            textClass="text-xs font-bold"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-on-surface">{u.fullname}</p>
                            <p className="truncate text-xs text-muted">{u.email || 'Email tidak tersedia'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 font-mono text-xs font-semibold text-on-surface">{u.npk}</td>
                      <td className="px-3 py-3.5">
                        <StatusBadge status={u.role} label={getRoleDisplayLabel(u.role)} />
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="truncate text-xs font-semibold text-on-surface">{u.department || '—'}</p>
                        <p className="truncate text-[11px] text-muted">{u.position || u.plant || '—'}</p>
                      </td>
                      <td className="px-3 py-3.5">
                        <StatusBadge
                          status={u.status === 'active' ? 'active' : 'inactive'}
                          label={u.status === 'active' ? 'Aktif' : 'Nonaktif'}
                        />
                      </td>
                      <td className="px-3 py-3.5">
                        {renderUserMetricChips(u)}
                        {u.role === 'student' && (u.metrics?.reading_seconds || 0) > 0 && (
                          <p className="mt-1 text-[11px] text-muted">
                            Durasi belajar: {formatReadingDuration(u.metrics.reading_seconds)}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        <span className="inline-flex min-w-[2.25rem] items-center justify-center rounded-md bg-surface-low px-2 py-1 font-mono text-xs font-bold text-on-surface dark:bg-[#242424]">
                          {u.metrics?.total_activities || 0}
                        </span>
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="text-xs font-semibold text-on-surface">
                          {formatRelativeTime(u.last_activity_at)}
                        </p>
                        {u.last_activity_at && (
                          <p className="text-[11px] text-muted">{formatActivityDate(u.last_activity_at)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-center align-middle">
                        <div className="flex items-center justify-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectUser(u);
                            }}
                            aria-label={`Lihat log aktivitas ${u.fullname}`}
                            title="Lihat detail aktivitas lengkap"
                            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-outline/60 text-muted transition hover:border-primary hover:bg-red-50 hover:text-primary dark:border-[#3f3f3f] dark:hover:border-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                          >
                            <Eye className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile/tablet card list */}
            <div className="divide-y divide-outline/30 lg:hidden dark:divide-[#2e2e2e]">
              {users.map((u) => (
                <button
                  key={`${u.role}-${u.npk}-m`}
                  type="button"
                  onClick={() => onSelectUser(u)}
                  className="block w-full cursor-pointer space-y-2.5 p-4 text-left transition hover:bg-surface-low/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary dark:hover:bg-[#242424]/50"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <UserAvatar
                        name={u.fullname}
                        avatarPath={u.avatar_path}
                        sizeClass="size-10"
                        roundedClass="rounded-lg"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-on-surface">{u.fullname}</p>
                        <p className="font-mono text-xs text-muted">
                          {u.npk} · {u.department || 'Tanpa Departemen'}
                        </p>
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-outline/60 text-muted"
                    >
                      <Eye className="size-4" />
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={u.role} label={getRoleDisplayLabel(u.role)} />
                    <StatusBadge
                      status={u.status === 'active' ? 'active' : 'inactive'}
                      label={u.status === 'active' ? 'Aktif' : 'Nonaktif'}
                    />
                    <span className="rounded-md bg-surface-low px-2 py-0.5 font-mono text-[11px] font-bold text-on-surface dark:bg-[#242424]">
                      {u.metrics?.total_activities || 0} log
                    </span>
                    <span className="text-[11px] text-muted">{formatRelativeTime(u.last_activity_at)}</span>
                  </div>
                  {renderUserMetricChips(u)}
                </button>
              ))}
            </div>
          </>
        )}

        <Pagination
          page={pagination.page}
          pageSize={pagination.limit}
          total={pagination.total}
          pageCount={pagination.totalPages}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(Number(nextSize));
            setPage(1);
          }}
        />
      </Card>
    </div>
  );
}

UserActivityDirectory.propTypes = {
  isAdmin: PropTypes.bool,
  refreshSignal: PropTypes.number,
  onSelectUser: PropTypes.func.isRequired,
  onDataChange: PropTypes.func,
};
