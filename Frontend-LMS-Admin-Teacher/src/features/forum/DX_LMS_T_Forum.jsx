import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { api, API_BASE } from '../../api/client';
import { compressForumImage } from '../../utils/compress-forum-image';
import { hasPermission } from '../../utils/access-control';
import PageHeader from '../../components/PageHeader';
import showAlert from '../../utils/alert';
import ForumCourseHub from './ForumCourseHub';
import ForumCourseDetail from './ForumCourseDetail';
import ForumThreadModal from './ForumThreadModal';
import {
  THREAD_STATUS_META,
  groupSessionsByCourse,
  sessionKey
} from './forum-utils';

// Discussion forum page orchestrating the course card hub, URL-synced course room, and live SSE updates.
export default function ForumPage() {
  const user = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const canParticipate = hasPermission(user, 'forum.participate');
  const canModerate = hasPermission(user, 'forum.moderate');

  const [sessions, setSessions] = useState([]);
  const [threads, setThreads] = useState([]);
  const [details, setDetails] = useState({});
  const [expandedState, setExpandedState] = useState({ sessionKey: '', id: null });
  const [filterState, setFilterState] = useState({ sessionKey: '', status: 'all' });
  const [newThreadOpen, setNewThreadOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [busy, setBusy] = useState(false);

  const selectedCourseCode = searchParams.get('course') || '';
  const selectedSessionParam = searchParams.get('session') || '';

  const courses = useMemo(() => groupSessionsByCourse(sessions), [sessions]);
  const selectedCourse = useMemo(
    () => courses.find((c) => c.course_code === selectedCourseCode) || null,
    [courses, selectedCourseCode]
  );
  const selectedSession = useMemo(() => {
    if (!selectedCourse) return null;
    if (selectedSessionParam) {
      const exact = selectedCourse.sessions.find(
        (s) => String(s.session_code) === String(selectedSessionParam)
      );
      if (exact) return exact;
    }
    return selectedCourse.sessions[0] || null;
  }, [selectedCourse, selectedSessionParam]);

  const activeSessionKey = sessionKey(selectedSession);
  const expanded = expandedState.sessionKey === activeSessionKey ? expandedState.id : null;
  const setExpanded = useCallback(
    (nextId) => setExpandedState({ sessionKey: activeSessionKey, id: nextId }),
    [activeSessionKey]
  );
  const statusFilter = filterState.sessionKey === activeSessionKey ? filterState.status : 'all';
  const setStatusFilter = useCallback(
    (nextStatus) => setFilterState({ sessionKey: activeSessionKey, status: nextStatus }),
    [activeSessionKey]
  );

  const expandedRef = useRef(expanded);
  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  const loadSessions = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingSessions(true);
    try {
      const result = await api('/forum/management/courses');
      setSessions(result.sessions || []);
      setError('');
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Memuat Forum Kursus', e.message);
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  const loadThreads = useCallback(async () => {
    if (!selectedSession) {
      setThreads([]);
      setLoadingThreads(false);
      return;
    }
    setLoadingThreads(true);
    try {
      const query = new URLSearchParams({
        courseCode: selectedSession.course_code,
        sessionCode: String(selectedSession.session_code)
      });
      const result = await api(`/forum/management/threads?${query}`);
      setThreads(result.threads || []);
      setError('');
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Memuat Diskusi Forum', e.message);
    } finally {
      setLoadingThreads(false);
    }
  }, [selectedSession]);

  const loadDetails = useCallback(async (threadId) => {
    try {
      const result = await api(`/forum/threads/${threadId}`);
      setDetails((current) => ({ ...current, [threadId]: result }));
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Memuat Detail Diskusi', e.message);
    }
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [selectedCourseCode]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await api('/forum/management/courses');
        if (!active) return;
        setSessions(result.sessions || []);
        setError('');
      } catch (e) {
        if (!active) return;
        setError(e.message);
        void showAlert.error('Gagal Memuat Forum Kursus', e.message);
      } finally {
        if (active) setLoadingSessions(false);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedSession) return undefined;
    let active = true;
    void (async () => {
      try {
        const query = new URLSearchParams({
          courseCode: selectedSession.course_code,
          sessionCode: String(selectedSession.session_code)
        });
        const result = await api(`/forum/management/threads?${query}`);
        if (!active) return;
        setThreads(result.threads || []);
        setError('');
      } catch (e) {
        if (!active) return;
        setError(e.message);
        void showAlert.error('Gagal Memuat Diskusi Forum', e.message);
      } finally {
        if (active) setLoadingThreads(false);
      }
    })();
    return () => { active = false; };
  }, [selectedSession]);

  useEffect(() => {
    let active = true;
    if (!expanded || !selectedSession || details[expanded]) return undefined;
    void (async () => {
      try {
        const result = await api(`/forum/threads/${expanded}`);
        if (active) setDetails((current) => ({ ...current, [expanded]: result }));
      } catch (e) {
        if (active) {
          setError(e.message);
          void showAlert.error('Gagal Memuat Detail Diskusi', e.message);
        }
      }
    })();
    return () => { active = false; };
  }, [expanded, selectedSession, details]);

  // Subscribes to /forum/events SSE stream for the active course session to sync threads and replies live.
  useEffect(() => {
    if (!selectedSession) return undefined;
    const query = new URLSearchParams({
      courseCode: selectedSession.course_code,
      sessionCode: String(selectedSession.session_code)
    });
    const events = new EventSource(`${API_BASE}/forum/events?${query}`, {
      withCredentials: true
    });
    events.addEventListener('forum', (event) => {
      loadThreads();
      if (expandedRef.current) loadDetails(expandedRef.current);
      try {
        const payload = JSON.parse(event.data || '{}');
        if (payload.type === 'session_status' || payload.type === 'thread_created' || payload.type === 'reply_created') {
          loadSessions({ silent: true });
        }
      } catch {
        /* ignore malformed event payload */
      }
    });
    events.addEventListener('ready', () => {
      loadThreads();
      if (expandedRef.current) loadDetails(expandedRef.current);
    });
    events.onerror = () => {
      /* EventSource automatically reconnects while the session view stays open. */
    };
    return () => events.close();
  }, [selectedSession, loadThreads, loadDetails, loadSessions]);

  const handleEnterCourse = (course) => {
    const firstSession = course.sessions[0];
    setThreads([]);
    setLoadingThreads(Boolean(firstSession));
    setSearchParams({
      course: course.course_code,
      ...(firstSession ? { session: String(firstSession.session_code) } : {})
    });
  };

  const handleBackToHub = () => {
    setNewThreadOpen(false);
    setThreads([]);
    setLoadingThreads(false);
    setSearchParams({});
  };

  const handleSelectSession = (session) => {
    setThreads([]);
    setLoadingThreads(true);
    setSearchParams({
      course: session.course_code,
      session: String(session.session_code)
    });
  };

  const toggleSession = async () => {
    if (!selectedSession) return;
    setBusy(true);
    try {
      const next = !selectedSession.is_open;
      const activeKey = sessionKey(selectedSession);
      await api(
        `/forum/management/sessions/${encodeURIComponent(selectedSession.course_code)}/${encodeURIComponent(selectedSession.session_code)}`,
        { method: 'PATCH', body: JSON.stringify({ isOpen: next }) }
      );
      setSessions((current) =>
        current.map((item) => (sessionKey(item) === activeKey ? { ...item, is_open: next } : item))
      );
      const msg = next
        ? 'Forum sesi dibuka.'
        : 'Forum sesi ditutup. Student tetap dapat membaca diskusi yang sudah ada.';
      setNotice(msg);
      void showAlert.success(next ? 'Forum Sesi Dibuka' : 'Forum Sesi Ditutup', msg);
      window.setTimeout(() => setNotice(''), 3500);
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Mengubah Status Forum', e.message);
    } finally {
      setBusy(false);
    }
  };

  const createThread = async (event) => {
    if (!selectedSession) return false;
    const form = event.currentTarget;
    setBusy(true);
    try {
      const data = new FormData(form);
      const image = data.get('image');
      if (image instanceof File && image.size > 0) {
        data.set('image', await compressForumImage(image));
      }
      const body =
        image instanceof File && image.size > 0
          ? data
          : JSON.stringify({
              courseCode: selectedSession.course_code,
              sessionCode: String(selectedSession.session_code),
              title: data.get('title'),
              body: data.get('body')
            });
      if (body instanceof FormData) {
        body.set('courseCode', selectedSession.course_code);
        body.set('sessionCode', String(selectedSession.session_code));
      }
      await api('/forum/management/threads', { method: 'POST', body });
      window.DLS_REACT_PERSIST?.clearContainer(form);
      form.reset();
      setNotice('Diskusi baru berhasil dipublikasikan.');
      void showAlert.success('Diskusi Terkirim', 'Topik diskusi baru berhasil dipublikasikan.');
      window.setTimeout(() => setNotice(''), 3500);
      await Promise.all([loadThreads(), loadSessions()]);
      return true;
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Mengirim Diskusi', e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const replyToThread = async (event, threadId) => {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    try {
      const data = new FormData(form);
      const image = data.get('image');
      if (image instanceof File && image.size > 0) {
        data.set('image', await compressForumImage(image));
      }
      const body =
        image instanceof File && image.size > 0
          ? data
          : JSON.stringify({ body: data.get('body') });
      await api(`/forum/threads/${threadId}/replies`, { method: 'POST', body });
      window.DLS_REACT_PERSIST?.clearContainer(form);
      form.reset();
      void showAlert.success('Balasan Terkirim', 'Balasan Anda berhasil ditambahkan ke diskusi.');
      await Promise.all([loadDetails(threadId), loadThreads(), loadSessions()]);
      return true;
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Mengirim Balasan', e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const toggleLike = async (targetType, targetId, parentId) => {
    try {
      const result = await api('/forum/likes', {
        method: 'POST',
        body: JSON.stringify({ targetType, targetId })
      });
      if (targetType === 'thread') {
        setThreads((current) =>
          current.map((item) =>
            item.thread_id === targetId
              ? { ...item, likes_count: result.likes_count, liked_by_me: result.liked }
              : item
          )
        );
      } else {
        setDetails((current) => {
          const detail = current[parentId];
          if (!detail) return current;
          return {
            ...current,
            [parentId]: {
              ...detail,
              replies: detail.replies.map((item) =>
                item.reply_id === targetId
                  ? { ...item, likes_count: result.likes_count, liked_by_me: result.liked }
                  : item
              )
            }
          };
        });
      }
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Memproses Apresiasi', e.message);
    }
  };

  const updateThreadStatus = async (thread, status) => {
    try {
      await api(`/forum/${thread.thread_id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      void showAlert.success(
        'Status Diskusi Diperbarui',
        `Diskusi berhasil diubah ke status "${THREAD_STATUS_META[status]?.label || status}".`
      );
      await Promise.all([loadThreads(), loadSessions()]);
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Mengubah Status Diskusi', e.message);
    }
  };

  const handleToggleExpand = (threadId) => {
    const next = expanded === threadId ? null : threadId;
    setExpanded(next);
    if (next && !details[next]) loadDetails(next);
  };

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="Ruang Diskusi"
        title="Forum Diskusi"
        description={
          selectedCourse
            ? `Kelola diskusi peserta untuk ${selectedCourse.course_code} — ${selectedCourse.course_title}.`
            : 'Pilih kartu kursus untuk masuk ke forum diskusi dan mengelola topik tiap sesi.'
        }
        onRefresh={() =>
          Promise.all([
            loadSessions(),
            selectedSession ? loadThreads() : Promise.resolve(),
            expandedRef.current ? loadDetails(expandedRef.current) : Promise.resolve()
          ])
        }
        refreshing={loadingSessions || loadingThreads}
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
        <output className="block rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {notice}
        </output>
      )}

      {!selectedCourse ? (
        <ForumCourseHub
          courses={courses}
          loading={loadingSessions}
          onEnterCourse={handleEnterCourse}
        />
      ) : (
        <>
          <ForumCourseDetail
            course={selectedCourse}
            selectedSession={selectedSession}
            threads={threads}
            details={details}
            expanded={expanded}
            loading={loadingThreads}
            busy={busy}
            canParticipate={canParticipate}
            canModerate={canModerate}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            onBack={handleBackToHub}
            onSelectSession={handleSelectSession}
            onToggleSession={toggleSession}
            onOpenNewThread={() => setNewThreadOpen(true)}
            onToggleExpand={handleToggleExpand}
            onReply={replyToThread}
            onLike={toggleLike}
            onUpdateThreadStatus={updateThreadStatus}
          />

          <ForumThreadModal
            isOpen={newThreadOpen}
            onClose={() => setNewThreadOpen(false)}
            session={selectedSession}
            busy={busy}
            onSubmit={createThread}
          />
        </>
      )}
    </div>
  );
}
