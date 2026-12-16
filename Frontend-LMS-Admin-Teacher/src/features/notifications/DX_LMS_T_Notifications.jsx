import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  ClipboardCheck,
  Eye,
  Image as ImageIcon,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  Settings,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { api, resolveNotificationImageUrl } from '../../api/client';
import PageHeader from '../../components/PageHeader';
import Card from '../../components/Card';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import ModalNotif from '../../components/ModalNotif';
import SearchInput from '../../components/SearchInput';
import StatusBadge from '../../components/StatusBadge';
import Pagination, { usePagination } from '../../components/Pagination';
import ListSkeleton from '../../components/ListSkeleton';
import ProgressiveImage from '../../components/ProgressiveImage';
import usePersistentDraft from '../../hooks/usePersistentDraft';
import { useQueryParamState } from '../../utils/useQueryParamState';
import showAlert from '../../utils/alert';
import { hasPermission } from '../../utils/access-control';
import { compressImageToWebP } from '../../utils/compress-forum-image';

const CATEGORIES = [
  ['all', 'Semua'],
  ['unread', 'Belum dibaca'],
  ['important', 'Penting'],
  ['announcement', 'Pengumuman'],
  ['course', 'Course'],
  ['assessment', 'Assessment'],
  ['forum', 'Forum'],
  ['system', 'System']
];

const AUDIENCES = [
  ['student', 'Student'],
  ['teacher', 'Teacher'],
  ['admin', 'Admin']
];

const CATEGORY_NAME = Object.fromEntries(
  CATEGORIES.filter(([key]) => key !== 'all' && key !== 'unread' && key !== 'important')
);

const CATEGORY_ICON = {
  course: BookOpen,
  assessment: ClipboardCheck,
  forum: MessageSquare,
  system: Settings,
  announcement: Megaphone
};

const FIELD_CLASS =
  'mt-1.5 h-10 w-full min-w-0 rounded-md border border-outline bg-surface-lowest px-3 text-sm font-normal text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

function parseNotificationMessage(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let currentParagraph = [];
  let currentBullets = [];

  const flushParagraph = () => {
    if (currentParagraph.length) {
      blocks.push({ type: 'text', value: currentParagraph.join('\n').trim() });
      currentParagraph = [];
    }
  };
  const flushBullets = () => {
    if (currentBullets.length) {
      blocks.push({ type: 'bullets', items: currentBullets });
      currentBullets = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushBullets();
      continue;
    }
    if (/^[•\-\*]\s+/.test(line)) {
      flushParagraph();
      currentBullets.push(line.replace(/^[•\-\*]\s+/, '').trim());
    } else {
      flushBullets();
      currentParagraph.push(line);
    }
  }
  flushParagraph();
  flushBullets();

  const firstText = blocks.find((b) => b.type === 'text')?.value || '';
  const snippetSource = firstText || blocks[0]?.items?.[0] || '';
  return { blocks, snippet: snippetSource.replace(/\s+/g, ' ').trim() };
}

/**
 * Halaman Pusat Notifikasi untuk mengirim pengumuman dan membaca pemberitahuan portal.
 */
export default function NotificationsPage() {
  const user = useOutletContext();
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';
  const canSendNotifications = hasPermission(user, 'notifications.send');
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useQueryParamState('filter', 'all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [composeDraft, setComposeDraft, clearComposeDraft] = usePersistentDraft(
    'dls_draft_admin_notif_compose_v1',
    () => ({
      sendModalOpen: false,
      targetMode: 'role',
      targetRoles: ['student'],
      selectedMembers: [],
      sendEmail: false,
      showPopup: false
    })
  );
  const sendModalOpen = Boolean(composeDraft.sendModalOpen);
  const setSendModalOpen = (val) =>
    setComposeDraft((prev) => ({ ...prev, sendModalOpen: typeof val === 'function' ? val(prev.sendModalOpen) : val }));
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Target modes: 'role' atau 'members' (pilihan anggota checklist)
  const targetMode = composeDraft.targetMode || 'role';
  const setTargetMode = (val) =>
    setComposeDraft((prev) => ({ ...prev, targetMode: typeof val === 'function' ? val(prev.targetMode) : val }));
  const targetRoles = Array.isArray(composeDraft.targetRoles) ? composeDraft.targetRoles : ['student'];
  const setTargetRoles = (val) =>
    setComposeDraft((prev) => ({ ...prev, targetRoles: typeof val === 'function' ? val(prev.targetRoles || ['student']) : val }));
  const [membersList, setMembersList] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const selectedMembers = Array.isArray(composeDraft.selectedMembers) ? composeDraft.selectedMembers : [];
  const setSelectedMembers = (val) =>
    setComposeDraft((prev) => ({ ...prev, selectedMembers: typeof val === 'function' ? val(prev.selectedMembers || []) : val }));
  const [memberSearch, setMemberSearch] = useState('');
  const [viewingMemberDetail, setViewingMemberDetail] = useState(null);

  // Image attachment state
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [imageCompressing, setImageCompressing] = useState(false);

  // Popup & Email
  const sendEmail = Boolean(composeDraft.sendEmail);
  const setSendEmail = (val) =>
    setComposeDraft((prev) => ({ ...prev, sendEmail: typeof val === 'function' ? val(prev.sendEmail) : val }));
  const showPopup = Boolean(composeDraft.showPopup);
  const setShowPopup = (val) =>
    setComposeDraft((prev) => ({ ...prev, showPopup: typeof val === 'function' ? val(prev.showPopup) : val }));

  // Modal detail preview
  const [selectedDetail, setSelectedDetail] = useState(null);

  async function loadNotifications() {
    try {
      const result = await api('/notifications?limit=50');
      setItems(result.notifications || []);
      setUnreadCount(result.unreadCount || 0);
      setError('');
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Memuat Notifikasi', e.message);
    } finally {
      setLoading(false);
    }
  }

  async function fetchMembers() {
    if (membersList.length > 0 || membersLoading) return;
    setMembersLoading(true);
    try {
      const res = await api('/notifications/members');
      setMembersList(res.members || []);
    } catch (err) {
      showAlert.error('Gagal Memuat Daftar Anggota', err.message);
    } finally {
      setMembersLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, []);

  useEffect(() => {
    window.addEventListener('dls_notifications_changed', loadNotifications);
    return () => window.removeEventListener('dls_notifications_changed', loadNotifications);
  }, []);

  useEffect(() => {
    if (canSendNotifications && location.hash === '#send-notification') {
      setSendModalOpen(true);
      navigate(`${location.pathname}${location.search}`, { replace: true });
    }
  }, [canSendNotifications, location.hash, location.pathname, location.search, navigate]);

  useEffect(() => {
    if (sendModalOpen && targetMode === 'members') {
      fetchMembers();
    }
  }, [sendModalOpen, targetMode]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return membersList;
    return membersList.filter(
      (m) =>
        (m.name && m.name.toLowerCase().includes(q)) ||
        (m.npk && String(m.npk).toLowerCase().includes(q)) ||
        (m.department && m.department.toLowerCase().includes(q)) ||
        (m.role && m.role.toLowerCase().includes(q))
    );
  }, [membersList, memberSearch]);

  function selectAllFilteredMembers() {
    setSelectedMembers((prev) => {
      const currentNpks = new Set(prev.map((m) => m.npk));
      const newlyAdded = filteredMembers.filter((m) => !currentNpks.has(m.npk));
      return [...prev, ...newlyAdded];
    });
  }

  function deselectAllMembers() {
    setSelectedMembers([]);
  }

  function toggleMember(member) {
    setSelectedMembers((prev) => {
      const exists = prev.some((m) => m.npk === member.npk);
      if (exists) {
        return prev.filter((m) => m.npk !== member.npk);
      }
      return [...prev, member];
    });
  }

  async function handleImageSelect(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showAlert.warning('Format Tidak Didukung', 'Hanya menerima file gambar (JPG, PNG, GIF, WebP).');
      return;
    }
    setImageCompressing(true);
    try {
      const webpFile = await compressImageToWebP(file, { forceWebp: true });
      setImageFile(webpFile);
      if (imagePreview) URL.revokeObjectURL(imagePreview);
      setImagePreview(URL.createObjectURL(webpFile));
    } catch (err) {
      showAlert.error('Gagal Mengonversi Gambar', err.message);
    } finally {
      setImageCompressing(false);
    }
  }

  function removeImage() {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(null);
    setImagePreview(null);
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('id');
    return items.filter((item) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'unread'
          ? !item.is_read
          : filter === 'important'
            ? item.priority === 'important'
            : item.category === filter);
      const matchesSearch =
        !query ||
        `${item.title} ${item.message} ${item.sender_name} ${item.category}`
          .toLocaleLowerCase('id')
          .includes(query);
      return matchesFilter && matchesSearch;
    });
  }, [items, filter, search]);

  const page = usePagination(filtered, 10);

  const pagedKeys = useMemo(
    () => page.pagedItems.map((item) => String(item.notification_id)),
    [page.pagedItems]
  );
  const allPagedExpanded = pagedKeys.length > 0 && pagedKeys.every((k) => expandedIds.has(k));

  function toggleNotificationExpand(id) {
    const key = String(id);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAllNotifications() {
    if (!pagedKeys.length) return;
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (allPagedExpanded) pagedKeys.forEach((k) => next.delete(k));
      else pagedKeys.forEach((k) => next.add(k));
      return next;
    });
  }

  function toggleAudience(role) {
    setTargetRoles((current) =>
      current.includes(role) ? current.filter((value) => value !== role) : [...current, role]
    );
  }

  async function sendNotification(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (targetMode === 'role' && !targetRoles.length) {
      const msg = 'Pilih setidaknya satu role penerima.';
      setError(msg);
      showAlert.warning('Penerima Belum Dipilih', msg);
      return;
    }
    if (targetMode === 'members' && !selectedMembers.length) {
      const msg = 'Pilih setidaknya satu anggota penerima notifikasi.';
      setError(msg);
      showAlert.warning('Anggota Belum Dipilih', msg);
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      let uploadedImageUrl = null;
      if (imageFile) {
        const imgData = new FormData();
        imgData.append('image', imageFile);
        const uploadRes = await api('/notifications/upload-image', {
          method: 'POST',
          body: imgData
        });
        uploadedImageUrl = uploadRes.imageUrl;
      }

      const data = new FormData(form);
      const payload = {
        title: data.get('title'),
        message: data.get('message'),
        category: data.get('category'),
        priority: data.get('priority'),
        targetMode,
        targetRoles: targetMode === 'role' ? targetRoles : undefined,
        targetMembers:
          targetMode === 'members'
            ? selectedMembers.map((m) => ({
                npk: m.npk,
                name: m.name,
                role: m.role || 'student',
                email: m.email || undefined
              }))
            : undefined,
        sendEmail,
        showPopup,
        imageUrl: uploadedImageUrl
      };

      const result = await api('/notifications', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      window.DLS_REACT_PERSIST?.clearContainer(form);
      form.reset();
      clearComposeDraft();
      removeImage();
      const emailNote = sendEmail
        ? ` ${result.emailQueued || 0} email masuk antrean pengiriman.`
        : '';
      const recipientCount = targetMode === 'members' ? selectedMembers.length : result.recipients.length;
      const successMsg = `Notifikasi terkirim ke ${recipientCount} penerima.${emailNote}`;
      setNotice(successMsg);
      showAlert.success('Notifikasi Terkirim', successMsg);
      await loadNotifications();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Mengirim Notifikasi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function markRead(id) {
    try {
      await api(`/notifications/${id}/read`, { method: 'POST', body: '{}' });
      showAlert.toast('Notifikasi ditandai sudah dibaca', 'success');
      await loadNotifications();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Memperbarui Notifikasi', e.message);
    }
  }

  async function markAllRead() {
    setBusy(true);
    try {
      await api('/notifications/read-all', { method: 'POST', body: '{}' });
      showAlert.success('Semua Sudah Dibaca', 'Seluruh notifikasi Anda telah ditandai sebagai dibaca.');
      await loadNotifications();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menandai Semua Dibaca', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteNotification(id) {
    try {
      await api(`/notifications/${id}`, { method: 'DELETE' });
      showAlert.toast('Notifikasi dihapus dari riwayat Anda', 'success');
      window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { type: 'notification_deleted' } }));
      await loadNotifications();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menghapus Notifikasi', e.message);
    }
  }

  async function clearNotificationHistory() {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Semua Riwayat Notifikasi?',
      text: 'Seluruh notifikasi di halaman Anda akan dihapus dari riwayat akun Anda. Notifikasi milik pengguna lain tetap aman.',
      confirmText: 'Ya, Hapus Riwayat',
      cancelText: 'Batal',
      danger: true,
      icon: 'warning'
    });
    if (!confirmed) return;

    setBusy(true);
    try {
      await api('/notifications', { method: 'DELETE' });
      showAlert.success('Riwayat Dihapus', 'Seluruh riwayat notifikasi Anda telah dibersihkan.');
      window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { type: 'notification_cleared' } }));
      await loadNotifications();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menghapus Riwayat', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Pusat Informasi"
        title="Notifikasi"
        description="Kirim pengumuman dan pantau pemberitahuan."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-lg border border-outline/60 bg-surface-lowest px-3.5 py-2 text-xs font-semibold text-on-surface-variant dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Bell className="size-3.5 text-primary" />
              {unreadCount} pesan belum dibaca
            </span>
            {canSendNotifications && (
              <Button
                type="button"
                variant="primary"
                icon={<Plus className="size-4" />}
                onClick={() => setSendModalOpen(true)}
              >
                Kirim Notifikasi
              </Button>
            )}
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {notice}
        </div>
      )}

      {/* Modal Kirim Notifikasi */}
      {canSendNotifications && (
        <Modal
          isOpen={sendModalOpen}
          onClose={() => !busy && setSendModalOpen(false)}
          title="Kirim Notifikasi Baru"
          subtitle="Penerima akan langsung melihat pesan di pusat notifikasi portal mereka."
          maxWidth="3xl"
        >
          <form onSubmit={sendNotification} className="space-y-4">
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <label className="min-w-0 text-xs font-semibold text-on-surface-variant sm:col-span-2">
                Judul *
                <input
                  name="title"
                  required
                  minLength="3"
                  maxLength="180"
                  className={FIELD_CLASS}
                  placeholder="Contoh: Pengingat penyelesaian materi sesi 2"
                />
              </label>

              <label className="min-w-0 text-xs font-semibold text-on-surface-variant sm:col-span-2">
                Isi Pesan *
                <textarea
                  name="message"
                  required
                  maxLength="2000"
                  rows="4"
                  className="mt-1.5 w-full min-w-0 resize-y rounded-md border border-outline bg-surface-lowest p-3 text-sm font-normal leading-6 text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  placeholder="Tulis informasi yang perlu diketahui penerima..."
                />
              </label>

              <label className="text-xs font-semibold text-on-surface-variant">
                Kategori
                <select name="category" className={FIELD_CLASS}>
                  <option value="announcement">Pengumuman</option>
                  <option value="course">Course</option>
                  <option value="assessment">Assessment</option>
                  <option value="forum">Forum</option>
                  <option value="system">System</option>
                </select>
              </label>

              <label className="text-xs font-semibold text-on-surface-variant">
                Prioritas
                <select name="priority" className={FIELD_CLASS}>
                  <option value="normal">Normal</option>
                  <option value="important">Penting</option>
                </select>
              </label>
            </div>

            {/* Mode Pemilihan Penerima: Role vs Checklist Anggota */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-on-surface-variant">
                Penerima Notifikasi *
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTargetMode('role')}
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                    targetMode === 'role'
                      ? 'border-primary bg-primary/10 text-primary dark:bg-red-950/40 dark:text-red-300'
                      : 'border-outline/60 bg-surface-lowest text-muted hover:bg-surface-low'
                  }`}
                >
                  Kirim Berdasarkan Role
                </button>
                <button
                  type="button"
                  onClick={() => setTargetMode('members')}
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                    targetMode === 'members'
                      ? 'border-primary bg-primary/10 text-primary dark:bg-red-950/40 dark:text-red-300'
                      : 'border-outline/60 bg-surface-lowest text-muted hover:bg-surface-low'
                  }`}
                >
                  Pilih Anggota Spesifik ({selectedMembers.length} dipilih)
                </button>
              </div>

              {targetMode === 'role' ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {AUDIENCES.filter(([role]) => isAdmin || role === 'student').map(([role, label]) => (
                    <label
                      key={role}
                      className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition ${
                        targetRoles.includes(role)
                          ? 'border-primary/40 bg-primary/10 text-primary dark:bg-red-950/40 dark:text-red-300'
                          : 'border-outline/60 bg-surface-lowest text-on-surface-variant hover:bg-surface-low dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={targetRoles.includes(role)}
                        onChange={() => toggleAudience(role)}
                        className="size-4 accent-primary"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              ) : (
                <div className="space-y-2 rounded-lg border border-outline/60 bg-surface-lowest p-3 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
                      <input
                        type="text"
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder="Cari nama, NPK, atau divisi..."
                        className="h-8 w-full rounded-md border border-outline bg-white pl-8 pr-2.5 text-xs text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={selectAllFilteredMembers}
                        className="rounded px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/10 transition cursor-pointer"
                      >
                        Pilih Semua
                      </button>
                      <span className="text-muted">·</span>
                      <button
                        type="button"
                        onClick={deselectAllMembers}
                        className="rounded px-2 py-1 text-xs font-semibold text-muted hover:text-on-surface transition cursor-pointer"
                      >
                        Kosongkan
                      </button>
                    </div>
                  </div>

                  <div className="text-[11px] text-muted">
                    {selectedMembers.length} anggota terpilih dari {membersList.length} total anggota
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-1 rounded border border-outline/40 bg-surface-low/30 p-1.5 dark:border-slate-800">
                    {membersLoading ? (
                      <p className="p-4 text-center text-xs text-muted">Memuat daftar anggota...</p>
                    ) : filteredMembers.length ? (
                      filteredMembers.map((member) => {
                        const isChecked = selectedMembers.some((m) => m.npk === member.npk);
                        return (
                          <label
                            key={member.npk}
                            className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition ${
                              isChecked
                                ? 'bg-primary/10 text-primary dark:bg-red-950/30 dark:text-red-300'
                                : 'hover:bg-surface-low text-on-surface'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleMember(member)}
                                className="size-3.5 accent-primary"
                              />
                              <div className="min-w-0">
                                <span className="font-semibold truncate block">{member.name}</span>
                                <span className="text-[11px] text-muted truncate block">NPK: {member.npk}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="rounded bg-surface-low px-1.5 py-0.5 text-[10px] font-medium text-muted dark:bg-slate-800">
                                {member.department || member.role}
                              </span>
                              <button
                                type="button"
                                title="Lihat detail anggota"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setViewingMemberDetail(member);
                                }}
                                className="rounded p-1 text-muted hover:bg-surface-lowest hover:text-primary transition cursor-pointer"
                              >
                                <Eye className="size-3.5" />
                              </button>
                            </div>
                          </label>
                        );
                      })
                    ) : (
                      <p className="p-4 text-center text-xs text-muted">Tidak ada anggota yang cocok dengan pencarian.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Lampiran Gambar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-on-surface-variant">Lampiran Gambar</span>
              </div>

              {imagePreview ? (
                <div className="relative overflow-hidden rounded-lg border border-outline bg-surface-low/40 p-3">
                  <div className="flex items-start gap-3">
                    <img
                      src={imagePreview}
                      alt="Preview lampiran"
                      className="h-20 w-28 rounded-md object-cover border border-outline/50 bg-white"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-on-surface truncate">
                        {imageFile?.name || 'lampiran.webp'}
                      </p>
                      <p className="text-[11px] text-muted mt-0.5">
                        Ukuran: {imageFile ? `${(imageFile.size / 1024).toFixed(1)} KB` : '-'} · Format WebP
                      </p>
                      <button
                        type="button"
                        onClick={removeImage}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 transition cursor-pointer"
                      >
                        <Trash2 className="size-3" />
                        Hapus Gambar
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-outline/70 p-4 text-center hover:border-primary/50 hover:bg-surface-low/40 transition">
                  <ImageIcon className="size-6 text-muted mb-1" />
                  <span className="text-xs font-medium text-on-surface">
                    {imageCompressing ? 'Mengonversi gambar ke WebP...' : 'Klik untuk unggah gambar lampiran'}
                  </span>
                  <span className="text-[11px] text-muted mt-0.5">JPG, PNG, GIF, atau WebP</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    onChange={handleImageSelect}
                    disabled={imageCompressing}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-outline/50 bg-surface-low/50 p-3 text-xs text-on-surface-variant dark:border-slate-800 dark:bg-slate-800/40">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(event) => setSendEmail(event.target.checked)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <strong className="font-semibold text-on-surface">Kirim juga melalui email</strong>
                  <span className="mt-0.5 block text-muted">
                    Email masuk antrean untuk akun yang memiliki alamat email valid.
                  </span>
                </span>
              </label>

              {isAdmin && (
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-outline/50 bg-surface-low/50 p-3 text-xs text-on-surface-variant dark:border-slate-800 dark:bg-slate-800/40">
                  <input
                    type="checkbox"
                    checked={showPopup}
                    onChange={(event) => setShowPopup(event.target.checked)}
                    className="mt-0.5 size-4 accent-primary"
                  />
                  <span>
                    <strong className="font-semibold text-on-surface">Munculkan Popup Modal</strong>
                    <span className="mt-0.5 block text-muted">
                      Tampil langsung sebagai modal pengumuman realtime di layar penerima.
                    </span>
                  </span>
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-slate-800">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => setSendModalOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={busy || imageCompressing}
                loading={busy}
                icon={<Send className="size-4" />}
              >
                {busy ? 'Mengirim...' : 'Kirim Notifikasi'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Daftar Notifikasi */}
      <section id="notifications-list" className="scroll-mt-20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-on-surface">Notifikasi Terbaru</h2>
            <p className="text-xs text-muted">Menampilkan sampai 100 notifikasi terakhir.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!pagedKeys.length}
              icon={<ChevronsUpDown className="size-4" />}
              onClick={toggleAllNotifications}
            >
              {allPagedExpanded ? 'Tutup Semua' : 'Buka Semua'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || unreadCount === 0}
              icon={<CheckCheck className="size-4" />}
              onClick={markAllRead}
            >
              Tandai Semua Dibaca
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={busy || items.length === 0}
              icon={<Trash2 className="size-4" />}
              onClick={clearNotificationHistory}
            >
              Hapus Riwayat
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <SearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onClear={() => setSearch('')}
            placeholder="Cari judul, isi pesan, atau pengirim notifikasi..."
            className="h-10 w-full min-w-0 rounded-md border border-outline bg-surface-lowest pl-9 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />

          <div className="max-w-full overflow-x-auto overscroll-x-contain pb-1">
            <div
              className="flex w-max min-w-full gap-1 rounded-lg border border-outline/50 bg-surface-lowest p-1 dark:border-slate-800 dark:bg-slate-900"
              role="tablist"
              aria-label="Filter kategori notifikasi"
            >
              {CATEGORIES.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  data-dls-action-ignore="true"
                  aria-selected={filter === key}
                  onClick={() => setFilter(key)}
                  className={`min-h-10 sm:min-h-8 shrink-0 whitespace-nowrap rounded-md px-3 text-xs font-semibold transition ${
                    filter === key
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-muted hover:bg-surface-low hover:text-on-surface dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2.5" aria-live="polite">
          {loading || page.listLoading ? (
            <ListSkeleton variant="rows" count={4} />
          ) : filtered.length ? (
            page.pagedItems.map((item) => {
              const IconComp = CATEGORY_ICON[item.category] || Megaphone;
              const idKey = String(item.notification_id);
              const isExpanded = expandedIds.has(idKey);
              const { blocks, snippet } = parseNotificationMessage(item.message);
              return (
                <article
                  key={item.notification_id}
                  className={`dls-card-surface overflow-hidden rounded-xl border transition-colors ${
                    !item.is_read
                      ? 'border-red-200/90 border-l-4 border-l-primary bg-red-50/20 dark:border-red-900/60 dark:border-l-primary dark:bg-red-950/15'
                      : 'border-outline/60 dark:border-slate-800'
                  }`}
                >
                  {/* Compact Summary Header Row */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-expanded={isExpanded}
                    onClick={(e) => {
                      if (e.target.closest('button, a, input, select')) return;
                      toggleNotificationExpand(item.notification_id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleNotificationExpand(item.notification_id);
                      }
                    }}
                    className="flex cursor-pointer items-start gap-3 px-4 py-3.5 transition-colors hover:bg-surface-low/70 dark:hover:bg-slate-800/40"
                  >
                    <span
                      className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg ${
                        item.is_read
                          ? 'bg-surface-low text-muted dark:bg-slate-800 dark:text-slate-300'
                          : 'bg-red-50 text-primary dark:bg-red-950/50 dark:text-red-300'
                      }`}
                    >
                      <IconComp className="size-[18px]" aria-hidden="true" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!item.is_read && (
                          <span
                            className="size-2 shrink-0 rounded-full bg-primary"
                            aria-label="Belum dibaca"
                          />
                        )}
                        <h3 className="min-w-0 break-words text-sm font-bold text-on-surface">
                          {item.title}
                        </h3>
                        {item.priority === 'important' && (
                          <StatusBadge status="important" label="Penting" dot />
                        )}
                        <span className="rounded-md bg-surface-low px-2 py-0.5 text-[10.5px] font-semibold text-muted dark:bg-slate-800 dark:text-slate-300">
                          {CATEGORY_NAME[item.category] || item.category}
                        </span>
                      </div>

                      <p className="mt-0.5 font-mono text-[11.5px] text-muted">
                        Dari {item.sender_name || 'Sistem'} ·{' '}
                        {new Date(item.created_at).toLocaleString('id-ID', {
                          dateStyle: 'medium',
                          timeStyle: 'short'
                        })}
                      </p>

                      {!isExpanded && snippet && (
                        <p className="mt-1 line-clamp-1 text-xs text-on-surface-variant/85">
                          {snippet}
                        </p>
                      )}
                    </div>

                    <div
                      className="flex shrink-0 items-center gap-1.5 self-center"
                      data-dls-action-ignore="true"
                    >
                      {!item.is_read && (
                        <button
                          type="button"
                          data-dls-action-ignore="true"
                          title="Tandai sudah dibaca"
                          aria-label={`Tandai dibaca ${item.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            markRead(item.notification_id);
                          }}
                          className="hidden size-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-surface-lowest text-primary transition hover:bg-red-50 sm:inline-flex dark:border-red-900/60 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/50"
                        >
                          <Check className="size-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        data-dls-action-ignore="true"
                        aria-expanded={isExpanded}
                        title={isExpanded ? 'Sembunyikan isi notifikasi' : 'Lihat isi notifikasi'}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleNotificationExpand(item.notification_id);
                        }}
                        className={`inline-flex min-h-10 min-w-10 sm:min-h-0 sm:min-w-0 sm:h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                          isExpanded
                            ? 'border-red-200 bg-red-50 text-primary dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
                            : 'border-outline/70 bg-surface-lowest text-on-surface-variant hover:border-outline hover:text-on-surface dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <span className="hidden sm:inline">{isExpanded ? 'Tutup' : 'Detail'}</span>
                        {isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Collapsible Content Panel */}
                  {isExpanded && (
                    <div className="space-y-3 border-t border-outline/40 bg-surface-low/40 px-4 pb-4 pt-3.5 sm:pl-[64px] dark:border-slate-800 dark:bg-slate-900/40">
                      {blocks.map((block, bIdx) =>
                        block.type === 'text' ? (
                          <p
                            key={bIdx}
                            className="whitespace-pre-line break-words text-[13.5px] leading-relaxed text-on-surface-variant"
                          >
                            {block.value}
                          </p>
                        ) : (
                          <div key={bIdx} className="space-y-1.5">
                            {block.items.map((bText, itemIdx) => {
                              const passMatch = bText.match(/\((Lulus KKM)\)\s*$/i);
                              const failMatch = bText.match(/\((Belum Mencapai KKM)\)\s*$/i);
                              const badgeLabel = passMatch?.[1] || failMatch?.[1] || '';
                              const mainText = badgeLabel
                                ? bText.slice(0, bText.lastIndexOf(`(${badgeLabel})`)).trim()
                                : bText;
                              return (
                                <div
                                  key={itemIdx}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline/40 bg-surface-lowest px-3 py-2 text-xs dark:border-slate-700/70 dark:bg-slate-800/60"
                                >
                                  <span className="break-words font-medium text-on-surface">
                                    {mainText}
                                  </span>
                                  {badgeLabel && (
                                    <span
                                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                        passMatch
                                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                      }`}
                                    >
                                      {badgeLabel}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )
                      )}

                      {item.image_url && (
                        <div className="max-w-sm overflow-hidden rounded-lg border border-outline bg-surface-lowest dark:border-slate-700 dark:bg-slate-900">
                          <ProgressiveImage
                            src={resolveNotificationImageUrl(item.image_url)}
                            alt={item.title}
                            className="max-h-48 w-full bg-slate-50 object-contain transition hover:opacity-90 dark:bg-slate-900/50"
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline/30 pt-3 dark:border-slate-800">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            icon={<Eye className="size-3.5" />}
                            onClick={() => setSelectedDetail(item)}
                          >
                            Buka Popup
                          </Button>
                          {!item.is_read && (
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              icon={<Check className="size-3.5" />}
                              onClick={() => markRead(item.notification_id)}
                              className="text-primary hover:bg-primary/10"
                            >
                              Tandai Dibaca
                            </Button>
                          )}
                        </div>

                        <Button
                          type="button"
                          size="xs"
                          variant="danger"
                          icon={<Trash2 className="size-3.5" />}
                          onClick={() => deleteNotification(item.notification_id)}
                          aria-label={`Hapus notifikasi ${item.title}`}
                        >
                          Hapus
                        </Button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          ) : (
            <Card className="border-dashed py-10 text-center">
              <p className="font-bold text-on-surface">
                {items.length ? 'Tidak ada hasil' : 'Belum ada notifikasi'}
              </p>
              <p className="mt-1 text-xs text-muted">
                {items.length
                  ? 'Coba ubah kata kunci pencarian atau pilih kategori lain.'
                  : 'Notifikasi baru akan tampil di sini.'}
              </p>
            </Card>
          )}
        </div>

        {Boolean(filtered.length) && (
          <Card noPadding className="overflow-hidden">
            <Pagination
              {...page}
              onPageChange={page.setPage}
              onPageSizeChange={page.setPageSize}
              pageSizes={[10, 25, 50]}
            />
          </Card>
        )}
      </section>

      {/* Modal Popup Detail Notifikasi */}
      <ModalNotif
        isOpen={Boolean(selectedDetail)}
        notification={selectedDetail}
        onClose={() => setSelectedDetail(null)}
      />

      {/* Modal Detail Anggota (Penerima Notifikasi) */}
      {viewingMemberDetail && (
        <Modal
          isOpen={Boolean(viewingMemberDetail)}
          onClose={() => setViewingMemberDetail(null)}
          title="Detail Anggota"
          maxWidth="xl"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-outline/40 bg-surface-low p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary/10 font-mono text-base font-bold text-primary">
                {String(viewingMemberDetail.name || 'U').charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-on-surface">{viewingMemberDetail.name}</span>
                  <StatusBadge
                    status={viewingMemberDetail.role || 'student'}
                    label={viewingMemberDetail.role || 'Student'}
                  />
                </div>
                <p className="mt-0.5 font-mono text-xs text-muted">
                  NPK: {viewingMemberDetail.npk || '—'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-lg border border-outline/40 bg-surface-low p-3.5 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-800/40">
              <div>
                <span className="text-xs text-muted">Departemen / Divisi</span>
                <p className="mt-0.5 text-sm font-semibold text-on-surface">
                  {viewingMemberDetail.department || '—'}
                </p>
              </div>
              <div>
                <span className="text-xs text-muted">Email</span>
                <p className="mt-0.5 break-all text-xs font-semibold text-on-surface">
                  {viewingMemberDetail.email || '—'}
                </p>
              </div>
              <div>
                <span className="text-xs text-muted">Peran Sistem</span>
                <p className="mt-0.5 text-sm font-semibold capitalize text-on-surface">
                  {viewingMemberDetail.role || 'Student'}
                </p>
              </div>
              <div>
                <span className="text-xs text-muted">Status Akun</span>
                <p className="mt-0.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                  Aktif
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-outline/40 pt-3 dark:border-slate-800">
              <Button
                type="button"
                variant={
                  selectedMembers.some((m) => m.npk === viewingMemberDetail.npk)
                    ? 'outline'
                    : 'primary'
                }
                size="sm"
                onClick={() => {
                  toggleMember(viewingMemberDetail);
                }}
              >
                {selectedMembers.some((m) => m.npk === viewingMemberDetail.npk)
                  ? 'Batalkan Pilihan'
                  : 'Pilih Anggota Ini'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setViewingMemberDetail(null)}
              >
                Tutup
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
