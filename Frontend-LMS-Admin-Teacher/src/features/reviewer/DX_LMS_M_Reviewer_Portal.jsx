import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Check,
  ClipboardCheck,
  Eye,
  FileText,
  HelpCircle,
  Loader2,
  LogOut,
  PlayCircle,
  Users,
  X
} from 'lucide-react';
import { api, fetchApi } from '../../api/client';
import ProgressiveImage from '../../components/ProgressiveImage';
import Pagination, { usePagination } from '../../components/Pagination';
import ListSkeleton from '../../components/ListSkeleton';
import StatusBadge from '../../components/StatusBadge';
import SearchableSelect from '../../components/SearchableSelect';
import SearchInput from '../../components/SearchInput';
import showAlert from '../../utils/alert';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { resolveQuizImageUrl } from '../quizzes/PostTestEditor';

const REVIEW_TOKEN_KEY = 'dls_reviewer_portal_token';
const REVIEW_INFO_KEY = 'dls_reviewer_portal_info';
let consumeLinkKey = '';
let consumeLinkPromise = null;

const statusLabel = {
  pending_review: 'Perlu ditinjau',
  approved: 'Disetujui',
  revision_requested: 'Perlu revisi',
  rejected: 'Perlu revisi',
  published: 'Terbit ke Student',
  draft: 'Draft (Ditarik)'
};

function youtubeEmbed(value = '') {
  try {
    const url = new URL(value);
    let id = url.hostname.includes('youtu.be') ? url.pathname.slice(1) : url.searchParams.get('v');
    if (!id && url.pathname.startsWith('/embed/')) id = url.pathname.split('/')[2];
    return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  } catch {
    return null;
  }
}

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

  // Redeem course review link (?token=...) or legacy material link (/review/:token)
  useEffect(() => {
    const incomingToken = queryToken || linkToken;
    if (!incomingToken) return undefined;
    let active = true;
    (async () => {
      try {
        if (consumeLinkKey !== incomingToken || !consumeLinkPromise) {
          consumeLinkKey = incomingToken;
          consumeLinkPromise = queryToken
            ? api('/courses/review-links/redeem', {
                method: 'POST',
                body: JSON.stringify({ token: queryToken }),
                token: null
              })
            : api(`/material-workflow/links/${encodeURIComponent(linkToken)}/consume`, {
                method: 'POST',
                body: '{}',
                token: null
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
            moduleQuizzes: result.moduleQuizzes || {}
          });
          setComment(result.course.reviewer_comment || '');
        }
        navigate('/review', { replace: true });
      } catch (e) {
        if (active) {
          setError(e.message);
          showAlert.error('Tautan Review Tidak Valid', e.message);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [queryToken, linkToken, navigate]);

  async function loadQueue(token = sessionToken) {
    setLoading(true);
    try {
      const opts = token ? { token } : {};
      const result = await api('/courses/reviewer/queue', opts);
      setCourses(result.courses || []);
      setError('');
    } catch (e) {
      if (token) {
        setError(e.message);
        showAlert.error('Sesi Reviewer Berakhir', e.message);
        sessionStorage.removeItem(REVIEW_TOKEN_KEY);
        setSessionToken(null);
      } else {
        setError(e.message);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!queryToken && !linkToken && sessionToken) {
      loadQueue(sessionToken);
    }
  }, [sessionToken, queryToken, linkToken]);

  useEffect(() => () => {
    if (fileUrl) URL.revokeObjectURL(fileUrl);
  }, [fileUrl]);

  async function selectCourse(courseItem) {
    setError('');
    setActiveMaterial(null);
    if (fileUrl) {
      URL.revokeObjectURL(fileUrl);
      setFileUrl('');
    }
    try {
      const opts = sessionToken ? { token: sessionToken } : {};
      const targetId = courseItem.public_id || courseItem.course_id || courseItem.id;
      const data = await api(`/courses/${targetId}/review-overview`, opts);
      setOverview(data);
      const cId = data?.course?.course_id || courseItem.course_id || targetId;
      let savedComment = '';
      try { savedComment = localStorage.getItem(`dls_draft_reviewer_comment_${cId}`) || ''; } catch {}
      setComment(savedComment || data?.course?.reviewer_comment || '');
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Memuat Detail Course', e.message);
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
      const response = await fetchApi(`/material-workflow/published/${material.material_id}/file`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
        timeoutMs: 60000
      });
      if (!response.ok) throw new Error('Gagal memuat pratinjau file.');
      const objectUrl = URL.createObjectURL(await response.blob());
      if (requestId !== previewRequest.current) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      setFileUrl(objectUrl);
    } catch (e) {
      if (requestId === previewRequest.current) {
        showAlert.error('Gagal Memuat File', e.message);
      }
    }
  }

  async function decide(decision) {
    const course = overview?.course;
    if (!course || !sessionToken || course.review_status !== 'pending_review') return;

    if (decision === 'rejected' && (!comment || comment.trim().length < 3)) {
      showAlert.warning('Catatan Reviewer Diperlukan', 'Tuliskan catatan revisi minimal 3 karakter.');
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
      danger: !isApprove
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    try {
      const targetId = course.public_id || course.course_id || course.id;
      await api(`/courses/${targetId}/review-decision`, {
        method: 'POST',
        token: sessionToken,
        body: JSON.stringify({ decision, comment })
      });
      try { localStorage.removeItem(`dls_draft_reviewer_comment_${course.course_id}`); } catch {}
      showAlert.success(
        isApprove ? 'Course Disetujui' : 'Catatan Revisi Dikirim',
        isApprove ? 'Course telah disetujui dan siap diterbitkan Admin.' : 'Course dikembalikan untuk diperbaiki.'
      );
      await loadQueue(sessionToken);
      const updated = await api(`/courses/${targetId}/review-overview`, { token: sessionToken });
      setOverview(updated);
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menyimpan Keputusan', e.message);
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
    navigate('/review', { replace: true });
  }

  function renderMaterialPreview(item) {
    if (!item) return null;
    const type = item.material_type;
    if (type === 'text') {
      return (
        <div
          className="prose prose-sm max-h-[50vh] max-w-none overflow-auto rounded-lg bg-white p-4 text-sm leading-7 text-on-surface dark:prose-invert dark:bg-[#171e29]"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.content || '<em>Belum ada konten teks.</em>') }}
        />
      );
    }
    if (type === 'video' && !item.file_path) {
      const embed = youtubeEmbed(item.content);
      return embed ? (
        <div className="aspect-video overflow-hidden rounded-lg bg-black">
          <iframe
            title={item.title}
            src={embed}
            className="size-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
      ) : (
        <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Tautan video tidak dapat ditampilkan.</p>
      );
    }
    if (!item.file_path) {
      return item.content ? (
        <a
          className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white"
          href={item.content}
          target="_blank"
          rel="noreferrer"
        >
          Buka Tautan Materi
        </a>
      ) : null;
    }
    if (!fileUrl) {
      return <div className="grid min-h-32 place-items-center rounded-lg bg-surface-low text-sm text-muted">Memuat file materi…</div>;
    }
    if (type === 'image') return <div className="mx-auto max-h-[50vh] max-w-full overflow-hidden rounded-lg"><ProgressiveImage src={fileUrl} alt={item.title} className="mx-auto max-h-[50vh] max-w-full rounded-lg object-contain" /></div>;
    if (type === 'video') return <video src={fileUrl} controls className="max-h-[50vh] w-full rounded-lg bg-black" />;
    if (type === 'audio') return <audio src={fileUrl} controls className="w-full" />;
    if (type === 'pdf') return <iframe title={item.title} src={fileUrl} className="h-[55vh] w-full rounded-lg border border-outline" />;
    return (
      <a
        className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white"
        href={fileUrl}
        download={item.original_file_name || item.title}
      >
        Unduh {item.original_file_name || 'dokumen'}
      </a>
    );
  }

  const filteredCourses = useMemo(
    () =>
      courses.filter(
        (c) =>
          (status === 'all' || c.review_status === status) &&
          `${c.title} ${c.course_code} ${c.category} ${c.review_status}`.toLowerCase().includes(search.trim().toLowerCase())
      ),
    [courses, status, search]
  );
  const reviewerPage = usePagination(filteredCourses, 8);
  const pendingCount = courses.filter((c) => c.review_status === 'pending_review').length;
  const approvedCount = courses.filter((c) => c.review_status === 'approved').length;
  const revisionCount = courses.filter((c) => c.review_status === 'revision_requested').length;
  const publishedCount = courses.filter((c) => c.review_status === 'published').length;

  // Jika tidak ada antrean pending_review tetapi ada riwayat review, otomatis tampilkan semua riwayat
  useEffect(() => {
    if (!loading && status === 'pending_review' && pendingCount === 0 && courses.length > 0) {
      setStatus('all');
    }
  }, [loading, status, pendingCount, courses.length]);

  if ((queryToken || linkToken) && !sessionToken && !error) {
    return <PortalMessage title="Menyiapkan sesi review course" message="Tautan sedang diverifikasi dengan aman…" loading />;
  }
  if (!sessionToken) {
    return (
      <PortalMessage
        title="Tautan review tidak tersedia"
        message={error || 'Buka tautan terbaru yang dikirim ke email reviewer. Tautan hanya dapat digunakan satu kali untuk memulai sesi.'}
      />
    );
  }

  const course = overview?.course;
  const sessions = overview?.sessions || [];
  const targetStudents = overview?.targetStudents || [];
  const quiz = overview?.quiz;
  const moduleQuizzes = overview?.moduleQuizzes || {};
  const roleLabel = (r) => {
    const v = String(r || '').toLowerCase();
    if (v === 'admin') return 'Admin';
    if (v === 'teacher') return 'Teacher';
    if (v === 'reviewer') return 'Reviewer';
    return v ? v.toUpperCase() : 'Pengelola';
  };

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
          <span className="hidden items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/90 sm:inline-flex">
            <span className="size-2 rounded-full bg-emerald-400" aria-hidden="true" />
            Sesi aktif · 2 jam
          </span>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={endSession}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-primary"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Akhiri Sesi</span>
          </button>
        </div>
      </header>

      <main className="w-full max-w-none min-w-0 flex-1 space-y-4 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8 2xl:px-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-on-surface sm:text-2xl">Review Course, Sesi & Post Test</h1>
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
              { id: 'all', label: 'semua riwayat', count: courses.length, color: 'text-on-surface' }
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
          <section className="dls-card-surface flex min-w-0 flex-col overflow-hidden rounded-xl lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]">
            <div className="shrink-0 border-b border-outline p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">Antrean Review Course</p>
              <h2 className="mt-1 text-base font-bold text-on-surface">
                Course Ditugaskan <span className="font-mono text-sm font-semibold text-muted">({filteredCourses.length})</span>
              </h2>
              <SearchInput
                wrapperClassName="mt-4"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onClear={() => setSearch('')}
                placeholder="Cari judul atau kode course…"
                className="h-10 w-full rounded-md border border-outline bg-white pl-9 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
              <div className="mt-2.5">
                <SearchableSelect
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  title="Filter Status Course"
                  placeholder="Perlu ditinjau"
                  clearable={false}
                  aria-label="Filter status course"
                  className="h-10 w-full cursor-pointer rounded-md border border-outline bg-white px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                  options={[
                    { value: 'all', label: 'Semua riwayat course' },
                    { value: 'pending_review', label: 'Perlu ditinjau' },
                    { value: 'approved', label: 'Disetujui' },
                    { value: 'revision_requested', label: 'Perlu revisi' },
                    { value: 'published', label: 'Terbit' },
                    { value: 'draft', label: 'Draft (Ditarik)' }
                  ]}
                />
              </div>
            </div>

            <div className="divide-y divide-outline lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
              {loading || reviewerPage.listLoading ? (
                <div className="p-3">
                  <ListSkeleton variant="rows" count={5} />
                </div>
              ) : (
              <>
              {reviewerPage.pagedItems.map((item) => {
                const isSelected = (course?.course_id || course?.id) === (item.course_id || item.id);
                return (
                  <button
                    type="button"
                    key={item.course_id || item.public_id || item.id}
                    data-dls-action-ignore="true"
                    onClick={() => selectCourse(item)}
                    aria-pressed={isSelected}
                    className={`block w-full cursor-pointer border-l-[3px] p-4 text-left transition ${
                      isSelected ? 'border-l-primary bg-primary/[0.05]' : 'border-l-transparent bg-transparent hover:bg-surface-low/80'
                    }`}
                  >
                    <span className="flex items-start gap-3">
                      <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-semibold text-on-surface">{item.title}</span>
                        <span className="mt-1 block text-xs text-muted">
                          {item.course_code} · {item.category === 'Pilihan' ? 'Opsional' : 'Mandatory'}
                        </span>
                        <span className="mt-2 flex flex-wrap items-center gap-2">
                          <StatusBadge status={item.review_status} label={statusLabel[item.review_status] || item.review_status} />
                          {(item.reviewed_at || item.published_at) && (
                            <span className="text-[11px] text-muted">
                              {new Date(item.reviewed_at || item.published_at).toLocaleDateString('id-ID', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric'
                              })}
                            </span>
                          )}
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}

              {!reviewerPage.pagedItems.length && (
                <div className="p-8 text-center">
                  <p className="text-sm font-semibold text-on-surface">
                    {courses.length ? 'Tidak ada course yang cocok.' : 'Belum ada course yang ditugaskan.'}
                  </p>
                </div>
              )}
              </>
              )}
            </div>

            <div className="shrink-0">
              <Pagination {...reviewerPage} onPageChange={reviewerPage.setPage} onPageSizeChange={reviewerPage.setPageSize} pageSizes={[8, 16, 32]} />
            </div>
          </section>

          <section className="dls-card-surface min-w-0 overflow-hidden rounded-xl">
            {course ? (
              <div className="space-y-6 p-6">
                <div className="border-b border-outline pb-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted">
                    <span className="font-mono font-semibold text-primary">{course.course_code}</span>
                    <span>·</span>
                    <span>{course.category === 'Pilihan' ? 'Opsional (Catalog)' : 'Mandatory (My Course)'}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" />
                      {course.enrollment_scope === 'specific' ? `Specific (${targetStudents.length} student)` : 'All Student'}
                    </span>
                    <StatusBadge status={course.review_status} label={statusLabel[course.review_status] || course.review_status} />
                  </div>
                  <h2 className="mt-2 text-xl font-bold tracking-tight text-on-surface">{course.title}</h2>
                  {course.description && <p className="mt-2 text-sm leading-relaxed text-muted">{course.description}</p>}

                  {/* Info Pengirim & Teacher */}
                  {(() => {
                    const senderName = course.submitted_by_name || course.created_by_name || 'Pengelola LMS';
                    const senderNpk = course.updated_by || course.created_by || '';
                    const senderRole = roleLabel(course.submitted_by_role || course.created_by_role);
                    return (
                      <div className="mt-4 space-y-3">
                        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                          <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 text-xs">
                            <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                              Dikirim oleh
                            </span>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <strong className="text-sm font-bold text-on-surface">{senderName}</strong>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  senderRole === 'Admin'
                                    ? 'bg-red-50 text-red-700 border border-red-200'
                                    : 'bg-blue-50 text-blue-700 border border-blue-200'
                                }`}
                              >
                                {senderRole}
                              </span>
                            </div>
                            {senderNpk && <span className="mt-0.5 block font-mono text-[11px] text-muted">NPK: {senderNpk}</span>}
                          </div>
                          <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 text-xs">
                            <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                              Teacher Pengampu
                            </span>
                            <strong className="mt-1 block text-sm font-bold text-on-surface">
                              {course.assigned_trainer_name || 'Belum ditugaskan'}
                            </strong>
                            {course.assigned_trainer_npk && (
                              <span className="mt-0.5 block font-mono text-[11px] text-muted">NPK: {course.assigned_trainer_npk}</span>
                            )}
                          </div>
                          <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 text-xs">
                            <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                              Waktu Pengajuan
                            </span>
                            <strong className="mt-1 block text-sm font-bold text-on-surface">
                              {course.updated_at
                                ? new Date(course.updated_at).toLocaleString('id-ID', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })
                                : '—'}
                            </strong>
                          </div>
                        </div>

                        {course.admin_comment && (
                          <div className="rounded-xl border border-blue-200 bg-blue-50/90 px-4 py-3.5 text-blue-950">
                            <p className="text-xs font-bold uppercase tracking-wider text-blue-800">
                              Catatan dari {senderRole} ({senderName})
                            </p>
                            <p className="mt-1.5 whitespace-pre-wrap text-base font-semibold leading-relaxed">
                              {course.admin_comment}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Sesi & Materi */}
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">
                    Daftar Sesi & Materi ({sessions.length} Sesi)
                  </h3>
                  <div className="mt-3 space-y-3">
                    {sessions.map((session, sIdx) => {
                      const sCat = session.session_category || 'modul';
                      const isPretest = sCat === 'pretest';
                      const isPosttest = sCat === 'posttest';
                      const sessQuiz = moduleQuizzes[String(session.session_id)];
                      const sessQuizQuestions = sessQuiz?.questions || [];
                      return (
                      <div key={session.session_id} className="rounded-xl border border-outline/60 bg-surface-low/40 p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-on-surface">
                            Sesi {session.session_order || sIdx + 1}: {session.title}
                          </p>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                              isPretest
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : isPosttest
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-blue-200 bg-blue-50 text-blue-700'
                            }`}
                          >
                            {isPretest ? 'Pretest' : isPosttest ? 'Posttest' : 'Modul'}
                          </span>
                        </div>
                        <div className="mt-2 space-y-2">
                          {(session.materials || []).map((mat, mIdx) => {
                            const isPreviewing = activeMaterial?.material_id === mat.material_id;
                            return (
                              <div key={mat.material_id} className="rounded-lg border border-outline/50 bg-white p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 text-sm">
                                    {mat.material_type === 'video' ? (
                                      <PlayCircle className="size-4 text-primary" />
                                    ) : (
                                      <FileText className="size-4 text-muted" />
                                    )}
                                    <span className="font-semibold text-on-surface">
                                      Materi {mIdx + 1}: {mat.title}
                                    </span>
                                    <span className="rounded bg-surface-low px-2 py-0.5 text-[10px] font-bold uppercase text-muted">
                                      {mat.material_type}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => (isPreviewing ? setActiveMaterial(null) : previewMaterial(mat))}
                                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-outline px-2.5 text-xs font-semibold text-on-surface hover:bg-surface-low"
                                  >
                                    <Eye className="size-3.5" />
                                    {isPreviewing ? 'Tutup Pratinjau' : 'Pratinjau'}
                                  </button>
                                </div>
                                {isPreviewing && <div className="mt-3 border-t border-outline/40 pt-3">{renderMaterialPreview(mat)}</div>}
                              </div>
                            );
                          })}
                          {sessQuizQuestions.length > 0 && (
                            <div className="rounded-lg border border-amber-200/80 bg-white p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                                  {isPretest ? 'Soal Pretest' : 'Quiz Modul'} ({sessQuizQuestions.length} Soal · KKM {sessQuiz.passing_score ?? 75} · Maks. Pelanggaran Fokus: {sessQuiz.max_tab_violations ?? 3}×)
                                </p>
                                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700">
                                  Total Skor: {Number(sessQuizQuestions.reduce((s, item) => s + Number(item.points ?? 10), 0).toFixed(2))} / 100
                                </span>
                              </div>
                              <div className="mt-2 space-y-2">
                                {sessQuizQuestions.map((q, qIdx) => (
                                  <div key={q.question_id || qIdx} className="rounded-md border border-outline/40 bg-surface-low/40 p-2.5 text-xs">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                      <p className="font-semibold text-on-surface">{qIdx + 1}. {q.text}</p>
                                      <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                                        Skor: {Number(q.points ?? 10)} poin
                                      </span>
                                    </div>
                                    {Array.isArray(q.options) && q.options.length > 0 && (
                                      <ul className="mt-1.5 grid gap-1 sm:grid-cols-2">
                                        {q.options.map((opt, oIdx) => (
                                          <li
                                            key={oIdx}
                                            className={`rounded px-2 py-1 ${
                                              Number(q.correct_option) === oIdx
                                                ? 'bg-emerald-50 font-semibold text-emerald-800'
                                                : 'text-muted'
                                            }`}
                                          >
                                            {String.fromCharCode(65 + oIdx)}. {opt}
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {!(session.materials || []).length && sessQuizQuestions.length === 0 && (
                            <p className="text-xs italic text-muted">
                              {isPretest ? 'Belum ada soal Pretest pada sesi ini.' : isPosttest ? 'Terhubung ke Post Test (Tahap Akhir Course).' : 'Belum ada materi pada sesi ini.'}
                            </p>
                          )}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>

                {/* Post Test */}
                <div className="rounded-xl border border-outline/60 bg-surface-low/40 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.05em] text-muted">
                      <HelpCircle className="size-4 text-primary" />
                      Post Test (Tahap Akhir Course)
                    </h3>
                    {quiz && (
                      <span className="text-xs font-semibold text-on-surface">
                        KKM {quiz.passingScore ?? quiz.passing_score ?? 75} · Maks. Pelanggaran Fokus: {quiz.maxTabViolations ?? quiz.max_tab_violations ?? 3}× · {(quiz.questions || []).length} soal · Total Skor {Number((quiz.questions || []).reduce((s, item) => s + Number(item.points ?? 10), 0).toFixed(2))} / 100
                      </span>
                    )}
                  </div>
                  {quiz && (quiz.questions || []).length ? (
                    <div className="mt-3 space-y-3">
                      {quiz.questions.map((q, qIdx) => {
                        const imgUrl = resolveQuizImageUrl(q.imagePath ?? q.image_path);
                        return (
                          <div key={q.id || q.question_id || qIdx} className="rounded-lg border border-outline/50 bg-white p-3 text-sm">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <p className="font-semibold text-on-surface">
                                {qIdx + 1}. {q.questionText || q.text}
                              </p>
                              <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700">
                                Skor: {Number(q.points ?? 10)} poin
                              </span>
                            </div>
                            {imgUrl && (
                              <div className="mt-2 max-h-48 max-w-md overflow-hidden rounded-lg border border-outline/50">
                                <ProgressiveImage
                                  src={imgUrl}
                                  alt={`Gambar soal ${qIdx + 1}`}
                                  className="max-h-48 w-full object-contain"
                                />
                              </div>
                            )}
                            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                              {(q.options || []).map((opt, oIdx) => {
                                const isCorrect = Number(q.correctOptionIndex) === oIdx;
                                return (
                                  <li
                                    key={oIdx}
                                    className={`rounded-md px-2.5 py-1 text-xs ${
                                      isCorrect ? 'bg-emerald-50 font-semibold text-emerald-800 border border-emerald-200' : 'bg-surface-low text-muted'
                                    }`}
                                  >
                                    {String.fromCharCode(65 + oIdx)}. {opt} {isCorrect ? '✓' : ''}
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs italic text-muted">Belum ada soal Post Test pada course ini.</p>
                  )}
                </div>

                {/* Keputusan Reviewer */}
                {course.review_status === 'pending_review' ? (
                  <div className="border-t border-outline pt-5">
                    <label className="block text-sm font-semibold text-on-surface">
                      Catatan Review Course <span className="font-normal text-muted">(wajib diisi saat meminta revisi)</span>
                      <textarea
                        value={comment}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setComment(nextVal);
                          try {
                            if (nextVal) localStorage.setItem(`dls_draft_reviewer_comment_${course.course_id}`, nextVal);
                            else localStorage.removeItem(`dls_draft_reviewer_comment_${course.course_id}`);
                          } catch {}
                        }}
                        maxLength={2000}
                        className="mt-2 min-h-24 w-full rounded-md border border-outline bg-white p-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                        placeholder="Tuliskan hasil evaluasi atau bagian sesi/materi/Post Test yang perlu diperbaiki…"
                      />
                    </label>
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
                      <button
                        type="button"
                        data-dls-action-ignore="true"
                        disabled={busy || comment.trim().length < 3}
                        onClick={() => decide('rejected')}
                        className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <X className="h-4 w-4" />
                        Minta Revisi Course
                      </button>
                      <button
                        type="button"
                        data-dls-action-ignore="true"
                        disabled={busy}
                        onClick={() => decide('approved')}
                        className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-50"
                      >
                        <Check className="h-4 w-4" />
                        Setujui Course
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-outline bg-surface-low/70 p-4 text-sm">
                    <p className="font-bold text-on-surface">
                      Keputusan: {statusLabel[course.review_status] || course.review_status}
                    </p>
                    {course.reviewer_comment && (
                      <p className="mt-2 whitespace-pre-wrap text-base font-semibold leading-relaxed text-on-surface">{course.reviewer_comment}</p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid min-h-64 place-items-center p-8 text-center">
                <div>
                  <ClipboardCheck className="mx-auto size-10 text-muted/60" />
                  <h2 className="mt-3 text-base font-bold text-on-surface">Pilih course untuk ditinjau</h2>
                  <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
                    Klik salah satu course di sebelah kiri untuk meninjau seluruh sesi, materi, dan Post Test.
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

function PortalMessage({ title, message, loading = false }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface p-4 sm:p-8">
      <section className="dls-card-surface w-full max-w-lg rounded-xl p-8 text-center">
        <img
          src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo.png`}
          alt="DENSO"
          className="mx-auto size-14 object-contain dark:hidden"
        />
        <img
          src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo-dark.png`}
          alt="DENSO"
          className="mx-auto hidden size-14 object-contain dark:block"
        />
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.08em] text-primary">DENSO LMS · Portal Reviewer</p>
        <h1 className="mt-2 text-2xl font-bold text-on-surface">{title}</h1>
        <p className="mt-2.5 text-sm leading-relaxed text-muted">{message}</p>
        {loading && <Loader2 className="mx-auto mt-5 h-6 w-6 animate-spin text-primary" aria-hidden="true" />}
      </section>
    </main>
  );
}
