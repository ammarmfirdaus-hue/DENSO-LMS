import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { api, fetchApi } from '../../api/client';
import { usePagination } from '../../components/Pagination';
import showAlert from '../../utils/alert';
import { LangSwitcher } from '../../context/i18n';
import ReviewerCourseDetail from './components/ReviewerCourseDetail';
import ReviewerQueueSidebar from './components/ReviewerQueueSidebar';
import { PortalMessage, REVIEW_INFO_KEY, REVIEW_TOKEN_KEY } from './utils/reviewerUtils';

let consumeLinkKey = '';
let consumeLinkPromise = null;

// External Reviewer Portal: redeems one-time email tokens into a 2-hour scoped session for course approval/revision.
export default function ReviewerPortalPage() {
  const { token: linkToken } = useParams();
  const [searchParams] = useSearchParams();
  const queryToken = searchParams.get('token') || '';
  const navigate = useNavigate();

  const [sessionToken, setSessionToken] = useState(() => sessionStorage.getItem(REVIEW_TOKEN_KEY));
  const [reviewer, setReviewer] = useState(() => {
    try {
      const raw = sessionStorage.getItem(REVIEW_INFO_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [courses, setCourses] = useState([]);
  const [overview, setOverview] = useState(null);
  const [activeMaterial, setActiveMaterial] = useState(null);
  const [fileUrl, setFileUrl] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('pending_review');
  const previewRequest = useRef(0);

  useEffect(() => {
    const incomingToken = queryToken || linkToken;
    if (!incomingToken) return undefined;
    let active = true;
    void (async () => {
      try {
        if (consumeLinkKey !== incomingToken || !consumeLinkPromise) {
          consumeLinkKey = incomingToken;
          consumeLinkPromise = queryToken
            ? api('/courses/review-links/redeem', {
                method: 'POST',
                body: JSON.stringify({ token: queryToken }),
                token: null,
              })
            : api(`/material-workflow/links/${encodeURIComponent(linkToken)}/consume`, {
                method: 'POST',
                body: '{}',
                token: null,
              });
        }
        const result = await consumeLinkPromise;
        if (!active) return;
        const resolvedToken = result.reviewToken || result.token;
        sessionStorage.setItem(REVIEW_TOKEN_KEY, resolvedToken);
        if (result.reviewer) {
          sessionStorage.setItem(REVIEW_INFO_KEY, JSON.stringify(result.reviewer));
          setReviewer(result.reviewer);
        }
        setSessionToken(resolvedToken);
        if (result.course) {
          setOverview({
            course: result.course,
            sessions: result.sessions || [],
            targetStudents: result.targetStudents || [],
            quiz: result.quiz || null,
            moduleQuizzes: result.moduleQuizzes || {},
          });
          setComment(result.course.reviewer_comment || '');
        }
        void navigate('/review', { replace: true });
      } catch (e) {
        if (active) {
          setError(e.message);
          void showAlert.error('Tautan Review Tidak Valid', e.message);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [queryToken, linkToken, navigate]);

  const loadQueue = useCallback(
    async (token = sessionToken) => {
      setLoading(true);
      try {
        const result = await api('/courses/reviewer/queue', token ? { token } : {});
        setCourses(result.courses || []);
        setError('');
      } catch (e) {
        if (token) {
          setError(e.message);
          void showAlert.error('Sesi Reviewer Berakhir', e.message);
          sessionStorage.removeItem(REVIEW_TOKEN_KEY);
          setSessionToken(null);
        } else {
          setError(e.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [sessionToken]
  );

  useEffect(() => {
    if (queryToken || linkToken || !sessionToken) return undefined;
    let active = true;
    void (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      try {
        const result = await api('/courses/reviewer/queue', { token: sessionToken });
        if (!active) return;
        setCourses(result.courses || []);
        setError('');
      } catch (e) {
        if (!active) return;
        setError(e.message);
        void showAlert.error('Sesi Reviewer Berakhir', e.message);
        sessionStorage.removeItem(REVIEW_TOKEN_KEY);
        setSessionToken(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [sessionToken, queryToken, linkToken]);

  useEffect(
    () => () => {
      if (fileUrl) URL.revokeObjectURL(fileUrl);
    },
    [fileUrl]
  );

  async function selectCourse(courseItem) {
    setError('');
    setActiveMaterial(null);
    if (fileUrl) {
      URL.revokeObjectURL(fileUrl);
      setFileUrl('');
    }
    try {
      const targetId = courseItem.public_id || courseItem.course_id || courseItem.id;
      const reqOpts = sessionToken ? { token: sessionToken } : {};
      const data = await api(`/courses/${targetId}/review-overview`, reqOpts);
      setOverview(data);
      const cId = data?.course?.course_id || courseItem.course_id || targetId;
      let savedComment = '';
      try {
        savedComment = localStorage.getItem(`dls_draft_reviewer_comment_${cId}`) || '';
      } catch {}
      setComment(savedComment || data?.course?.reviewer_comment || '');
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Memuat Detail Course', e.message);
    }
  }

  async function previewMaterial(material) {
    const requestId = ++previewRequest.current;
    setActiveMaterial(material);
    if (fileUrl) {
      URL.revokeObjectURL(fileUrl);
      setFileUrl('');
    }
    if (!material?.file_path || !sessionToken) return;
    try {
      const headers = { Authorization: `Bearer ${sessionToken}` };
      const response = await fetchApi(`/material-workflow/published/${material.material_id}/file`, {
        ...(headers ? { headers } : {}),
        timeoutMs: 60000,
      });
      if (!response.ok) throw new Error('Gagal memuat pratinjau file.');
      const objectUrl = URL.createObjectURL(await response.blob());
      if (requestId !== previewRequest.current) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      setFileUrl(objectUrl);
    } catch (e) {
      if (requestId === previewRequest.current) void showAlert.error('Gagal Memuat File', e.message);
    }
  }

  async function decide(decision) {
    const course = overview?.course;
    if (!course || !sessionToken || course.review_status !== 'pending_review') return;
    if (decision === 'rejected' && (!comment || comment.trim().length < 3)) {
      void showAlert.warning('Catatan Reviewer Diperlukan', 'Tuliskan catatan revisi minimal 3 karakter.');
      return;
    }
    const isApprove = decision === 'approved';
    const confirmed = await showAlert.confirm({
      title: isApprove ? 'Setujui Seluruh Course?' : 'Minta Revisi Course?',
      text: isApprove
        ? `Course "${course.title}" beserta seluruh sesi, materi, dan Post Test akan disetujui dan siap diterbitkan Admin ke Student.`
        : `Course "${course.title}" akan dikembalikan ke pengajar beserta catatan perbaikan Anda.`,
      confirmText: isApprove ? 'Ya, Setujui Course' : 'Ya, Minta Revisi',
      cancelText: 'Batal',
      icon: isApprove ? 'question' : 'warning',
      danger: !isApprove,
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    try {
      const targetId = course.public_id || course.course_id || course.id;
      const tokOpt = { token: sessionToken };
      await api(`/courses/${targetId}/review-decision`, {
        method: 'POST',
        ...tokOpt,
        body: JSON.stringify({ decision, comment }),
      });
      try {
        localStorage.removeItem(`dls_draft_reviewer_comment_${course.course_id}`);
      } catch {}
      void showAlert.success(
        isApprove ? 'Course Disetujui' : 'Catatan Revisi Dikirim',
        isApprove ? 'Course telah disetujui dan siap diterbitkan Admin.' : 'Course dikembalikan untuk diperbaiki.'
      );
      await loadQueue(sessionToken);
      setOverview(await api(`/courses/${targetId}/review-overview`, tokOpt));
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menyimpan Keputusan', e.message);
    } finally {
      setBusy(false);
    }
  }

  function endSession() {
    previewRequest.current += 1;
    sessionStorage.removeItem(REVIEW_TOKEN_KEY);
    sessionStorage.removeItem(REVIEW_INFO_KEY);
    setSessionToken(null);
    setReviewer(null);
    setOverview(null);
    setCourses([]);
    setFileUrl('');
    setError('');
    void navigate('/review', { replace: true });
  }

  const pendingCount = courses.filter((c) => c.review_status === 'pending_review').length;
  const effectiveStatus =
    !loading && status === 'pending_review' && pendingCount === 0 && courses.length > 0 ? 'all' : status;

  const filteredCourses = useMemo(
    () =>
      courses.filter(
        (c) =>
          (effectiveStatus === 'all' || c.review_status === effectiveStatus) &&
          `${c.title} ${c.course_code} ${c.category} ${c.review_status}`
            .toLowerCase()
            .includes(search.trim().toLowerCase())
      ),
    [courses, effectiveStatus, search]
  );
  const reviewerPage = usePagination(filteredCourses, 25);
  const approvedCount = courses.filter((c) => c.review_status === 'approved').length;
  const revisionCount = courses.filter((c) => c.review_status === 'revision_requested').length;
  const publishedCount = courses.filter((c) => c.review_status === 'published').length;

  if ((queryToken || linkToken) && !sessionToken && !error) {
    return (
      <PortalMessage title="Menyiapkan sesi review course" message="Tautan sedang diverifikasi dengan aman…" loading />
    );
  }
  if (!sessionToken) {
    return (
      <PortalMessage
        title="Tautan review tidak tersedia"
        message={
          error ||
          'Buka tautan terbaru yang dikirim ke email reviewer. Tautan hanya dapat digunakan satu kali untuk memulai sesi.'
        }
      />
    );
  }

  const portalContent = (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-on-surface sm:text-2xl">
            Review Course, Sesi &amp; Post Test
          </h1>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            Periksa kelayakan course, sesi materi, dan evaluasi sebelum dipublikasikan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            { id: 'pending_review', label: 'perlu ditinjau', count: pendingCount, color: 'text-primary' },
            { id: 'approved', label: 'disetujui', count: approvedCount, color: 'text-emerald-700' },
            { id: 'revision_requested', label: 'perlu revisi', count: revisionCount, color: 'text-amber-700' },
            { id: 'published', label: 'terbit', count: publishedCount, color: 'text-blue-700' },
            { id: 'all', label: 'semua riwayat', count: courses.length, color: 'text-on-surface' },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              data-dls-action-ignore="true"
              onClick={() => setStatus(pill.id)}
              className={`cursor-pointer rounded-lg border px-3 py-2 font-medium transition ${
                status === pill.id
                  ? 'border-primary bg-primary/[0.07] text-on-surface ring-1 ring-primary/30'
                  : 'border-outline bg-white text-on-surface hover:border-primary/50'
              }`}
            >
              <strong className={`font-mono font-bold ${pill.color}`}>{pill.count}</strong> {pill.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
          {error}
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(320px,380px)_minmax(0,1fr)] 2xl:grid-cols-[minmax(380px,440px)_minmax(0,1fr)]">
        <ReviewerQueueSidebar
          coursesCount={courses.length}
          filteredCoursesCount={filteredCourses.length}
          search={search}
          setSearch={setSearch}
          status={status}
          setStatus={setStatus}
          loading={loading}
          reviewerPage={reviewerPage}
          selectedCourse={overview?.course}
          onSelectCourse={selectCourse}
        />
        <ReviewerCourseDetail
          overview={overview}
          activeMaterial={activeMaterial}
          setActiveMaterial={setActiveMaterial}
          onPreviewMaterial={previewMaterial}
          fileUrl={fileUrl}
          comment={comment}
          setComment={setComment}
          busy={busy}
          onDecide={decide}
        />
      </div>
    </>
  );

  return (
    <div className="min-h-dvh flex flex-col overflow-x-clip bg-surface text-on-surface">
      <header className="dls-shell-chrome sticky top-0 z-20 flex h-16 items-center justify-between border-b border-white/10 bg-[#10141a]/92 px-4 text-white backdrop-blur-md sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo-dark.png`}
            alt="DENSO"
            className="size-8 shrink-0 object-contain"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">Portal Reviewer Course</p>
            <p className="truncate text-xs text-white/65">{reviewer?.name || 'Sesi Review Terbatas'}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <LangSwitcher className="!border-white/20 !bg-white/10" />
          <span className="hidden items-center rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/90 sm:inline-flex">
            Sesi aktif · 2 jam
          </span>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={endSession}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-primary"
          >
            <LogOut className="size-3.5" />
            <span>Akhiri Sesi</span>
          </button>
        </div>
      </header>

      <main className="w-full max-w-none min-w-0 flex-1 space-y-4 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8 2xl:px-10">
        {portalContent}
      </main>
    </div>
  );
}
