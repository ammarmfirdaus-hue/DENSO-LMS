import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useOutletContext } from 'react-router-dom';
import {
  Activity,
  CalendarCheck,
  CheckCircle2,
  ChevronsUpDown,
  Download,
  History,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { api } from '../../api/client';
import Button from '../../components/Button';
import Card from '../../components/Card';
import ListFilterBar from '../../components/ListFilterBar';
import ListSkeleton from '../../components/ListSkeleton';
import PageHeader from '../../components/PageHeader';
import Pagination, { usePagination } from '../../components/Pagination';
import SearchableSelect from '../../components/SearchableSelect';
import StatCard from '../../components/StatCard';
import SwipeToDeleteRow from '../../components/SwipeToDeleteRow';
import showAlert from '../../utils/alert';
import { useQueryParamState } from '../../hooks/useQueryParamState';
import { ActivityDetailModal, ActivityFeedRow } from './components/ActivityLogViews';
import UserActivityDirectory from './components/UserActivityDirectory';
import UserActivityModal from './components/UserActivityModal';
import { exportUserDirectoryExcel } from './utils/userActivityUtils';
import { exportActivityExcel, formatActivityTypeLabel } from './utils/activityUtils';

const ACTIVITY_CONTENT_HIDDEN_KEY = 'dls_activity_content_hidden';

// Evaluates tab, type, and free-text filters for an activity item.
function matchesActivityFilter(item, statusTab, type, query) {
  const activityTypeLower = String(item.activity_type || '').toLowerCase();
  if (statusTab === 'jobs' && item.activity_source !== 'job') return false;
  if (statusTab === 'failed' && item.item_status !== 'failed' && !activityTypeLower.includes('gagal')) return false;
  if (statusTab === 'completed' && item.item_status !== 'completed' && !activityTypeLower.includes('berhasil'))
    return false;
  if (type !== 'all' && item.activity_type !== type) return false;
  if (!query) return true;
  const haystack = [
    item.description,
    item.activity_type,
    item.item_label,
    item.message,
    item.job_id,
    item.actor_name,
    item.created_at,
  ]
    .map((part) => part || '')
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
}

// Empty state card when activity list is filtered out or empty.
function ActivityEmptyState({ loading, hasItems }) {
  let title = 'Belum ada catatan aktivitas';
  if (loading) title = 'Memuat aktivitas...';
  else if (hasItems) title = 'Tidak ada catatan yang cocok';
  const subtitle = loading
    ? 'Mohon tunggu sebentar.'
    : 'Catatan aktivitas dan antrean background job akan tampil di sini secara realtime.';
  return (
    <div className="px-6 py-12 text-center">
      <History className="mx-auto size-10 text-muted/60" />
      <h3 className="mt-3 font-bold text-on-surface">{title}</h3>
      <p className="mt-1 text-xs text-muted">{subtitle}</p>
    </div>
  );
}

ActivityEmptyState.propTypes = {
  loading: PropTypes.bool,
  hasItems: PropTypes.bool,
};

function hasNextServerPage(pagination) {
  return Boolean(pagination?.hasMore || (pagination && pagination.page < pagination.totalPages));
}

function ActivityStatsSection({ total, todayCount, completedJobsCount, failedJobsCount, loading }) {
  return (
    <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <StatCard
        label="Total Log Tercatat"
        to="/activity?tab=all#activity-list"
        value={total}
        icon={<Activity className="size-5" />}
        tone="secondary"
        subtext="Hingga 100 aktivitas terbaru"
        loading={loading}
      />
      <StatCard
        label="Aktivitas Hari Ini"
        to="/activity?tab=all#activity-list"
        value={todayCount}
        icon={<CalendarCheck className="size-5" />}
        tone="info"
        subtext="Log tercatat sejak 00.00 WIB"
        loading={loading}
      />
      <StatCard
        label="Antrean Berhasil"
        to="/activity?tab=completed#activity-list"
        value={completedJobsCount}
        icon={<CheckCircle2 className="size-5" />}
        tone="tertiary"
        subtext="Proses latar belakang selesai"
        loading={loading}
      />
      <StatCard
        label="Kendala / Gagal"
        to="/activity?tab=failed#activity-list"
        value={failedJobsCount}
        icon={<XCircle className="size-5" />}
        tone={failedJobsCount > 0 ? 'primary' : 'neutral'}
        subtext={failedJobsCount > 0 ? 'Perlu pemeriksaan ulang' : 'Semua proses berjalan lancar'}
        loading={loading}
      />
    </section>
  );
}

ActivityStatsSection.propTypes = {
  total: PropTypes.number.isRequired,
  todayCount: PropTypes.number.isRequired,
  completedJobsCount: PropTypes.number.isRequired,
  failedJobsCount: PropTypes.number.isRequired,
  loading: PropTypes.bool,
};

function getActivityListSubtitle(shown, total, isAdmin) {
  const swipeHint = isAdmin && shown > 0 ? ' Geser item ke kiri untuk menghapus.' : '';
  return `Menampilkan ${shown} dari ${total} catatan aktivitas terbaru.${swipeHint}`;
}

function getExportButtonDisabled(isUserView, userLoading, userCount, loading, filteredCount) {
  if (isUserView) return userLoading || userCount === 0;
  return loading || filteredCount === 0;
}

// Activity and background-job monitor with live refresh via dls_activity_changed events.
export default function ActivityPage() {
  const user = useOutletContext();
  const isAdmin = user?.role === 'admin';
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [contentHiddenByDefault, setContentHiddenByDefault] = useState(() => {
    try {
      return localStorage.getItem(ACTIVITY_CONTENT_HIDDEN_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [toggledContentIds, setToggledContentIds] = useState(() => new Set());
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [statusTab, setStatusTab] = useQueryParamState('tab', 'all');
  const [viewMode, setViewMode] = useQueryParamState('view', 'feed');
  const isUserView = viewMode === 'users';
  const [viewingActivity, setViewingActivity] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [userRefreshSignal, setUserRefreshSignal] = useState(0);
  const [userExportRows, setUserExportRows] = useState([]);
  const [userLoading, setUserLoading] = useState(false);

  const handleUserDataChange = useCallback(({ users: nextUsers, loading: nextLoading }) => {
    setUserExportRows(nextUsers || []);
    setUserLoading(Boolean(nextLoading));
  }, []);

  const toggleAllContent = () => {
    setContentHiddenByDefault((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(ACTIVITY_CONTENT_HIDDEN_KEY, String(next));
      } catch {
        /* ignore storage failure */
      }
      return next;
    });
    setToggledContentIds(new Set());
  };

  const toggleRowContent = useCallback((item) => {
    const key = String(item?.activity_id ?? '');
    if (!key) return;
    setToggledContentIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const [serverPage, setServerPage] = useState(1);
  const [hasMoreServer, setHasMoreServer] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  // Fetches the initial activity page progressively and re-fetches on dls_activity_changed events.
  const load = useCallback(
    () =>
      api('/dashboard/activity?page=1&limit=30')
        .then((value) => {
          setItems(value.activities || []);
          setServerPage(1);
          setHasMoreServer(hasNextServerPage(value.pagination));
          setError('');
        })
        .catch((e) => {
          setError(e.message);
          void showAlert.error('Gagal Memuat Log Aktivitas', e.message);
        })
        .finally(() => setLoading(false)),
    []
  );

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMoreServer) return;
    setLoadingMore(true);
    try {
      const nextPage = serverPage + 1;
      const value = await api(`/dashboard/activity?page=${nextPage}&limit=30`);
      const incoming = value.activities || [];
      setItems((prev) => {
        const seen = new Set(prev.map((row) => String(row.activity_id)));
        return [...prev, ...incoming.filter((row) => !seen.has(String(row.activity_id)))];
      });
      setServerPage(nextPage);
      setHasMoreServer(
        Boolean(value.pagination?.hasMore || (value.pagination && value.pagination.page < value.pagination.totalPages))
      );
    } catch (e) {
      void showAlert.error('Gagal Memuat Log Berikutnya', e.message);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMoreServer, serverPage]);

  useEffect(() => {
    let active = true;
    void load();
    const handleActivityChange = () => {
      if (active) void load();
    };
    window.addEventListener('dls_activity_changed', handleActivityChange);
    return () => {
      active = false;
      window.removeEventListener('dls_activity_changed', handleActivityChange);
    };
  }, [load]);

  const types = useMemo(
    () =>
      [...new Set(items.map((item) => item.activity_type).filter(Boolean))].sort((a, b) =>
        String(a).localeCompare(String(b))
      ),
    [items]
  );

  const failedJobsCount = useMemo(
    () => items.filter((item) => item.activity_source === 'job' && item.item_status === 'failed').length,
    [items]
  );

  const completedJobsCount = useMemo(
    () => items.filter((item) => item.activity_source === 'job' && item.item_status === 'completed').length,
    [items]
  );

  const todayCount = useMemo(
    () => items.filter((item) => new Date(item.created_at).toDateString() === new Date().toDateString()).length,
    [items]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => matchesActivityFilter(item, statusTab, type, query));
  }, [items, statusTab, type, search]);

  const page = usePagination(filtered, 25);

  const handleDeleteEntry = useCallback(
    async (item) => {
      if (!isAdmin || !item?.activity_id || deleting) return;
      setDeleting(true);
      try {
        await api(`/dashboard/activity/${encodeURIComponent(item.activity_id)}`, { method: 'DELETE' });
        setItems((prev) => prev.filter((row) => row.activity_id !== item.activity_id));
        setViewingActivity((prev) => (prev?.activity_id === item.activity_id ? null : prev));
        void showAlert.success('Log Dihapus', 'Catatan aktivitas berhasil dihapus.');
        window.dispatchEvent(new CustomEvent('dls_activity_changed'));
      } catch (e) {
        void showAlert.error('Gagal Menghapus Log', e.message);
      } finally {
        setDeleting(false);
      }
    },
    [isAdmin, deleting]
  );

  const handleClearAll = async () => {
    if (!isAdmin || deleting || !items.length) return;
    const confirmed = await showAlert.confirm({
      title: 'Hapus Semua Log Aktivitas?',
      text: 'Seluruh riwayat aktivitas admin, student, dan log antrean yang telah selesai akan dihapus permanen.',
      confirmText: 'Ya, Hapus Semua',
      cancelText: 'Batal',
      danger: true,
      icon: 'warning',
    });
    if (!confirmed) return;
    setDeleting(true);
    try {
      await api('/dashboard/activity', { method: 'DELETE' });
      setItems([]);
      setViewingActivity(null);
      void showAlert.success('Riwayat Dibersihkan', 'Seluruh log aktivitas berhasil dihapus.');
      window.dispatchEvent(new CustomEvent('dls_activity_changed'));
    } catch (e) {
      void showAlert.error('Gagal Menghapus Semua Log', e.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleHeaderRefresh = () => {
    if (isUserView) {
      setUserRefreshSignal((prev) => prev + 1);
      return undefined;
    }
    setLoading(true);
    return load();
  };

  const handleHeaderExport = () => {
    if (isUserView) {
      exportUserDirectoryExcel(userExportRows);
      return;
    }
    exportActivityExcel(filtered);
  };

  const exportDisabled = getExportButtonDisabled(
    isUserView,
    userLoading,
    userExportRows.length,
    loading,
    filtered.length
  );
  const headerButtonVariant = isUserView ? 'primary' : 'outline';
  const headerButtonIcon = isUserView ? <History className="size-3.5" /> : <Users className="size-3.5" />;
  const headerButtonLabel = isUserView ? 'Lihat Log Global' : 'Lihat Aktivitas User';
  const toggleViewMode = () => setViewMode(isUserView ? 'feed' : 'users');
  const activeRefreshing = isUserView ? userLoading : loading;

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Sistem & Pemeliharaan"
        title="Log Aktivitas"
        description="Log aktivitas pengguna & antrean proses."
        onRefresh={handleHeaderRefresh}
        refreshing={activeRefreshing}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant={headerButtonVariant}
              size="sm"
              icon={headerButtonIcon}
              onClick={toggleViewMode}
            >
              {headerButtonLabel}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Download className="size-3.5" />}
              onClick={handleHeaderExport}
              disabled={exportDisabled}
            >
              Export Excel
            </Button>
          </div>
        }
      />

      {isUserView ? (
        <UserActivityDirectory
          isAdmin={isAdmin}
          refreshSignal={userRefreshSignal}
          onSelectUser={setSelectedUser}
          onDataChange={handleUserDataChange}
        />
      ) : (
        <>
          <ActivityStatsSection
            total={items.length}
            todayCount={todayCount}
            completedJobsCount={completedJobsCount}
            failedJobsCount={failedJobsCount}
            loading={loading}
          />

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <Card
            id="activity-list"
            className="scroll-mt-20"
            noPadding
            title="Log Aktivitas & Antrean"
            subtitle={getActivityListSubtitle(filtered.length, items.length, isAdmin)}
            action={
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-expanded={!contentHiddenByDefault}
                  icon={<ChevronsUpDown className="size-3.5" />}
                  onClick={toggleAllContent}
                >
                  {contentHiddenByDefault ? 'Tampilkan Isi' : 'Sembunyikan Isi'}
                </Button>
                {isAdmin && (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    disabled={deleting || loading || items.length === 0}
                    icon={<Trash2 className="size-3.5" />}
                    onClick={handleClearAll}
                  >
                    Hapus Semua
                  </Button>
                )}
              </>
            }
          >
            <div className="border-b border-outline/40 p-5 dark:border-[#2e2e2e]">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
                <div className="flex-1 [&_[role=search]]:mb-0">
                  <ListFilterBar
                    search={search}
                    onSearch={setSearch}
                    placeholder="Cari aktivitas, NPK, nomor antrean, kendala, atau tanggal..."
                    filter={type}
                    onFilter={setType}
                    label="Filter jenis aktivitas"
                    options={[
                      { value: 'all', label: 'Semua jenis' },
                      ...types.map((value) => ({ value, label: formatActivityTypeLabel(value) })),
                    ]}
                  />
                </div>
                <SearchableSelect
                  value={statusTab}
                  onChange={(e) => setStatusTab(e.target.value)}
                  title="Filter Status Aktivitas"
                  placeholder="Semua Catatan"
                  clearable={false}
                  aria-label="Filter status aktivitas"
                  className="h-10 w-full cursor-pointer rounded-md border border-outline bg-surface-lowest px-3 text-sm font-semibold text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 lg:w-64 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                  options={[
                    { value: 'all', label: `Semua Catatan (${items.length})` },
                    { value: 'jobs', label: `Log Antrean & Job (${completedJobsCount + failedJobsCount})` },
                    { value: 'failed', label: `Kendala / Gagal (${failedJobsCount})` },
                    { value: 'completed', label: `Berhasil (${completedJobsCount})` },
                  ]}
                />
              </div>
            </div>

            {loading || page.listLoading ? (
              <div className="p-4">
                <ListSkeleton variant="rows" count={5} />
              </div>
            ) : null}
            <Pagination position="top" {...page} onPageChange={page.setPage} onPageSizeChange={page.setPageSize} />
            {!(loading || page.listLoading) && page.pagedItems.length > 0 && (
              <div className="divide-y divide-outline/30 dark:divide-[#2e2e2e]">
                {page.pagedItems.map((item, idx) => {
                  const rowKey = String(item.activity_id ?? '');
                  const rowHidden = contentHiddenByDefault
                    ? !toggledContentIds.has(rowKey)
                    : toggledContentIds.has(rowKey);
                  return (
                    <SwipeToDeleteRow
                      key={item.activity_id || idx}
                      disabled={!isAdmin || deleting}
                      ariaLabel={`Hapus log ${item.description || item.activity_id || ''}`.trim()}
                      onDelete={() => void handleDeleteEntry(item)}
                    >
                      <ActivityFeedRow
                        item={item}
                        isContentHidden={rowHidden}
                        onToggleContent={toggleRowContent}
                        onSelect={setViewingActivity}
                        onDelete={isAdmin ? handleDeleteEntry : undefined}
                      />
                    </SwipeToDeleteRow>
                  );
                })}
              </div>
            )}
            {!(loading || page.listLoading) && page.pagedItems.length === 0 && (
              <ActivityEmptyState loading={loading} hasItems={items.length > 0} />
            )}

            <Pagination {...page} onPageChange={page.setPage} onPageSizeChange={page.setPageSize} />
            {hasMoreServer && (
              <div className="flex justify-center border-t border-outline/40 p-3 dark:border-[#2e2e2e]">
                <Button type="button" variant="outline" size="sm" loading={loadingMore} onClick={loadMore}>
                  Muat Lebih Banyak Log
                </Button>
              </div>
            )}
          </Card>
        </>
      )}

      <ActivityDetailModal
        activity={viewingActivity}
        onClose={() => setViewingActivity(null)}
        onDelete={isAdmin ? handleDeleteEntry : undefined}
      />

      <UserActivityModal selectedUser={selectedUser} onClose={() => setSelectedUser(null)} />
    </div>
  );
}
