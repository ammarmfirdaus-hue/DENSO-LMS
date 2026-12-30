import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Bell, BellRing, CheckCheck, ChevronsUpDown, Plus, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import showAlert from '../../utils/alert';
import Button from '../../components/Button';
import Card from '../../components/Card';
import ListSkeleton from '../../components/ListSkeleton';
import ModalNotif from '../../components/ModalNotif';
import PageHeader from '../../components/PageHeader';
import Pagination from '../../components/Pagination';
import SearchInput from '../../components/SearchInput';
import SwipeToDeleteRow from '../../components/SwipeToDeleteRow';
import { hasPermission } from '../../utils/access-control';
import NotificationCard from './components/NotificationCard';
import NotificationComposeModal from './components/NotificationComposeModal';
import { useNotificationsState } from './hooks/useNotificationsState';
import { CATEGORIES } from './utils/notificationsUtils';

function renderNotificationRows(s) {
  if (s.loading || s.page.listLoading) {
    return <ListSkeleton variant="rows" count={4} />;
  }
  if (!s.filtered.length) {
    return (
      <Card className="border-dashed py-10 text-center">
        <p className="font-bold text-on-surface">{s.items.length ? 'Tidak ada hasil' : 'Belum ada notifikasi'}</p>
        <p className="mt-1 text-xs text-muted">
          {s.items.length
            ? 'Coba ubah kata kunci pencarian atau pilih kategori lain.'
            : 'Notifikasi baru akan tampil di sini.'}
        </p>
      </Card>
    );
  }
  return s.page.pagedItems.map((item) => (
    <SwipeToDeleteRow
      key={item.notification_id}
      className="rounded-xl"
      disabled={s.busy}
      ariaLabel={`Hapus notifikasi ${item.title || ''}`.trim()}
      onDelete={() => void s.deleteNotification(item.notification_id)}
    >
      <NotificationCard
        item={item}
        isExpanded={s.expandedIds.has(String(item.notification_id))}
        onToggleExpand={s.toggleNotificationExpand}
        onMarkRead={s.markRead}
        onDelete={s.deleteNotification}
        onOpenPopup={s.setSelectedDetail}
      />
    </SwipeToDeleteRow>
  ));
}

// Notification center for reading announcements and broadcasting to roles or specific members with optional images/popups.
export default function NotificationsPage() {
  const user = useOutletContext();
  const isAdmin = user?.role === 'admin';
  const canSendNotifications = hasPermission(user, 'notifications.send');
  const s = useNotificationsState({ isAdmin, canSendNotifications });
  const [runningReminders, setRunningReminders] = useState(false);

  async function handleRunReminders() {
    setRunningReminders(true);
    try {
      const res = await api('/notifications/run-reminders', { method: 'POST', body: '{}' });
      void showAlert.success('Pengingat Otomatis Dijalankan', res?.message || 'Pengecekan pengingat selesai.');
      await s.loadNotifications({ silent: true });
    } catch (err) {
      void showAlert.error('Gagal Menjalankan Pengingat', err?.message || 'Coba kembali.');
    } finally {
      setRunningReminders(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Pusat Informasi"
        title="Notifikasi"
        description="Kirim pengumuman dan pantau pemberitahuan."
        onRefresh={s.loadNotifications}
        refreshing={s.loading}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-lg border border-outline/60 bg-surface-lowest px-3.5 py-2 text-xs font-semibold text-on-surface-variant dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#dedede]">
              <Bell className="size-3.5 text-primary" />
              {s.unreadCount} pesan belum dibaca
            </span>
            {isAdmin && (
              <Button
                type="button"
                variant="outline"
                loading={runningReminders}
                disabled={runningReminders}
                icon={<BellRing className="size-4" />}
                onClick={() => {
                  void handleRunReminders();
                }}
              >
                Jalankan Pengingat
              </Button>
            )}
            {canSendNotifications && (
              <Button
                type="button"
                variant="primary"
                icon={<Plus className="size-4" />}
                onClick={() => s.setSendModalOpen(true)}
              >
                Kirim Notifikasi
              </Button>
            )}
          </div>
        }
      />

      {s.error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {s.error}
        </div>
      )}
      {s.notice && (
        <output className="block rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {s.notice}
        </output>
      )}

      {canSendNotifications && (
        <NotificationComposeModal
          isOpen={s.sendModalOpen}
          onClose={() => s.setSendModalOpen(false)}
          isAdmin={isAdmin}
          busy={s.busy}
          onSubmit={s.sendNotification}
          targetMode={s.targetMode}
          setTargetMode={s.setTargetMode}
          targetRoles={s.targetRoles}
          toggleAudience={s.toggleAudience}
          selectedMembers={s.selectedMembers}
          membersList={s.membersList}
          filteredMembers={s.filteredMembers}
          membersLoading={s.membersLoading}
          memberSearch={s.memberSearch}
          setMemberSearch={s.setMemberSearch}
          selectAllFilteredMembers={s.selectAllFilteredMembers}
          deselectAllMembers={s.deselectAllMembers}
          toggleMember={s.toggleMember}
          viewingMemberDetail={s.viewingMemberDetail}
          setViewingMemberDetail={s.setViewingMemberDetail}
          imageFile={s.imageFile}
          imagePreview={s.imagePreview}
          imageCompressing={s.imageCompressing}
          handleImageSelect={s.handleImageSelect}
          removeImage={s.removeImage}
          sendEmail={s.sendEmail}
          setSendEmail={s.setSendEmail}
          showPopup={s.showPopup}
          setShowPopup={s.setShowPopup}
        />
      )}

      <section id="notifications-list" className="scroll-mt-20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-on-surface">Notifikasi Terbaru</h2>
            <p className="text-xs text-muted">
              Menampilkan sampai 100 notifikasi terakhir.
              {s.filtered.length ? ' Geser item ke kiri untuk menghapus.' : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!s.pagedKeys.length}
              icon={<ChevronsUpDown className="size-4" />}
              onClick={s.toggleAllNotifications}
            >
              {s.allPagedExpanded ? 'Tutup Semua' : 'Buka Semua'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={s.busy || s.unreadCount === 0}
              icon={<CheckCheck className="size-4" />}
              onClick={s.markAllRead}
            >
              Tandai Semua Dibaca
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={s.busy || s.items.length === 0}
              icon={<Trash2 className="size-4" />}
              onClick={s.clearNotificationHistory}
            >
              Hapus Riwayat
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <SearchInput
            value={s.search}
            onChange={(event) => s.setSearch(event.target.value)}
            onClear={() => s.setSearch('')}
            id="notif-search-input"
            name="notif_search"
            aria-label="Cari notifikasi"
            placeholder="Cari judul, isi pesan, atau pengirim notifikasi..."
            className="h-10 w-full min-w-0 rounded-md border border-outline bg-surface-lowest pl-9 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
          />

          <div className="max-w-full overflow-x-auto overscroll-x-contain pb-1">
            <div
              className="flex w-max min-w-full gap-1 rounded-lg border border-outline/50 bg-surface-lowest p-1 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]"
              role="tablist"
              aria-label="Filter kategori notifikasi"
            >
              {CATEGORIES.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  data-dls-action-ignore="true"
                  aria-selected={s.filter === key}
                  onClick={() => s.setFilter(key)}
                  className={`min-h-10 sm:min-h-8 shrink-0 whitespace-nowrap rounded-md px-3 text-xs font-semibold transition ${
                    s.filter === key
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-muted hover:bg-surface-low hover:text-on-surface dark:hover:bg-[#242424]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {Boolean(s.filtered.length) && (
          <Card noPadding className="overflow-hidden">
            <Pagination
              position="top"
              {...s.page}
              onPageChange={s.page.setPage}
              onPageSizeChange={s.page.setPageSize}
              pageSizes={[25, 50, 100, 200]}
            />
          </Card>
        )}

        <div className="space-y-2.5" aria-live="polite">
          {renderNotificationRows(s)}
        </div>

        {Boolean(s.filtered.length) && (
          <Card noPadding className="overflow-hidden">
            <Pagination
              {...s.page}
              onPageChange={s.page.setPage}
              onPageSizeChange={s.page.setPageSize}
              pageSizes={[25, 50, 100, 200]}
            />
          </Card>
        )}

        {s.hasMoreServer && (
          <div className="flex justify-center pt-1">
            <Button type="button" variant="outline" size="sm" loading={s.loadingMore} onClick={s.loadMoreNotifications}>
              Muat Lebih Banyak Notifikasi
            </Button>
          </div>
        )}
      </section>

      <ModalNotif
        isOpen={Boolean(s.selectedDetail)}
        notification={s.selectedDetail}
        onClose={() => {
          if (s.selectedDetail?.notification_id != null) {
            window.dispatchEvent(
              new CustomEvent('dls_notif_modal_closed', {
                detail: { notificationId: s.selectedDetail.notification_id },
              })
            );
          }
          s.setSelectedDetail(null);
        }}
      />
    </div>
  );
}
