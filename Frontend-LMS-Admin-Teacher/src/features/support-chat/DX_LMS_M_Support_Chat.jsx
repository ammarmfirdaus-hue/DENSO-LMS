import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, MessageCircle, Send, Trash2, UserCheck, X } from 'lucide-react';
import { API_BASE, api } from '../../api/client';
import Button from '../../components/Button';
import RefreshButton from '../../components/RefreshButton';
import showAlert from '../../utils/alert';
import { compressImageToWebP } from '../../utils/compress-forum-image';
import {
  clearStudentCacheEntry,
  filterMessagesAfterCutoff,
  formatClock,
  getStudentCacheEntry,
  readChatDrafts,
  saveStudentCacheEntry,
  writeChatDrafts,
} from './utils/supportChatCache';

const MAX_CHAT_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_CHAT_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

// Admin live support chat workspace with SSE streaming, 8s background polling, draft persistence, and a 6-hour message cache TTL.
export default function DX_LMS_M_Support_Chat() {
  const [conversations, setConversations] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState(() => readChatDrafts().selectedStudentId || null);
  const [messages, setMessages] = useState([]);
  const [draftsByStudent, setDraftsByStudent] = useState(() => readChatDrafts().byStudent || {});
  const draft = selectedStudentId ? String(draftsByStudent[String(selectedStudentId)] || '') : '';
  const setDraft = useCallback(
    (val) => {
      if (!selectedStudentId) return;
      const key = String(selectedStudentId);
      setDraftsByStudent((prev) => {
        const nextVal = typeof val === 'function' ? val(prev[key] || '') : val;
        const next = { ...prev };
        if (nextVal) next[key] = nextVal;
        else delete next[key];
        return next;
      });
    },
    [selectedStudentId]
  );

  useEffect(() => {
    writeChatDrafts({ selectedStudentId, byStudent: draftsByStudent });
  }, [selectedStudentId, draftsByStudent]);
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const imageInputRef = useRef(null);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const messagesContainerRef = useRef(null);
  const lastScrolledKeyRef = useRef('');
  const selectedRef = useRef(null);

  useEffect(() => {
    selectedRef.current = selectedStudentId;
  }, [selectedStudentId]);

  const loadConversations = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingConvos(true);
    try {
      const res = await api('/support-chat/conversations');
      const rows = Array.isArray(res?.data) ? res.data : [];
      setConversations(rows);
      if (!selectedRef.current && rows.length > 0) {
        setSelectedStudentId(rows[0].student_id);
      }
    } catch {
      /* Ignore transient conversation polling errors */
    } finally {
      setLoadingConvos(false);
    }
  }, []);

  const loadMessages = useCallback(async (studentId, { touchActivity = false } = {}) => {
    if (!studentId) return;
    const cached = getStudentCacheEntry(studentId);
    if (cached.messages.length > 0) {
      setMessages(cached.messages);
    } else if (cached.cutoffAt > 0) {
      setMessages([]);
    }

    try {
      const res = await api(`/support-chat/messages?student_id=${encodeURIComponent(studentId)}&limit=40&mark_read=1`);
      const fresh = filterMessagesAfterCutoff(Array.isArray(res?.data) ? res.data : [], cached.cutoffAt);
      setMessages(fresh);
      setHasMoreOlder(Boolean(res?.hasMore));
      if (fresh.length > 0 || touchActivity) {
        saveStudentCacheEntry(studentId, fresh, { touchActivity: touchActivity || fresh.length > 0 });
      }
      setConversations((prev) =>
        prev.map((c) => (Number(c.student_id) === Number(studentId) ? { ...c, unread_count: 0 } : c))
      );
    } catch {
      /* Keep cached view if message fetch fails transiently */
    }
  }, []);

  const loadOlderMessages = useCallback(async () => {
    if (!selectedStudentId || loadingOlder || !hasMoreOlder || messages.length === 0) return;
    const oldestId = Number(messages[0]?.message_id || 0);
    if (!oldestId) return;
    setLoadingOlder(true);
    const container = messagesContainerRef.current;
    const prevScrollHeight = container?.scrollHeight || 0;
    try {
      const res = await api(
        `/support-chat/messages?student_id=${encodeURIComponent(selectedStudentId)}&before_id=${oldestId}&limit=40`
      );
      const older = Array.isArray(res?.data) ? res.data : [];
      setHasMoreOlder(Boolean(res?.hasMore));
      if (older.length > 0) {
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.message_id));
          return [...older.filter((m) => !seen.has(m.message_id)), ...prev];
        });
        window.requestAnimationFrame(() => {
          if (container) container.scrollTop = container.scrollHeight - prevScrollHeight;
        });
      }
    } catch {
      /* Keep current messages on transient history fetch failure */
    } finally {
      setLoadingOlder(false);
    }
  }, [selectedStudentId, loadingOlder, hasMoreOlder, messages]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await api('/support-chat/conversations');
        if (!active) return;
        const rows = Array.isArray(res?.data) ? res.data : [];
        setConversations(rows);
        if (!selectedRef.current && rows.length > 0) {
          setSelectedStudentId(rows[0].student_id);
        }
      } catch {
        /* Ignore transient conversation polling errors */
      } finally {
        if (active) setLoadingConvos(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedStudentId) return undefined;
    let active = true;
    void (async () => {
      await Promise.resolve();
      if (!active) return;
      await loadMessages(selectedStudentId);
    })();
    return () => {
      active = false;
    };
  }, [selectedStudentId, loadMessages]);

  useEffect(() => {
    const poll = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      void loadConversations({ silent: true });
      if (selectedRef.current) {
        void loadMessages(selectedRef.current);
      }
    }, 8000);
    return () => clearInterval(poll);
  }, [loadConversations, loadMessages]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!selectedRef.current) return;
      const entry = getStudentCacheEntry(selectedRef.current);
      if (entry.lastActivityAt === 0 && entry.cutoffAt > 0) {
        setMessages([]);
      }
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  // Scrolls only the inner chat container when switching threads or receiving a new message (never scrolls the window).
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || !selectedStudentId) return;
    const lastMsg = messages[messages.length - 1];
    const scrollKey = `${selectedStudentId}:${lastMsg?.message_id ?? 'empty'}`;
    if (scrollKey === lastScrolledKeyRef.current) return;

    const prevStudent = lastScrolledKeyRef.current.split(':')[0];
    const isThreadSwitch = prevStudent !== String(selectedStudentId);
    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 120;
    lastScrolledKeyRef.current = scrollKey;

    if (isThreadSwitch || lastMsg?.sender_role === 'admin' || isNearBottom) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, selectedStudentId]);

  // Subscribes to /support-chat/stream SSE events for live messages and cleared histories.
  useEffect(() => {
    const sse = new EventSource(`${API_BASE}/support-chat/stream`, { withCredentials: true });
    sse.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data || '{}');
        if (!msg?.message_id) return;
        void loadConversations();
        if (Number(msg.student_id) === Number(selectedRef.current)) {
          setMessages((prev) => {
            const next = prev.some((m) => m.message_id === msg.message_id) ? prev : [...prev, msg];
            saveStudentCacheEntry(msg.student_id, next, { touchActivity: true, cutoffAt: 0 });
            return next;
          });
          if (msg.sender_role === 'student') {
            void loadMessages(msg.student_id, { touchActivity: true });
          }
        } else if (msg.sender_role === 'student') {
          saveStudentCacheEntry(msg.student_id, [], { touchActivity: true, cutoffAt: 0 });
        }
      } catch {}
    });
    sse.addEventListener('cleared', (event) => {
      try {
        const data = JSON.parse(event.data || '{}');
        if (!data?.student_id) return;
        clearStudentCacheEntry(data.student_id);
        setConversations((prev) => prev.filter((c) => Number(c.student_id) !== Number(data.student_id)));
        if (Number(data.student_id) === Number(selectedRef.current)) {
          setMessages([]);
          setSelectedStudentId(null);
        }
      } catch {}
    });
    return () => sse.close();
  }, [loadConversations, loadMessages]);

  useEffect(
    () => () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    },
    [imagePreview]
  );

  const clearSelectedImage = useCallback(() => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(null);
    setImagePreview('');
    if (imageInputRef.current) imageInputRef.current.value = '';
  }, [imagePreview]);

  const handleSelectImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_CHAT_IMAGE_TYPES.has(file.type)) {
      void showAlert.warning('Format Tidak Didukung', 'Pilih file gambar JPG, PNG, GIF, atau WebP.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_CHAT_IMAGE_BYTES) {
      void showAlert.warning('Ukuran Terlalu Besar', 'Ukuran lampiran gambar maksimal 5 MB.');
      event.target.value = '';
      return;
    }
    const optimized = await compressImageToWebP(file);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(optimized);
    setImagePreview(URL.createObjectURL(optimized));
  };

  const handleSend = async (event) => {
    event.preventDefault();
    const text = draft.trim();
    if ((!text && !imageFile) || !selectedStudentId || sending) return;
    setSending(true);
    try {
      let body;
      if (imageFile) {
        const fd = new FormData();
        fd.append('student_id', String(Number(selectedStudentId)));
        fd.append('message_text', text);
        fd.append('image', imageFile, imageFile.name || 'chat-image.webp');
        body = fd;
      } else {
        body = JSON.stringify({ student_id: Number(selectedStudentId), message_text: text });
      }
      const res = await api('/support-chat/messages', { method: 'POST', body });
      setDraft('');
      clearSelectedImage();
      if (res?.data) {
        setMessages((prev) => {
          const next = prev.some((m) => m.message_id === res.data.message_id) ? prev : [...prev, res.data];
          saveStudentCacheEntry(selectedStudentId, next, { touchActivity: true });
          return next;
        });
        void loadConversations();
      }
    } catch (error) {
      void showAlert.error('Gagal Mengirim Pesan', error.message || 'Pesan tidak dapat dikirim. Coba kembali.');
    } finally {
      setSending(false);
    }
  };

  const activeConversation = conversations.find((c) => Number(c.student_id) === Number(selectedStudentId)) || null;

  const handleDeleteHistory = async (conversation) => {
    if (!conversation?.student_id || deleting) return;
    const confirmed = await showAlert.confirm({
      title: 'Hapus Riwayat Percakapan?',
      text: `Seluruh riwayat chat dengan ${conversation.student_name} (NPK ${conversation.student_npk}) akan dihapus permanen.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      danger: true,
      icon: 'warning',
    });
    if (!confirmed) return;

    setDeleting(true);
    try {
      await api(`/support-chat/conversations/${encodeURIComponent(conversation.student_id)}`, {
        method: 'DELETE',
      });
      clearStudentCacheEntry(conversation.student_id);
      setConversations((prev) => {
        const next = prev.filter((c) => Number(c.student_id) !== Number(conversation.student_id));
        if (Number(selectedRef.current) === Number(conversation.student_id)) {
          setSelectedStudentId(next[0]?.student_id ?? null);
          setMessages([]);
        }
        return next;
      });
      void showAlert.success('Riwayat Dihapus', `Riwayat chat ${conversation.student_name} berhasil dihapus.`);
    } catch (err) {
      void showAlert.error('Gagal Menghapus', err.message || 'Tidak dapat menghapus riwayat percakapan.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="dls-card-surface grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-xl p-4 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        <div className="contents sm:flex sm:min-w-0 sm:flex-1 sm:items-center sm:gap-3">
          <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-2.5 sm:contents">
            <MessageCircle className="size-6 shrink-0 text-red-600 sm:size-7 dark:text-red-400" />
            <h1 className="text-lg font-bold text-slate-900 sm:hidden dark:text-white">Pusat Bantuan</h1>
          </div>
          <div className="col-span-2 row-start-2 min-w-0 sm:col-auto sm:row-auto">
            <h1 className="hidden text-lg font-bold text-slate-900 sm:block dark:text-white">Pusat Bantuan</h1>
            <p className="text-xs text-slate-500 dark:text-[#8f8f8f]">
              Balas pesan siswa secara real-time. Percakapan otomatis dihapus setelah 6 jam tanpa pesan baru.
            </p>
          </div>
        </div>
        <div className="col-start-2 row-start-1 self-center sm:flex sm:shrink-0 sm:flex-wrap sm:items-center sm:gap-2 sm:self-auto">
          <RefreshButton
            responsiveIconOnly
            loading={loadingConvos || refreshing}
            onClick={async () => {
              setRefreshing(true);
              try {
                await Promise.all([
                  loadConversations({ silent: true }),
                  selectedRef.current ? loadMessages(selectedRef.current) : Promise.resolve(),
                ]);
              } finally {
                setRefreshing(false);
              }
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Conversation List */}
        <aside className="dls-card-surface flex h-[540px] flex-col overflow-hidden rounded-xl">
          <div className="border-b border-slate-100 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:border-[#2e2e2e]">
            {`Percakapan (${conversations.length})`}
          </div>
          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-[#2e2e2e]">
            {loadingConvos && <p className="p-4 text-xs text-slate-500">Memuat percakapan...</p>}
            {!loadingConvos && conversations.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-500">Belum ada pesan masuk dari siswa.</p>
            )}
            {conversations.map((c) => {
              const isSelected = Number(c.student_id) === Number(selectedStudentId);
              return (
                <button
                  key={c.student_id}
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => setSelectedStudentId(c.student_id)}
                  className={`flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition ${
                    isSelected ? 'bg-red-50/80 dark:bg-red-950/30' : 'hover:bg-slate-50 dark:hover:bg-[#242424]/60'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white" data-no-i18n="true">
                      {c.student_name}
                    </p>
                    <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400">NPK {c.student_npk}</p>
                    <p className="mt-1 truncate text-xs text-slate-600 dark:text-[#b8b8b8]" data-no-i18n="true">
                      {c.last_message}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="text-[10px] text-slate-600 dark:text-slate-400">
                      {formatClock(c.last_message_at)}
                    </span>
                    {Number(c.unread_count) > 0 && (
                      <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {c.unread_count}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Chat Thread */}
        <div className="dls-card-surface flex h-[540px] flex-col overflow-hidden rounded-xl">
          {activeConversation ? (
            <>
              <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-[#2e2e2e]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/50 dark:text-red-400">
                    <UserCheck className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white" data-no-i18n="true">
                      {activeConversation.student_name}
                    </p>
                    <p className="text-[11px] text-slate-500">NPK {activeConversation.student_npk}</p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  icon={<Trash2 className="size-3.5" />}
                  loading={deleting}
                  onClick={() => handleDeleteHistory(activeConversation)}
                >
                  Hapus Riwayat
                </Button>
              </header>

              <div
                ref={messagesContainerRef}
                className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4 dark:bg-[#121212]/50"
              >
                {hasMoreOlder && (
                  <div className="flex justify-center pb-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      loading={loadingOlder}
                      onClick={loadOlderMessages}
                    >
                      Muat pesan sebelumnya
                    </Button>
                  </div>
                )}
                {messages.map((m) => {
                  const isMe = m.sender_role === 'admin';
                  return (
                    <div key={m.message_id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      <div
                        data-no-i18n="true"
                        className={`max-w-[78%] space-y-2 rounded-2xl px-3.5 py-2 text-xs leading-relaxed break-words shadow-xs ${
                          isMe
                            ? 'rounded-br-sm bg-red-600 text-white'
                            : 'rounded-bl-sm border border-slate-200 bg-white text-slate-900 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#ededed]'
                        }`}
                      >
                        {m.attachment_path && (
                          <img
                            src={`${API_BASE}${m.attachment_path}`}
                            crossOrigin="use-credentials"
                            alt="Lampiran chat"
                            loading="lazy"
                            className="max-h-56 w-auto max-w-full cursor-zoom-in rounded-lg bg-black/10 object-contain"
                          />
                        )}
                        {m.message_text && <p>{m.message_text}</p>}
                      </div>
                      <span className="mt-1 px-1 text-[10px] text-slate-600 dark:text-slate-400">
                        <span data-no-i18n="true">{m.sender_name}</span> · {formatClock(m.created_at)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSend} className="space-y-2 border-t border-slate-100 p-3 dark:border-[#2e2e2e]">
                {imagePreview && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img
                        src={imagePreview}
                        alt="Pratinjau lampiran chat"
                        className="size-11 shrink-0 rounded-md object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                          {imageFile?.name || 'lampiran.webp'}
                        </p>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                          {imageFile ? `${(imageFile.size / 1024).toFixed(1)} KB · ` : ''}JPG, PNG, GIF, WebP · Maks.
                          1920 px · Maks. 5 MB
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={clearSelectedImage}
                      aria-label="Hapus lampiran"
                      className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <label
                    title="Lampirkan gambar (JPG, PNG, GIF, WebP · Maks. 1920 px · Maks. 5 MB)"
                    className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-red-400 hover:text-red-600 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-slate-300"
                  >
                    <ImagePlus className="size-4" />
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/gif,image/webp"
                      onChange={(e) => {
                        void handleSelectImage(e);
                      }}
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    maxLength={1000}
                    id="support-chat-reply-input"
                    name="support_chat_reply"
                    aria-label="Tulis balasan untuk siswa"
                    placeholder="Tulis balasan untuk siswa..."
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs text-slate-900 outline-none focus:border-red-500 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={sending || (!draft.trim() && !imageFile)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-red-600 px-4 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                  >
                    <Send className="size-4" />
                    <span>Kirim</span>
                  </button>
                </div>
                {!imagePreview && (
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    Lampiran gambar: JPG, PNG, GIF, atau WebP · Maks. 1920 px · Maks. 5 MB
                  </p>
                )}
              </form>
            </>
          ) : (
            <div className="grid flex-1 place-items-center p-8 text-center text-sm text-slate-500">
              Pilih percakapan siswa di sebelah kiri untuk mulai membalas pesan secara real-time.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
