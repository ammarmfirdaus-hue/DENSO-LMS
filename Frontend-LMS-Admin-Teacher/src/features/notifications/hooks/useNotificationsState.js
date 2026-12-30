import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../../../api/client';
import { usePagination } from '../../../components/Pagination';
import usePersistentDraft from '../../../hooks/usePersistentDraft';
import useAutoClear from '../../../hooks/useAutoClear';
import showAlert from '../../../utils/alert';
import { compressImageToWebP } from '../../../utils/compress-forum-image';
import { useQueryParamState } from '../../../hooks/useQueryParamState';

// Upper bound for notification attachment images before WebP compression.
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

function matchesNotificationFilter(item, filter) {
  if (filter === 'all') return true;
  if (filter === 'unread') return !item.is_read;
  if (filter === 'important') return item.priority === 'important';
  return item.category === filter;
}

// Encapsulates notification listing, filtering, compose draft persistence, image compression, and delivery/read actions.
export function useNotificationsState({ canSendNotifications }) {
  const location = useLocation();
  const navigate = useNavigate();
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
      sendEmail: false,
      showPopup: false,
    })
  );
  const sendModalOpen = Boolean(composeDraft.sendModalOpen);
  const setSendModalOpen = useCallback(
    (val) =>
      setComposeDraft((prev) => ({
        ...prev,
        sendModalOpen: typeof val === 'function' ? val(prev.sendModalOpen) : val,
      })),
    [setComposeDraft]
  );
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoClear(notice, setNotice);

  const targetMode = composeDraft.targetMode || 'role';
  const setTargetMode = (val) =>
    setComposeDraft((prev) => ({ ...prev, targetMode: typeof val === 'function' ? val(prev.targetMode) : val }));
  const targetRoles = Array.isArray(composeDraft.targetRoles) ? composeDraft.targetRoles : ['student'];
  const setTargetRoles = (val) =>
    setComposeDraft((prev) => ({
      ...prev,
      targetRoles: typeof val === 'function' ? val(prev.targetRoles || ['student']) : val,
    }));
  const [membersList, setMembersList] = useState([]);
  const [membersLoaded, setMembersLoaded] = useState(false);
  const [membersLoading, setMembersLoading] = useState(false);
  const membersFetchingRef = useRef(false);
  // Keep large recipient selections out of localStorage so selecting thousands of members never freezes JSON serialization.
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [memberSearch, setMemberSearch] = useState('');
  const deferredMemberSearch = useDeferredValue(memberSearch);
  const [viewingMemberDetail, setViewingMemberDetail] = useState(null);

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [imageCompressing, setImageCompressing] = useState(false);

  // Revoke the preview object URL on unmount so the blob does not leak memory.
  const imagePreviewRef = useRef(null);
  useEffect(() => {
    imagePreviewRef.current = imagePreview;
  }, [imagePreview]);
  useEffect(
    () => () => {
      if (imagePreviewRef.current) URL.revokeObjectURL(imagePreviewRef.current);
    },
    []
  );

  const sendEmail = Boolean(composeDraft.sendEmail);
  const setSendEmail = (val) =>
    setComposeDraft((prev) => ({ ...prev, sendEmail: typeof val === 'function' ? val(prev.sendEmail) : val }));
  const showPopup = Boolean(composeDraft.showPopup);
  const setShowPopup = (val) =>
    setComposeDraft((prev) => ({ ...prev, showPopup: typeof val === 'function' ? val(prev.showPopup) : val }));
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [serverPage, setServerPage] = useState(1);
  const [hasMoreServer, setHasMoreServer] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadNotifications = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const result = await api('/notifications?page=1&limit=25');
      setItems(result.notifications || []);
      setUnreadCount(result.unreadCount || 0);
      setServerPage(1);
      setHasMoreServer(
        Boolean(
          result.pagination?.hasMore || (result.pagination && result.pagination.page < result.pagination.totalPages)
        )
      );
      setError('');
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Memuat Notifikasi', e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMoreNotifications = useCallback(async () => {
    if (loadingMore || !hasMoreServer) return;
    setLoadingMore(true);
    try {
      const nextPage = serverPage + 1;
      const result = await api(`/notifications?page=${nextPage}&limit=25`);
      const incoming = result.notifications || [];
      setItems((prev) => {
        const seen = new Set(prev.map((n) => String(n.notification_id)));
        const appended = incoming.filter((n) => !seen.has(String(n.notification_id)));
        return [...prev, ...appended];
      });
      setUnreadCount(result.unreadCount ?? 0);
      setServerPage(nextPage);
      setHasMoreServer(
        Boolean(
          result.pagination?.hasMore || (result.pagination && result.pagination.page < result.pagination.totalPages)
        )
      );
    } catch (e) {
      void showAlert.error('Gagal Memuat Notifikasi Berikutnya', e.message);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMoreServer, serverPage]);

  useEffect(() => {
    let active = true;
    api('/notifications?page=1&limit=25')
      .then((result) => {
        if (!active) return;
        setItems(result.notifications || []);
        setUnreadCount(result.unreadCount || 0);
        setServerPage(1);
        setHasMoreServer(
          Boolean(
            result.pagination?.hasMore || (result.pagination && result.pagination.page < result.pagination.totalPages)
          )
        );
        setError('');
      })
      .catch((e) => {
        if (!active) return;
        setError(e.message);
        void showAlert.error('Gagal Memuat Notifikasi', e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onChanged = () => {
      void loadNotifications({ silent: true });
    };
    window.addEventListener('dls_notifications_changed', onChanged);
    return () => window.removeEventListener('dls_notifications_changed', onChanged);
  }, [loadNotifications]);

  useEffect(() => {
    if (canSendNotifications && location.hash === '#send-notification') {
      const timer = setTimeout(() => {
        setSendModalOpen(true);
        void navigate(`${location.pathname}${location.search}`, { replace: true });
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [canSendNotifications, location.hash, location.pathname, location.search, navigate, setSendModalOpen]);

  useEffect(() => {
    if (!sendModalOpen || targetMode !== 'members' || membersLoaded || membersFetchingRef.current) {
      return undefined;
    }
    let active = true;
    membersFetchingRef.current = true;
    const fetchMembers = async () => {
      setMembersLoading(true);
      try {
        const res = await api('/notifications/members');
        if (active) {
          setMembersList(res.members || []);
          setMembersLoaded(true);
        }
      } catch (err) {
        if (active) void showAlert.error('Gagal Memuat Daftar Anggota', err.message);
      } finally {
        membersFetchingRef.current = false;
        if (active) setMembersLoading(false);
      }
    };
    void fetchMembers();
    return () => {
      active = false;
    };
  }, [sendModalOpen, targetMode, membersLoaded]);

  const indexedMembers = useMemo(
    () =>
      membersList.map((m) => ({
        member: m,
        haystack: `${m.name || ''} ${m.npk || ''} ${m.department || ''} ${m.role || ''}`.toLowerCase(),
      })),
    [membersList]
  );

  const filteredMembers = useMemo(() => {
    const q = deferredMemberSearch.trim().toLowerCase();
    if (!q) return membersList;
    return indexedMembers.filter((entry) => entry.haystack.includes(q)).map((entry) => entry.member);
  }, [membersList, indexedMembers, deferredMemberSearch]);

  const selectAllFilteredMembers = useCallback(() => {
    setSelectedMembers((prev) => {
      const currentNpks = new Set(prev.map((m) => String(m.npk)));
      const additions = filteredMembers.filter((m) => !currentNpks.has(String(m.npk)));
      return additions.length ? [...prev, ...additions] : prev;
    });
  }, [filteredMembers]);

  const deselectAllMembers = useCallback(() => setSelectedMembers([]), []);

  const toggleMember = useCallback((member) => {
    const targetNpk = String(member.npk);
    setSelectedMembers((prev) =>
      prev.some((m) => String(m.npk) === targetNpk)
        ? prev.filter((m) => String(m.npk) !== targetNpk)
        : [...prev, member]
    );
  }, []);

  async function handleImageSelect(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      void showAlert.warning('Format Tidak Didukung', 'Hanya menerima file gambar (JPG, PNG, GIF, WebP).');
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      void showAlert.warning('Gambar Terlalu Besar', 'Ukuran maksimal gambar lampiran adalah 5 MB.');
      return;
    }
    setImageCompressing(true);
    try {
      const webpFile = await compressImageToWebP(file, { forceWebp: true });
      setImageFile(webpFile);
      if (imagePreview) URL.revokeObjectURL(imagePreview);
      setImagePreview(URL.createObjectURL(webpFile));
    } catch (err) {
      void showAlert.error('Gagal Mengonversi Gambar', err.message);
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
        (filter === 'unread' && expandedIds.has(String(item.notification_id))) ||
        matchesNotificationFilter(item, filter);
      const matchesSearch =
        !query ||
        `${item.title} ${item.message} ${item.sender_name} ${item.category}`.toLocaleLowerCase('id').includes(query);
      return matchesFilter && matchesSearch;
    });
  }, [items, filter, search, expandedIds]);

  const page = usePagination(filtered, 25);
  const pagedKeys = useMemo(() => page.pagedItems.map((item) => String(item.notification_id)), [page.pagedItems]);
  const allPagedExpanded = pagedKeys.length > 0 && pagedKeys.every((k) => expandedIds.has(k));

  const toggleNotificationExpand = (id) => {
    const key = String(id);
    const willExpand = !expandedIds.has(key);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    if (willExpand) {
      const target = items.find((item) => String(item.notification_id) === key);
      if (target && !target.is_read) {
        setItems((prev) =>
          prev.map((item) =>
            String(item.notification_id) === key
              ? { ...item, is_read: true, read_at: item.read_at || new Date().toISOString() }
              : item
          )
        );
        setUnreadCount((count) => Math.max(0, count - 1));
        void markRead(id, { silent: true });
      }
    }
  };

  const toggleAllNotifications = () => {
    if (!pagedKeys.length) return;
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (allPagedExpanded) pagedKeys.forEach((k) => next.delete(k));
      else pagedKeys.forEach((k) => next.add(k));
      return next;
    });
  };

  const toggleAudience = (role) =>
    setTargetRoles((current) =>
      current.includes(role) ? current.filter((value) => value !== role) : [...current, role]
    );

  async function sendNotification(event) {
    event.preventDefault();
    const form = event.currentTarget;
    // Client-side guard before any upload: title and message are required with sane bounds.
    const formData = new FormData(form);
    const rawTitle = formData.get('title');
    const rawMessage = formData.get('message');
    const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
    const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
    if (!title || title.length < 3) {
      const msg = 'Judul notifikasi wajib diisi minimal 3 karakter.';
      setError(msg);
      void showAlert.warning('Judul Belum Valid', msg);
      return;
    }
    if (!message) {
      const msg = 'Isi pesan notifikasi wajib diisi.';
      setError(msg);
      void showAlert.warning('Pesan Belum Diisi', msg);
      return;
    }
    if (targetMode === 'role' && !targetRoles.length) {
      const msg = 'Pilih setidaknya satu role penerima.';
      setError(msg);
      void showAlert.warning('Penerima Belum Dipilih', msg);
      return;
    }
    if (targetMode === 'members' && !selectedMembers.length) {
      const msg = 'Pilih setidaknya satu anggota penerima notifikasi.';
      setError(msg);
      void showAlert.warning('Anggota Belum Dipilih', msg);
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
        const uploadRes = await api('/notifications/upload-image', { method: 'POST', body: imgData });
        uploadedImageUrl = uploadRes.imageUrl;
      }
      const payload = {
        title,
        message,
        category: formData.get('category'),
        priority: formData.get('priority'),
        targetMode,
        targetRoles: targetMode === 'role' ? targetRoles : undefined,
        targetMembers:
          targetMode === 'members'
            ? selectedMembers.map((m) => ({
                npk: m.npk,
                name: m.name,
                role: m.role || 'student',
                email: m.email || undefined,
              }))
            : undefined,
        sendEmail,
        showPopup,
        imageUrl: uploadedImageUrl,
      };
      const result = await api('/notifications', { method: 'POST', body: JSON.stringify(payload) });
      window.DLS_REACT_PERSIST?.clearContainer(form);
      form.reset();
      clearComposeDraft();
      setSelectedMembers([]);
      removeImage();
      const emailNote = sendEmail ? ` ${result.emailQueued || 0} email masuk antrean pengiriman.` : '';
      const recipientCount = targetMode === 'members' ? selectedMembers.length : (result.recipients || []).length;
      const successMsg = `Notifikasi terkirim ke ${recipientCount} penerima.${emailNote}`;
      setNotice(successMsg);
      void showAlert.success('Notifikasi Terkirim', successMsg);
      await loadNotifications();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Mengirim Notifikasi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function markRead(id, { silent = false } = {}) {
    try {
      await api(`/notifications/${id}/read`, { method: 'POST', body: '{}' });
      window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { type: 'notification_read' } }));
      if (!silent) {
        void showAlert.success('Sudah Dibaca', 'Notifikasi ditandai sudah dibaca.');
        await loadNotifications();
      }
    } catch (e) {
      if (!silent) {
        setError(e.message);
        void showAlert.error('Gagal Memperbarui Notifikasi', e.message);
      }
    }
  }

  async function markAllRead() {
    setBusy(true);
    try {
      await api('/notifications/read-all', { method: 'POST', body: '{}' });
      void showAlert.success('Semua Sudah Dibaca', 'Seluruh notifikasi Anda telah ditandai sebagai dibaca.');
      await loadNotifications();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menandai Semua Dibaca', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteNotification(id) {
    try {
      await api(`/notifications/${id}`, { method: 'DELETE' });
      void showAlert.success('Notifikasi Dihapus', 'Notifikasi dihapus dari riwayat Anda.');
      window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { type: 'notification_deleted' } }));
      await loadNotifications();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menghapus Notifikasi', e.message);
    }
  }

  async function clearNotificationHistory() {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Semua Riwayat Notifikasi?',
      text: 'Seluruh notifikasi di halaman Anda akan dihapus dari riwayat akun Anda. Notifikasi milik pengguna lain tetap aman.',
      confirmText: 'Ya, Hapus Riwayat',
      cancelText: 'Batal',
      danger: true,
      icon: 'warning',
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await api('/notifications', { method: 'DELETE' });
      void showAlert.success('Riwayat Dihapus', 'Seluruh riwayat notifikasi Anda telah dibersihkan.');
      window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { type: 'notification_cleared' } }));
      await loadNotifications();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menghapus Riwayat', e.message);
    } finally {
      setBusy(false);
    }
  }

  return {
    items,
    unreadCount,
    filter,
    setFilter,
    search,
    setSearch,
    loading,
    busy,
    sendModalOpen,
    setSendModalOpen,
    expandedIds,
    error,
    notice,
    targetMode,
    setTargetMode,
    targetRoles,
    toggleAudience,
    membersList,
    membersLoading,
    filteredMembers,
    selectedMembers,
    memberSearch,
    setMemberSearch,
    viewingMemberDetail,
    setViewingMemberDetail,
    selectAllFilteredMembers,
    deselectAllMembers,
    toggleMember,
    imageFile,
    imagePreview,
    imageCompressing,
    handleImageSelect,
    removeImage,
    sendEmail,
    setSendEmail,
    showPopup,
    setShowPopup,
    selectedDetail,
    setSelectedDetail,
    filtered,
    page,
    pagedKeys,
    allPagedExpanded,
    hasMoreServer,
    loadingMore,
    loadMoreNotifications,
    loadNotifications,
    toggleNotificationExpand,
    toggleAllNotifications,
    sendNotification,
    markRead,
    markAllRead,
    deleteNotification,
    clearNotificationHistory,
  };
}
