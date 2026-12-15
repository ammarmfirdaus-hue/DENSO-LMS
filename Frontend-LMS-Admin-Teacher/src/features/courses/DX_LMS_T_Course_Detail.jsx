import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  File,
  FileBadge,
  FileText,
  GripVertical,
  Headphones,
  Image,
  ImagePlus,
  Layers,
  Link2,
  Lock,
  PlayCircle,
  Plus,
  Save,
  Send,
  Trash2,
  Upload,
  Users
} from 'lucide-react';
import { api, API_BASE, fetchApi, resolveCourseThumbnailUrl } from '../../api/client';
import ListFilterBar from '../../components/ListFilterBar';
import Pagination, { usePagination } from '../../components/Pagination';
import StatCard from '../../components/StatCard';
import Card from '../../components/Card';
import Button from '../../components/Button';
import SearchableSelect from '../../components/SearchableSelect';
import StatusBadge from '../../components/StatusBadge';
import Modal from '../../components/Modal';
import EditMaterialModal from '../materials/EditMaterialModal';
import SubmitMaterialModal from '../materials/SubmitMaterialModal';
import FinalMaterialDetailModal from '../materials/FinalMaterialDetailModal';
import TargetStudentSelector from './TargetStudentSelector';
import PostTestEditor, { emptyPostTestQuestion } from '../quizzes/PostTestEditor';
import showAlert from '../../utils/alert';
import { compressImageToWebP } from '../../utils/compress-forum-image';
import { hasPermission } from '../../utils/access-control';
import { useQueryParamState } from '../../utils/useQueryParamState';

const COURSE_REVIEW_LABELS = {
  draft: 'Draft',
  pending_admin: 'Menunggu Admin',
  pending_review: 'Menunggu Reviewer',
  revision_requested: 'Perlu Revisi',
  approved: 'Disetujui Reviewer',
  published: 'Published (Aktif)'
};

const STATUS_LABEL = {
  pending_admin: 'Menunggu admin',
  pending_review: 'Menunggu reviewer',
  approved: 'Disetujui reviewer',
  rejected: 'Perlu diperbaiki',
  published: 'Terbit untuk student'
};

const INPUT_CLASS =
  'h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

const TYPE_ICON = {
  text: FileText,
  pdf: FileBadge,
  video: PlayCircle,
  image: Image,
  document: File,
  audio: Headphones,
  link: Link2
};

function youtubeEmbed(value = '') {
  try {
    const url = new URL(value);
    let id = url.hostname.includes('youtu.be') ? url.pathname.slice(1) : url.searchParams.get('v');
    if (!id && url.pathname.startsWith('/embed/')) id = url.pathname.split('/')[2];
    return id && /^[A-Za-z0-9_-]{6,20}$/.test(id)
      ? `https://www.youtube-nocookie.com/embed/${id}`
      : null;
  } catch {
    return null;
  }
}

/**
 * Halaman Detail Course untuk mengelola sesi pertemuan, materi terbit,
 * serta pengajuan materi yang sedang berada dalam alur persetujuan.
 */
export default function CourseDetailPage() {
  const { id: legacyId, publicId } = useParams();
  const navigate = useNavigate();
  const id = publicId || legacyId;
  const user = useOutletContext();
  const isAdmin = user?.role === 'admin';
  const canManageCover = hasPermission(user, 'courses.manage_cover');
  const canManageSessions = hasPermission(user, 'courses.manage_sessions');
  const canSubmitMaterial = hasPermission(user, 'materials.submit');
  const canSendToReviewer = hasPermission(user, 'materials.send_to_reviewer');
  const canPublishMaterial = hasPermission(user, 'materials.publish');
  const canDeleteMaterial = hasPermission(user, 'materials.delete');
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [contentSearch, setContentSearch] = useState('');
  const [submissionStatus, setSubmissionStatus] = useState('all');

  const [editingSubmission, setEditingSubmission] = useState(null);
  const [submitModalSession, setSubmitModalSession] = useState(null);
  const [rejectingSubmission, setRejectingSubmission] = useState(null);
  const [rejectComment, setRejectComment] = useState('');
  const [selectedDetailMaterial, setSelectedDetailMaterial] = useState(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverImgFailed, setCoverImgFailed] = useState(false);
  const coverInputRef = useRef(null);

  const [enrollmentScope, setEnrollmentScope] = useState('all');
  const [targetStudentNpks, setTargetStudentNpks] = useState([]);
  const [postTest, setPostTest] = useState({
    title: 'Post Test Evaluasi Akhir',
    description: '',
    passingScore: 75,
    status: 'published',
    questions: [emptyPostTestQuestion()]
  });
  const [hasExistingQuiz, setHasExistingQuiz] = useState(false);
  const [reviewers, setReviewers] = useState([]);
  const [selectedReviewerEmail, setSelectedReviewerEmail] = useState('');
  const [adminReviewComment, setAdminReviewComment] = useState('');
  const [dragMaterial, setDragMaterial] = useState(null);
  const [activeTab, setActiveTab] = useQueryParamState('tab', 'sessions');
  const [showAddSessionModal, setShowAddSessionModal] = useState(false);
  const [newSessionCategory, setNewSessionCategory] = useState('modul');
  const [moduleQuizzes, setModuleQuizzes] = useState({});
  const [moduleQuizModalSession, setModuleQuizModalSession] = useState(null);
  const [moduleQuizDraft, setModuleQuizDraft] = useState({
    title: 'Quiz Modul',
    description: '',
    passingScore: 75,
    status: 'published',
    questions: []
  });

  async function deleteFinalMaterial(mat) {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Konten Materi?',
      text: `Apakah Anda yakin ingin menghapus konten "${mat.title}"?`,
      confirmText: 'Ya, Hapus Konten',
      cancelText: 'Batal',
      danger: true
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/courses/materials/${mat.material_id}`, { method: 'DELETE' });
      setNotice('Konten materi berhasil dihapus.');
      showAlert.success('Konten Dihapus', `"${mat.title}" telah dihapus dari sesi.`);
      setSelectedDetailMaterial(null);
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menghapus Konten', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function load() {
    try {
      const response = await api(`/courses/${id}/detail`);
      setDetail(response);
      setEnrollmentScope(response.course?.enrollment_scope || 'all');
      setTargetStudentNpks((response.targetStudents || []).map((s) => s.npk));
      setModuleQuizzes(response.moduleQuizzes || {});
      if (response.quiz) {
        setHasExistingQuiz(true);
        setPostTest({
          title: response.quiz.title || 'Post Test Evaluasi Akhir',
          description: response.quiz.description || '',
          passingScore: Number(response.quiz.passing_score ?? 75),
          status: response.quiz.status || 'published',
          questions: (response.quiz.questions || []).length
            ? response.quiz.questions.map((q) => ({
                questionType: q.question_type || 'pg',
                text: q.text || '',
                imagePath: q.image_path || null,
                options: Array.isArray(q.options) ? q.options : [],
                correctOption: Number(q.correct_option ?? 0),
                answerKey: q.answer_key || null
              }))
            : []
        });
      } else {
        setHasExistingQuiz(false);
      }
      if (canSendToReviewer) {
        api('/material-workflow/reviewers').then((r) => setReviewers(r.reviewers || [])).catch(() => {});
      }
      setCoverImgFailed(false);
      setError('');
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Memuat Detail Course', e.message);
    }
  }

  async function reorderSessionMaterials(sessionId, orderedIds) {
    setBusy(true);
    try {
      await api(`/courses/sessions/${sessionId}/materials/reorder`, {
        method: 'PUT',
        body: JSON.stringify({ materialIds: orderedIds })
      });
      await load();
    } catch (e) {
      showAlert.error('Gagal Mengubah Urutan', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function moveMaterial(session, matIndex, delta) {
    const mats = [...(session.materials || [])];
    const targetIdx = matIndex + delta;
    if (targetIdx < 0 || targetIdx >= mats.length) return;
    const [moved] = mats.splice(matIndex, 1);
    mats.splice(targetIdx, 0, moved);
    await reorderSessionMaterials(session.session_id, mats.map((m) => m.material_id));
  }

  async function saveEnrollmentTarget() {
    if (enrollmentScope === 'specific' && targetStudentNpks.length === 0) {
      showAlert.warning('Pilih Student', 'Pilih minimal satu student untuk target Specific.');
      return;
    }
    setBusy(true);
    try {
      const res = await api(`/courses/${id}/enrollment-scope`, {
        method: 'PUT',
        body: JSON.stringify({ enrollmentScope, targetStudentNpks })
      });
      showAlert.success(
        'Target Enrollment Disimpan',
        res.enrolled > 0
          ? `Pengaturan disimpan dan ${res.enrolled} student langsung terdaftar.`
          : 'Pengaturan target enrollment berhasil diperbarui.'
      );
      await load();
    } catch (e) {
      showAlert.error('Gagal Menyimpan Target Enrollment', e.message);
    } finally {
      setBusy(false);
    }
  }

  function normalizeQuizQuestions(rawQuestions = []) {
    return (rawQuestions || [])
      .map((q) => {
        const qType = q.questionType || q.question_type || 'pg';
        const text = String(q.text || '').trim();
        if (text.length < 2) return null;
        if (qType === 'pg') {
          const cleanOpts = (q.options || []).map((o) => String(o || '').trim()).filter(Boolean);
          if (cleanOpts.length < 2) return null;
          return {
            questionType: 'pg',
            text,
            imagePath: q.imagePath || null,
            options: cleanOpts,
            correctOption: Math.min(Number(q.correctOption ?? 0), cleanOpts.length - 1),
            answerKey: null
          };
        }
        return {
          questionType: qType,
          text,
          imagePath: q.imagePath || null,
          options: [],
          correctOption: 0,
          answerKey: String(q.answerKey || '').trim() || null
        };
      })
      .filter(Boolean);
  }

  async function savePostTest() {
    const validQuestions = normalizeQuizQuestions(postTest.questions);
    if (!validQuestions.length) {
      showAlert.warning('Post Test Belum Lengkap', 'Tambahkan minimal satu soal menggunakan tombol Tambah Soal.');
      return;
    }
    setBusy(true);
    try {
      const method = hasExistingQuiz ? 'PUT' : 'POST';
      await api(`/quizzes/${encodeURIComponent(detail.course.course_code)}`, {
        method,
        body: JSON.stringify({
          title: postTest.title.trim() || `Post Test ${detail.course.title}`,
          description: postTest.description || '',
          passingScore: Number(postTest.passingScore ?? 75),
          status: postTest.status || 'published',
          questions: validQuestions
        })
      });
      showAlert.success('Post Test Tersimpan', 'Post Test tahap akhir course berhasil disimpan.');
      await load();
    } catch (e) {
      showAlert.error('Gagal Menyimpan Post Test', e.message);
    } finally {
      setBusy(false);
    }
  }

  function openModuleQuizModal(session) {
    const existing = moduleQuizzes[String(session.session_id)];
    setModuleQuizModalSession(session);
    if (existing) {
      setModuleQuizDraft({
        title: existing.title || `Quiz ${session.title}`,
        description: existing.description || '',
        passingScore: Number(existing.passing_score ?? 75),
        status: existing.status || 'published',
        questions: (existing.questions || []).map((q) => ({
          questionType: q.question_type || 'pg',
          text: q.text || '',
          imagePath: q.image_path || null,
          options: Array.isArray(q.options) ? q.options : [],
          correctOption: Number(q.correct_option ?? 0),
          answerKey: q.answer_key || null
        }))
      });
    } else {
      setModuleQuizDraft({
        title: `Quiz ${session.title}`,
        description: '',
        passingScore: 75,
        status: 'published',
        questions: []
      });
    }
  }

  async function saveModuleQuiz() {
    if (!moduleQuizModalSession) return;
    const validQuestions = normalizeQuizQuestions(moduleQuizDraft.questions);
    if (!validQuestions.length) {
      showAlert.warning('Quiz Modul Belum Lengkap', 'Tambahkan minimal satu soal menggunakan tombol Tambah Soal.');
      return;
    }
    const sId = Number(moduleQuizModalSession.session_id);
    const hasExisting = Boolean(moduleQuizzes[String(sId)]);
    setBusy(true);
    try {
      await api(`/quizzes/${encodeURIComponent(detail.course.course_code)}?sessionId=${sId}`, {
        method: hasExisting ? 'PUT' : 'POST',
        body: JSON.stringify({
          title: moduleQuizDraft.title.trim() || `Quiz ${moduleQuizModalSession.title}`,
          description: moduleQuizDraft.description || '',
          passingScore: Number(moduleQuizDraft.passingScore ?? 75),
          status: moduleQuizDraft.status || 'published',
          sessionId: sId,
          questions: validQuestions
        })
      });
      showAlert.success('Quiz Modul Tersimpan', `Quiz untuk "${moduleQuizModalSession.title}" berhasil disimpan.`);
      setModuleQuizModalSession(null);
      await load();
    } catch (e) {
      showAlert.error('Gagal Menyimpan Quiz Modul', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitCourseForReview() {
    setBusy(true);
    try {
      await api(`/courses/${id}/submit-review`, { method: 'POST', body: '{}' });
      showAlert.success('Course Diajukan', 'Course dikirim ke antrean review Admin.');
      await load();
    } catch (e) {
      showAlert.error('Gagal Mengajukan Course', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendCourseToReviewer(event) {
    event.preventDefault();
    if (!selectedReviewerEmail) {
      showAlert.warning('Pilih Reviewer', 'Pilih akun reviewer aktif terlebih dahulu.');
      return;
    }
    setBusy(true);
    try {
      const res = await api(`/courses/${id}/send-to-reviewer`, {
        method: 'POST',
        body: JSON.stringify({ reviewerEmail: selectedReviewerEmail, adminComment: adminReviewComment })
      });
      showAlert.success(
        'Course Dikirim ke Reviewer',
        `Course dikirim ke ${res.reviewer_name}. ${res.emailSent ? 'Undangan email terkirim.' : 'Link review aktif di portal Reviewer.'}${res.reviewUrl ? `\n\nLink Review:\n${res.reviewUrl}` : ''}`
      );
      setAdminReviewComment('');
      await load();
    } catch (e) {
      showAlert.error('Gagal Mengirim ke Reviewer', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function publishEntireCourse() {
    setBusy(true);
    try {
      const res = await api(`/courses/${id}/publish`, { method: 'POST', body: '{}' });
      showAlert.success(
        'Course Dipublikasikan',
        `Course aktif di portal Student (${res.enrolled || 0} student baru terdaftar otomatis).`
      );
      await load();
    } catch (e) {
      showAlert.error('Gagal Mempublikasikan Course', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteEntireCourse() {
    if (!course || user?.role !== 'admin') return;
    const confirmed = await showAlert.confirm({
      title: 'Hapus Course Permanen?',
      text: `Course "${course.title}" beserta seluruh sesi, materi, dan diskusi di Admin/Teacher akan dihapus permanen serta dinonaktifkan dari portal Student.`,
      confirmText: 'Ya, Hapus Course',
      cancelText: 'Batal',
      icon: 'warning',
      danger: true
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await api(`/courses/${id}`, { method: 'DELETE' });
      showAlert.success('Course Dihapus', `Course "${course.title}" berhasil dihapus.`);
      navigate('/courses');
    } catch (e) {
      showAlert.error('Gagal Menghapus Course', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function uploadCover(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      showAlert.error('Format Tidak Didukung', 'Pilih file gambar JPG, PNG, GIF, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showAlert.error('Ukuran Terlalu Besar', 'Ukuran foto sampul maksimal 5 MB.');
      return;
    }
    setUploadingCover(true);
    setError('');
    setNotice('');
    try {
      const optimized = await compressImageToWebP(file);
      const formData = new FormData();
      formData.append('thumbnail', optimized);
      await api(`/courses/${id}/thumbnail`, { method: 'POST', body: formData });
      setNotice('Foto sampul course berhasil diperbarui dan disinkronkan ke portal student.');
      showAlert.success('Foto Sampul Diperbarui', 'Sampul course kini tampil di katalog admin maupun student.');
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Mengunggah Sampul', e.message);
    } finally {
      setUploadingCover(false);
    }
  }

  async function removeCover() {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Foto Sampul Course?',
      text: 'Course akan kembali menggunakan tampilan sampul ikon bawaan di portal Admin dan Student.',
      confirmText: 'Ya, Hapus Sampul',
      cancelText: 'Batal',
      danger: true
    });
    if (!confirmed) return;

    setUploadingCover(true);
    setError('');
    setNotice('');
    try {
      await api(`/courses/${id}/thumbnail`, { method: 'DELETE' });
      setNotice('Foto sampul course berhasil dihapus.');
      showAlert.success('Foto Sampul Dihapus', 'Course kembali menggunakan tampilan bawaan.');
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menghapus Sampul', e.message);
    } finally {
      setUploadingCover(false);
    }
  }

  useEffect(() => {
    load();
  }, [id]);

  const submissionsBySession = useMemo(() => {
    const result = {};
    for (const item of detail?.submissions || []) {
      (result[item.session_id] ||= []).push(item);
    }
    return result;
  }, [detail]);

  const publishedCount =
    detail?.sessions?.reduce((sum, session) => sum + session.materials.length, 0) || 0;
  const pendingCount =
    detail?.submissions?.filter((item) =>
      ['pending_admin', 'pending_review', 'approved'].includes(item.status)
    ).length || 0;

  const visibleSessions = useMemo(() => {
    const rank = { pretest: 1, modul: 2, posttest: 3 };
    return (detail?.sessions || [])
      .filter((session) =>
        `${session.title} ${session.materials
          .map((material) => `${material.title} ${material.material_type} ${material.content || ''}`)
          .join(' ')}`
          .toLowerCase()
          .includes(contentSearch.trim().toLowerCase())
      )
      .sort((a, b) => {
        const ra = rank[a.session_category || 'modul'] || 2;
        const rb = rank[b.session_category || 'modul'] || 2;
        if (ra !== rb) return ra - rb;
        return Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) || Number(a.session_id) - Number(b.session_id);
      });
  }, [detail, contentSearch]);

  const submissionStatuses = useMemo(
    () => [...new Set((detail?.submissions || []).map((item) => item.status).filter(Boolean))],
    [detail]
  );

  const sessionPage = usePagination(visibleSessions, 5);

  async function addSession(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = new FormData(form).get('title');
    setBusy(true);
    setError('');
    try {
      await api(`/courses/${id}/sessions`, {
        method: 'POST',
        body: JSON.stringify({ title, sessionCategory: newSessionCategory })
      });
      showAlert.success(
        'Sesi Pembelajaran Dibuat',
        `Sesi "${title}" telah berhasil ditambahkan ke course ini.`
      );
      form.reset();
      setNewSessionCategory('modul');
      setShowAddSessionModal(false);
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menambah Sesi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitMaterial(event, sessionId) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/material-workflow/sessions/${sessionId}/submissions`, {
        method: 'POST',
        body: new FormData(form)
      });
      form.reset();
      setNotice('Materi berhasil diajukan untuk persetujuan Admin.');
      showAlert.success(
        'Materi Berhasil Diajukan',
        'Materi telah dikirimkan ke antrean persetujuan Admin LMS.'
      );
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Mengajukan Materi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function openSubmissionFile(submissionId) {
    try {
      const response = await fetchApi(`/material-workflow/submissions/${submissionId}/file`, {
        credentials: 'include',
        timeoutMs: 60000
      });
      if (!response.ok) throw new Error('File tidak dapat dibuka.');
      const url = URL.createObjectURL(await response.blob());
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Membuka File', e.message);
    }
  }

  async function sendReview(event, submissionId) {
    event.preventDefault();
    const form = event.currentTarget;
    const reviewerEmail = new FormData(form).get('reviewerEmail');
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await api(`/material-workflow/submissions/${submissionId}/send-review`, {
        method: 'POST',
        body: JSON.stringify({ reviewerEmail })
      });
      setNotice(response.message);
      showAlert.success(
        'Undangan Review Terkirim',
        response.message || 'Tautan peninjauan materi telah dikirimkan ke reviewer.'
      );
      form.reset();
      setShowAddSessionModal(false);
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Mengirim Review', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function publish(submissionId) {
    const confirmed = await showAlert.confirm({
      title: 'Terbitkan Materi ke Siswa?',
      text: 'Materi ini akan disinkronisasikan ke portal siswa dan langsung dapat dipelajari.',
      confirmText: 'Ya, Terbitkan Sekarang',
      cancelText: 'Batal',
      icon: 'question'
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await api(`/material-workflow/submissions/${submissionId}/publish`, {
        method: 'POST',
        body: '{}'
      });
      setNotice(response.message);
      showAlert.success(
        'Materi Diterbitkan',
        response.message || 'Materi berhasil dipublikasikan untuk student.'
      );
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menerbitkan Materi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminReject(e) {
    e.preventDefault();
    if (!rejectingSubmission || !rejectComment.trim()) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api(
        `/material-workflow/submissions/${rejectingSubmission.submission_id}/admin-reject`,
        {
          method: 'POST',
          body: JSON.stringify({ comment: rejectComment.trim() })
        }
      );
      setNotice(result.message);
      showAlert.success(
        'Materi Dikembalikan',
        result.message || 'Catatan perbaikan telah dikirim ke trainer.'
      );
      setRejectingSubmission(null);
      setRejectComment('');
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menolak Materi', e.message);
    } finally {
      setBusy(false);
    }
  }

  if (error && !detail) {
    return (
      <div className="space-y-4">
        <Link
          to="/courses"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" />
          Kembali ke daftar course
        </Link>
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="dls-card-surface grid min-h-64 place-items-center rounded-xl text-sm text-muted">
        Memuat detail course...
      </div>
    );
  }

  const { course, sessions } = detail;
  const canDeleteAny =
    canDeleteMaterial &&
    (isAdmin ||
      canSendToReviewer ||
      course.assigned_trainer_npk === user?.npk ||
      course.created_by === user?.npk);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/courses"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          Semua Course
        </Link>
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-muted">
            Kelola Course / Detail Course
          </span>
          {user?.role === 'admin' && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={busy}
              icon={<Trash2 className="size-3.5" />}
              onClick={deleteEntireCourse}
            >
              Hapus Course
            </Button>
          )}
        </div>
      </div>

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

      {/* Banner Course */}
      <section className="dls-shell-chrome rounded-xl border border-slate-800/80 bg-[#10141a]/95 p-6 text-white shadow-sm backdrop-blur-md md:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wider text-slate-300">
              <span className="rounded-md bg-primary/25 px-2.5 py-0.5 font-bold text-red-200">
                Detail Course
              </span>
              <span className="text-slate-500">/</span>
              <span className="font-mono text-slate-200">{course.course_code}</span>
            </div>

            <h1 className="mt-3 max-w-5xl text-2xl font-bold leading-tight text-white md:text-3xl">
              {course.title}
            </h1>
            <p className="mt-2 max-w-5xl text-sm leading-relaxed text-slate-300">
              {course.description || 'Belum ada deskripsi ringkas untuk course ini.'}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-slate-100">
                Kategori: {course.category}
              </span>
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-slate-100">
                Status: {course.status}
              </span>
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-slate-100">
                Trainer: {course.assigned_trainer_name || 'Belum ditugaskan'}
              </span>
            </div>
          </div>

          {/* Sampul Course & Kontrol Upload */}
          <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-72">
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/15 bg-slate-900/90 shadow-inner">
              {course.thumbnail_path && !coverImgFailed ? (
                <img
                  src={resolveCourseThumbnailUrl(course.thumbnail_path)}
                  alt={`Sampul ${course.title}`}
                  onError={() => setCoverImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400">
                  <BookOpen className="size-8 opacity-60" />
                  <span className="text-[11px] font-medium">Belum ada foto sampul</span>
                </div>
              )}
            </div>

            {canManageCover && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  onChange={uploadCover}
                  className="sr-only"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={uploadingCover || busy}
                  loading={uploadingCover}
                  icon={<ImagePlus className="size-3.5" />}
                  onClick={() => coverInputRef.current?.click()}
                  className="flex-1 border-white/25 bg-white/10 text-white hover:bg-white/20"
                >
                  {course.thumbnail_path ? 'Ganti Sampul' : 'Unggah Sampul'}
                </Button>
                {course.thumbnail_path && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingCover || busy}
                    icon={<Trash2 className="size-3.5" />}
                    onClick={removeCover}
                    className="border-red-400/40 bg-red-500/15 text-red-200 hover:bg-red-500/30"
                  >
                    Hapus
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Ringkasan KPI Sesi & Materi */}
      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Sesi Pembelajaran"
          onClick={() => setActiveTab('sessions')}
          value={sessions.length}
          icon={<CalendarDays className="size-5" />}
          tone="secondary"
          subtext="Pertemuan aktif pada course"
        />
        <StatCard
          label="Total Konten Materi"
          onClick={() => setActiveTab('sessions')}
          value={publishedCount}
          icon={<BookOpen className="size-5" />}
          tone="tertiary"
          subtext="Urutan dapat diatur fleksibel"
        />
        <StatCard
          label="Status Review Course"
          onClick={() => setActiveTab('review')}
          value={COURSE_REVIEW_LABELS[course.review_status || 'published'] || course.review_status}
          icon={<Clock className="size-5" />}
          tone={course.review_status === 'published' ? 'tertiary' : 'warning'}
          subtext={course.enrollment_scope === 'specific' ? `Target: Specific (${targetStudentNpks.length} student)` : 'Target: All Student Aktif'}
        />
      </section>

      {/* Filter & Navigasi Workspace Course (Search + Dropdown) */}
      <ListFilterBar
        search={contentSearch}
        onSearch={setContentSearch}
        placeholder="Cari nama sesi, judul materi, atau tipe konten..."
        filter={['sessions', 'enrollment', 'review'].includes(activeTab) ? activeTab : 'sessions'}
        onFilter={setActiveTab}
        label="Pilih bagian workspace course"
        options={[
          { value: 'sessions', label: `Sesi, Materi & Post Test (${sessions.length} sesi)` },
          {
            value: 'enrollment',
            label: `Target Peserta (${enrollmentScope === 'specific' ? `Specific (${targetStudentNpks.length})` : 'All Student'})`
          },
          {
            value: 'review',
            label: `Review & Publikasi (${COURSE_REVIEW_LABELS[course.review_status || 'published'] || course.review_status})`
          }
        ]}
      />

      {/* TAB 4: Panel Review & Publikasi Course */}
      {activeTab === 'review' && (
      <Card
        id="course-review-bar"
        title="Review & Publikasi Course"
        subtitle="Review dilakukan pada level Course (info, seluruh sesi, konten materi, dan Post Test)."
        actions={
          <StatusBadge
            status={course.review_status === 'published' ? 'published' : course.review_status === 'revision_requested' ? 'rejected' : 'pending_review'}
            label={COURSE_REVIEW_LABELS[course.review_status || 'published'] || course.review_status}
            dot
          />
        }
      >
        <div className="space-y-4">
          {course.reviewer_comment && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <strong>Catatan Reviewer:</strong> {course.reviewer_comment}
            </div>
          )}
          {course.admin_comment && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
              <strong>Catatan Admin:</strong> {course.admin_comment}
            </div>
          )}

          {(course.review_status || 'draft') !== 'published' && (
            <div className="rounded-lg border border-outline/60 bg-surface-low/50 px-3.5 py-2.5 text-xs text-muted dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
              {course.review_status === 'approved'
                ? 'Course sudah disetujui Reviewer dan siap dipublikasikan ke Student.'
                : course.review_status === 'pending_review'
                  ? 'Course sedang ditinjau oleh Reviewer (materi, soal, quiz, dan post test). Publikasi terbuka setelah Reviewer menyetujui.'
                  : 'Lengkapi materi, soal, quiz, dan post test terlebih dahulu, lalu kirim ke Reviewer untuk mendapatkan izin publikasi.'}
            </div>
          )}

          {canPublishMaterial && (course.review_status || 'draft') === 'approved' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="success"
                size="sm"
                disabled={busy}
                icon={<CheckCircle2 className="size-3.5" />}
                onClick={publishEntireCourse}
              >
                Terbitkan Course ke Student
              </Button>
            </div>
          )}

          {(canSendToReviewer || hasPermission(user, 'courses.create')) && !['published', 'approved'].includes(course.review_status || 'draft') && (
            <form onSubmit={sendCourseToReviewer} className="grid gap-3 border-t border-outline/40 pt-3 md:grid-cols-3 dark:border-slate-800">
              <SearchableSelect
                title="Pilih Reviewer Course"
                value={selectedReviewerEmail}
                onChange={(e) => setSelectedReviewerEmail(e.target.value)}
                placeholder="Pilih Reviewer aktif..."
                options={reviewers.map((r) => ({ value: r.email, label: `${r.fullname} (${r.email})` }))}
                className={INPUT_CLASS}
              />
              <input
                type="text"
                value={adminReviewComment}
                onChange={(e) => setAdminReviewComment(e.target.value)}
                placeholder="Catatan untuk reviewer (opsional)"
                className={INPUT_CLASS}
              />
              <Button type="submit" variant="indigo" size="sm" disabled={busy || !selectedReviewerEmail} icon={<Send className="size-3.5" />}>
                Minta Persetujuan Reviewer
              </Button>
            </form>
          )}
        </div>
      </Card>
      )}

      {/* TAB 3: Pengaturan Target Enrollment Student (All / Specific) */}
      {activeTab === 'enrollment' && (
      <Card
        title="Target Enrollment Student"
        subtitle="Atur apakah course diikuti semua student aktif (All) atau hanya student tertentu (Specific)."
        actions={
          <Button type="button" size="sm" variant="secondary" disabled={busy} icon={<Save className="size-3.5" />} onClick={saveEnrollmentTarget}>
            Simpan Target Enrollment
          </Button>
        }
      >
        <TargetStudentSelector
          scope={enrollmentScope}
          onScopeChange={setEnrollmentScope}
          selectedNpks={targetStudentNpks}
          onSelectedNpksChange={setTargetStudentNpks}
          storageKey={`dls_draft_course_target_${publicId || legacyId}`}
          disabled={busy}
        />
      </Card>
      )}

      {/* TAB 1: Daftar Sesi & Materi (Index Bersih) */}
      {(activeTab === 'sessions' || !['enrollment', 'review'].includes(activeTab)) && (
      <section id="course-sessions" className="space-y-4 scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
              Struktur Pembelajaran
            </p>
            <h2 className="mt-1 text-xl font-bold text-on-surface">Sesi &amp; Materi Course</h2>
            <p className="mt-1 text-sm text-muted">
              Kelola daftar sesi, tambah konten per sesi, dan atur urutan materi secara fleksibel.
            </p>
          </div>
          {canManageSessions && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={<Plus className="size-4" />}
              onClick={() => setShowAddSessionModal(true)}
            >
              Tambah Sesi Baru
            </Button>
          )}
        </div>

        {visibleSessions.length ? (
          <div className="space-y-5">
            {sessionPage.pagedItems.map((session, index) => {
              const visibleMaterials = session.materials.filter((material) =>
                `${material.title} ${material.material_type} ${material.content || ''}`
                  .toLowerCase()
                  .includes(contentSearch.trim().toLowerCase())
              );
              const visibleSubmissions = (submissionsBySession[session.session_id] || []).filter(
                (item) =>
                  (submissionStatus === 'all' || item.status === submissionStatus) &&
                  `${item.title} ${item.material_type} ${item.submitter_name} ${item.status}`
                    .toLowerCase()
                    .includes(contentSearch.trim().toLowerCase())
              );

              const sessionCat = session.session_category || 'modul';
              const isPretest = sessionCat === 'pretest';
              const isPosttest = sessionCat === 'posttest';
              const isEvalSession = isPretest || isPosttest;
              const modQuiz = moduleQuizzes[String(session.session_id)];
              const modQuizCount = (modQuiz?.questions || []).length;
              const postTestCount = (postTest.questions || []).length;

              return (
                <article
                  key={session.session_id}
                  className="dls-card-surface overflow-hidden rounded-xl"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline/40 bg-surface-low/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/60">
                    <div className="flex items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-sm font-bold text-primary dark:bg-red-950/50 dark:text-red-300">
                        {String((sessionPage.page - 1) * sessionPage.pageSize + index + 1).padStart(
                          2,
                          '0'
                        )}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-on-surface">{session.title}</h3>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                              isPretest
                                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                                : isPosttest
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                                  : 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200'
                            }`}
                          >
                            {isPretest ? 'Pretest' : isPosttest ? 'Posttest' : 'Modul'}
                          </span>
                        </div>
                        <p className="text-xs text-muted">
                          {isPretest
                            ? `${modQuizCount} soal Pretest`
                            : isPosttest
                              ? `${postTestCount} soal Post Test (terhubung ke tab Post Test)`
                              : `${visibleMaterials.length} konten materi${modQuizCount ? ` · ${modQuizCount} soal Quiz Modul` : ''}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(canSubmitMaterial || canManageSessions) && (
                        isPretest ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            icon={<ClipboardCheck className="size-3.5" />}
                            onClick={() => openModuleQuizModal(session)}
                          >
                            {modQuizCount ? `Kelola Soal Pretest (${modQuizCount})` : '+ Tambah Soal Pretest'}
                          </Button>
                        ) : isPosttest ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            icon={<ClipboardCheck className="size-3.5" />}
                            onClick={() => document.getElementById('course-post-test')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                          >
                            {postTestCount ? `Kelola Post Test (${postTestCount} soal)` : 'Atur Soal Post Test'}
                          </Button>
                        ) : (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              icon={<ClipboardCheck className="size-3.5" />}
                              onClick={() => openModuleQuizModal(session)}
                            >
                              {modQuiz ? `Quiz Modul (${modQuizCount} soal)` : '+ Quiz Modul'}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              icon={<Plus className="size-3.5" />}
                              onClick={() => setSubmitModalSession(session)}
                            >
                              Tambah Konten
                            </Button>
                          </>
                        )
                      )}
                    </div>
                  </div>

                  {/* Isi Sesi: Evaluasi (Pretest/Posttest) atau Konten Materi (Modul) */}
                  {isEvalSession ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm">
                      {isPretest ? (
                        <p className="text-xs text-muted">
                          {modQuizCount
                            ? `Pretest aktif dengan ${modQuizCount} soal (KKM ${modQuiz?.passing_score ?? 75}).`
                            : 'Belum ada soal Pretest. Klik "Tambah Soal Pretest" untuk membuat evaluasi awal.'}
                        </p>
                      ) : (
                        <p className="text-xs text-muted">
                          {postTestCount
                            ? `Terhubung dengan Post Test Course (${postTestCount} soal · KKM ${postTest.passingScore ?? 75}).`
                            : 'Post Test belum diatur. Klik "Atur Soal Post Test" untuk menambahkan soal evaluasi akhir.'}
                        </p>
                      )}
                    </div>
                  ) : (
                  <div className="divide-y divide-outline/30 dark:divide-slate-800">
                    {visibleMaterials.map((material, matIdx) => {
                      const sessionNo = (sessionPage.page - 1) * sessionPage.pageSize + index + 1;
                      return (
                      <MaterialRow
                        key={material.material_id}
                        material={material}
                        courseTitle={detail?.course?.title}
                        sessionTitle={session.title}
                        sessionNumber={sessionNo}
                        materialNumber={matIdx + 1}
                        totalMaterials={session.materials.length}
                        canReorder={!contentSearch && (canManageSessions || canSubmitMaterial)}
                        onMoveUp={() => moveMaterial(session, matIdx, -1)}
                        onMoveDown={() => moveMaterial(session, matIdx, 1)}
                        onDragStart={() => setDragMaterial({ sessionId: session.session_id, materialId: material.material_id })}
                        onDropOn={() => {
                          if (!dragMaterial || dragMaterial.sessionId !== session.session_id || dragMaterial.materialId === material.material_id) return;
                          const mats = [...session.materials];
                          const fromIdx = mats.findIndex((m) => m.material_id === dragMaterial.material_id);
                          const toIdx = mats.findIndex((m) => m.material_id === material.material_id);
                          if (fromIdx < 0 || toIdx < 0) return;
                          const [moved] = mats.splice(fromIdx, 1);
                          mats.splice(toIdx, 0, moved);
                          setDragMaterial(null);
                          reorderSessionMaterials(session.session_id, mats.map((m) => m.material_id));
                        }}
                        onDetail={(mat) =>
                          setSelectedDetailMaterial({
                            ...mat,
                            course_title: detail?.course?.title,
                            session_title: session.title,
                            session_number: sessionNo,
                            material_number: matIdx + 1
                          })
                        }
                        onEdit={(mat) =>
                          setEditingSubmission({
                            ...mat,
                            directCourseMaterial: true
                          })
                        }
                        onDelete={deleteFinalMaterial}
                        canEdit={canManageSessions || canSubmitMaterial}
                        canDelete={canDeleteAny || canManageSessions}
                      />
                    );
                    })}
                    {!visibleMaterials.length && (
                      <p className="px-5 py-4 text-sm text-muted">
                        {contentSearch
                          ? 'Tidak ada materi yang cocok dengan kata kunci pencarian.'
                          : 'Belum ada konten materi pada modul ini. Klik "Tambah Konten" untuk menambahkan.'}
                      </p>
                    )}
                  </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <Card className="border-dashed text-center">
            <div className="mx-auto flex max-w-md flex-col items-center py-8">
              <CalendarDays className="mb-3 size-10 text-muted/60" />
              <h3 className="font-bold text-on-surface">
                {sessions.length ? 'Tidak ada sesi atau materi yang cocok' : 'Belum ada sesi'}
              </h3>
              <p className="mt-1 text-sm text-muted">
                {sessions.length
                  ? 'Ubah kata kunci pencarian untuk melihat sesi lainnya.'
                  : 'Tambahkan sesi pertama untuk mulai menyusun konten materi pada course ini.'}
              </p>
            </div>
          </Card>
        )}

        <Card noPadding className="overflow-hidden">
          <Pagination
            {...sessionPage}
            onPageChange={sessionPage.setPage}
            onPageSizeChange={sessionPage.setPageSize}
            pageSizes={[5, 10, 20, 50]}
          />
        </Card>
      </section>
      )}

      {/* Pengelolaan Post Test (Tahap Akhir Course) — tergabung di tab Sesi & Materi */}
      {(activeTab === 'sessions' || !['enrollment', 'review'].includes(activeTab)) && (
      <section id="course-post-test" className="scroll-mt-20">
        <Card
          title="Post Test (Tahap Akhir Course)"
          subtitle="Post Test menjadi tahap akhir penilaian student setelah menyelesaikan seluruh materi sesi (tidak ada Final Assessment terpisah)."
          actions={
            <Button type="button" size="sm" variant="primary" disabled={busy} loading={busy} icon={<Save className="size-3.5" />} onClick={savePostTest}>
              Simpan Post Test
            </Button>
          }
        >
          <PostTestEditor value={postTest} onChange={setPostTest} disabled={busy} />
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-outline/40 pt-4 dark:border-slate-800">
            <p className="text-xs text-muted">
              {hasExistingQuiz
                ? `Post Test tersimpan (${(postTest.questions || []).length} soal). Klik Simpan Post Test setelah mengubah soal.`
                : 'Klik "Simpan Post Test" agar soal tersimpan ke database dan muncul di Portal Reviewer.'}
            </p>
            <Button type="button" size="sm" variant="primary" disabled={busy} loading={busy} icon={<Save className="size-3.5" />} onClick={savePostTest}>
              Simpan Post Test
            </Button>
          </div>
        </Card>
      </section>
      )}

      {/* Modal Tambah Sesi Baru */}
      <Modal
        isOpen={showAddSessionModal}
        onClose={() => setShowAddSessionModal(false)}
        title="Tambah Sesi Baru"
        subtitle="Pilih kategori sesi (Pre-test atau Modul) dan lengkapi judul pertemuan. Post Test dikelola terpisah pada bagian Post Test (Tahap Akhir Course)."
        maxWidth="2xl"
      >
        <form onSubmit={addSession} className="space-y-5">
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
              1. Kategori Sesi *
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  id: 'pretest',
                  label: 'Pre-test',
                  desc: 'Evaluasi awal sebelum materi modul dimulai.',
                  Icon: ClipboardCheck
                },
                {
                  id: 'modul',
                  label: 'Modul',
                  desc: 'Sesi pembelajaran inti berisi materi & quiz modul.',
                  Icon: Layers
                }
              ].map((cat) => {
                const active = newSessionCategory === cat.id;
                const Icon = cat.Icon;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setNewSessionCategory(cat.id)}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                      active
                        ? 'border-primary bg-primary/[0.06] shadow-xs ring-2 ring-primary/20 dark:bg-red-950/30'
                        : 'border-outline/70 bg-surface-lowest hover:border-primary/40 hover:bg-surface-low/60 dark:border-slate-700 dark:bg-slate-900'
                    }`}
                  >
                    <span
                      className={`grid size-9 shrink-0 place-items-center rounded-lg ${
                        active ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-slate-800'
                      }`}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-on-surface">{cat.label}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted">{cat.desc}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="new-session-title" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">
              2. Judul Sesi *
            </label>
            <input
              id="new-session-title"
              name="title"
              required
              maxLength="200"
              autoFocus
              placeholder={
                newSessionCategory === 'pretest'
                  ? 'Contoh: Pretest Pemahaman Awal K3'
                  : newSessionCategory === 'posttest'
                    ? 'Contoh: Posttest Evaluasi Akhir'
                    : 'Contoh: Modul 1: Pengenalan Keselamatan Kerja'
              }
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-slate-800">
            <Button type="button" variant="ghost" onClick={() => setShowAddSessionModal(false)}>
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={busy}
              loading={busy}
              icon={<Plus className="size-4" />}
            >
              Tambah Sesi
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Quiz per Module / Sesi */}
      <Modal
        isOpen={Boolean(moduleQuizModalSession)}
        onClose={() => setModuleQuizModalSession(null)}
        title={moduleQuizModalSession ? `Quiz Modul: ${moduleQuizModalSession.title}` : 'Quiz Modul'}
        subtitle="Kelola soal latihan atau evaluasi khusus untuk modul/sesi ini."
        maxWidth="4xl"
      >
        <div className="space-y-4">
          <PostTestEditor
            value={moduleQuizDraft}
            onChange={setModuleQuizDraft}
            disabled={busy}
            modeLabel="Quiz Modul"
          />
          <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-slate-800">
            <Button type="button" variant="ghost" onClick={() => setModuleQuizModalSession(null)}>
              Tutup
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={busy}
              loading={busy}
              icon={<Save className="size-4" />}
              onClick={saveModuleQuiz}
            >
              Simpan Quiz Modul
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Tambah Konten ke Sesi */}
      {submitModalSession && (
        <SubmitMaterialModal
          initialCourseId={detail?.course?.course_id || id}
          initialSessionId={String(submitModalSession.session_id)}
          initialCourseTitle={detail?.course?.title || ''}
          initialSessionTitle={submitModalSession.title || ''}
          directCourseMode={true}
          onClose={() => setSubmitModalSession(null)}
          onSuccess={() => {
            load();
          }}
        />
      )}

      {/* Modal Edit Pengajuan */}
      {editingSubmission && (
        <EditMaterialModal
          submission={editingSubmission}
          onClose={() => setEditingSubmission(null)}
          onSuccess={(msg) => {
            setNotice(msg);
            setEditingSubmission(null);
            load();
          }}
        />
      )}

      {/* Modal Detail Materi Terbit */}
      {selectedDetailMaterial && (
        <FinalMaterialDetailModal
          material={selectedDetailMaterial}
          onClose={() => setSelectedDetailMaterial(null)}
          onDelete={deleteFinalMaterial}
          canDelete={canDeleteAny}
        />
      )}

      {/* Modal Penolakan Admin */}
      <Modal
        isOpen={Boolean(rejectingSubmission)}
        onClose={() => setRejectingSubmission(null)}
        title="Tolak Materi & Minta Perbaikan"
        subtitle={
          rejectingSubmission
            ? `Kembalikan "${rejectingSubmission.title}" ke pengaju dengan catatan revisi.`
            : undefined
        }
        maxWidth="lg"
      >
        <form onSubmit={handleAdminReject} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
              Alasan Penolakan / Catatan Perbaikan *
            </label>
            <textarea
              required
              rows={3}
              value={rejectComment}
              onChange={(e) => setRejectComment(e.target.value)}
              placeholder="Tuliskan bagian yang perlu dilengkapi atau diperbaiki trainer..."
              className="w-full rounded-md border border-outline bg-surface-lowest p-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setRejectingSubmission(null)}>
              Batal
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={busy}
              disabled={busy || rejectComment.trim().length < 3}
            >
              Tolak &amp; Kembalikan
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function MaterialRow({
  material,
  courseTitle,
  sessionTitle,
  sessionNumber,
  materialNumber,
  totalMaterials,
  canReorder,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDropOn,
  onDetail,
  onEdit,
  onDelete,
  canEdit,
  canDelete
}) {
  const video = material.material_type === 'video' ? youtubeEmbed(material.content) : null;
  const url = material.fileUrl
    ? `${API_BASE}${material.fileUrl}`
    : material.material_type === 'link'
      ? material.content
      : '';
  const IconComp = TYPE_ICON[material.material_type] || FileText;

  return (
    <div
      draggable={canReorder}
      onDragStart={onDragStart}
      onDragOver={(e) => {
        if (canReorder) e.preventDefault();
      }}
      onDrop={onDropOn}
      className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {canReorder && (
          <div className="flex flex-col items-center gap-0.5 pt-0.5 text-muted">
            <GripVertical className="size-4 cursor-grab opacity-60" title="Seret untuk ubah urutan" />
            <button
              type="button"
              disabled={materialNumber <= 1}
              onClick={onMoveUp}
              title="Naikkan urutan"
              className="grid size-5 cursor-pointer place-items-center rounded hover:bg-surface-container disabled:opacity-30"
            >
              <ArrowUp className="size-3" />
            </button>
            <button
              type="button"
              disabled={materialNumber >= totalMaterials}
              onClick={onMoveDown}
              title="Turunkan urutan"
              className="grid size-5 cursor-pointer place-items-center rounded hover:bg-surface-container disabled:opacity-30"
            >
              <ArrowDown className="size-3" />
            </button>
          </div>
        )}
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-outline/40 bg-surface-low text-secondary dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <IconComp className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-muted">
            {courseTitle} › Sesi {sessionNumber}: {sessionTitle} › Materi {materialNumber}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <p className="font-semibold text-on-surface">{material.title}</p>
            <span className="rounded-md bg-surface-low px-2 py-0.5 text-[11px] font-semibold uppercase text-muted dark:bg-slate-800 dark:text-slate-300">
              {material.material_type}
            </span>
            <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
              {Number(material.min_read_minutes ?? 1) > 0
                ? `${Number(material.min_read_minutes ?? 1)} menit baca`
                : 'Tanpa timer'}
            </span>
          </div>

          {material.material_type === 'text' && material.content && (
            <div
              className="prose prose-sm prose-slate mt-2 line-clamp-2 max-w-none text-xs text-muted dark:prose-invert"
              dangerouslySetInnerHTML={{ __html: material.content }}
            />
          )}

          {video && (
            <div className="mt-3 aspect-video max-w-xl overflow-hidden rounded-xl bg-black">
              <iframe src={video} title={material.title} className="size-full" allowFullScreen />
            </div>
          )}

          {material.material_type === 'video' && !video && (
            <p className="mt-1 text-xs text-muted">Video diunggah sebagai berkas lokal.</p>
          )}
        </div>
      </div>

      <div className="grid w-full max-w-[220px] shrink-0 grid-cols-2 gap-1.5 pt-1 sm:pt-0">
        <Button
          size="xs"
          variant="info"
          icon={<Eye className="size-3.5" />}
          onClick={() => onDetail(material)}
          className="w-full justify-center"
        >
          Detail
        </Button>

        {url && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-7 w-full items-center justify-center gap-1 rounded-md bg-indigo-600 px-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            Buka
            <ExternalLink className="size-3" />
          </a>
        )}

        {canEdit && (
          <Button
            size="xs"
            variant="secondary"
            icon={<Edit3 className="size-3.5" />}
            onClick={() => onEdit(material)}
            className="w-full justify-center"
          >
            Edit
          </Button>
        )}

        {canDelete && (
          <Button
            size="xs"
            variant="danger"
            onClick={() => onDelete(material)}
            icon={<Trash2 className="size-3.5" />}
            title="Hapus konten ini"
            aria-label={`Hapus materi ${material.title}`}
            className="w-full justify-center"
          >
            Hapus
          </Button>
        )}
      </div>
    </div>
  );
}

function SubmissionRow({
  item,
  currentUser,
  isAdmin,
  canSendToReviewer,
  canPublishMaterial,
  busy,
  onFile,
  onSendReview,
  onPublish,
  onEdit,
  onReject
}) {
  const allowSendReview = canSendToReviewer ?? isAdmin;
  const allowPublish = canPublishMaterial ?? isAdmin;
  const previewText =
    item.material_type === 'text'
      ? item.content
      : item.material_type === 'video' || item.material_type === 'link'
        ? item.content
        : '';
  const isSubmitter = item.submitted_by === currentUser?.npk;
  const canTeacherEdit = !allowSendReview && isSubmitter && item.status === 'rejected';
  const canAdminEdit = allowSendReview && (item.status === 'pending_admin' || item.status === 'rejected');
  const canEdit = canAdminEdit || canTeacherEdit;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-outline/50 bg-surface-lowest p-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900/70">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-on-surface">{item.title}</p>
          <StatusBadge status={item.status} label={STATUS_LABEL[item.status] || item.status} dot />
        </div>

        <p className="mt-1 text-xs text-muted">
          {item.material_type} · diajukan {item.submitter_name}
          {item.reviewer_name ? ` · reviewer ${item.reviewer_name}` : ''}
        </p>

        {previewText &&
          (item.material_type === 'text' ? (
            <div
              className="mt-2 line-clamp-3 text-sm text-muted [&_*]:inline"
              dangerouslySetInnerHTML={{ __html: previewText }}
            />
          ) : (
            <p className="mt-2 line-clamp-3 text-sm text-muted">{previewText}</p>
          ))}

        {item.admin_comment && (
          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="font-bold">Catatan Admin: </span>
            {item.admin_comment}
          </div>
        )}

        {item.reviewer_comment && (
          <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            <span className="font-bold">Catatan Reviewer: </span>
            {item.reviewer_comment}
          </div>
        )}

        {!allowSendReview && item.status === 'pending_admin' && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <Lock className="size-3.5" />
            Terkunci: Menunggu persetujuan Admin sebelum materi dapat diedit kembali.
          </p>
        )}

        {item.status === 'pending_review' && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
            <Lock className="size-3.5" />
            Terkunci: Sedang ditinjau oleh Reviewer.
          </p>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <div className="grid w-full max-w-[230px] grid-cols-2 gap-1.5">
          {item.original_file_name && (
            <Button
              size="xs"
              variant="info"
              icon={<Eye className="size-3.5" />}
              onClick={() => onFile(item.submission_id)}
              className="w-full justify-center"
            >
              Pratinjau
            </Button>
          )}

          {canEdit && (
            <Button
              size="xs"
              variant={item.status === 'rejected' ? 'warning' : 'indigo'}
              onClick={() => onEdit(item)}
              className="w-full justify-center"
            >
              {item.status === 'rejected' ? 'Perbaiki' : 'Edit Materi'}
            </Button>
          )}

          {allowSendReview && item.status === 'pending_admin' && (
            <Button
              size="xs"
              variant="danger"
              onClick={() => onReject(item)}
              className="w-full justify-center"
            >
              Tolak
            </Button>
          )}
        </div>

        {allowSendReview && item.status === 'pending_admin' && (
          <form
            onSubmit={(event) => onSendReview(event, item.submission_id)}
            className="flex min-w-0 flex-col gap-2 rounded-lg border border-outline/50 bg-surface-low/80 p-1.5 sm:flex-row dark:border-slate-700 dark:bg-slate-800/70"
          >
            <input
              type="email"
              name="reviewerEmail"
              autoComplete="email"
              required
              maxLength="254"
              placeholder="Email reviewer"
              aria-label={`Email reviewer untuk ${item.title}`}
              className="h-8 min-w-0 rounded-md border border-outline bg-surface-lowest px-2.5 text-xs text-on-surface outline-none focus:border-primary sm:w-44 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <Button
              type="submit"
              size="xs"
              variant="secondary"
              disabled={busy}
              icon={<Send className="size-3" />}
            >
              Kirim Review
            </Button>
          </form>
        )}

        {allowPublish && item.status === 'approved' && (
          <Button
            size="xs"
            variant="primary"
            disabled={busy}
            loading={busy}
            icon={<Upload className="size-3.5" />}
            onClick={() => onPublish(item.submission_id)}
          >
            Terbitkan ke Student
          </Button>
        )}
      </div>
    </div>
  );
}
