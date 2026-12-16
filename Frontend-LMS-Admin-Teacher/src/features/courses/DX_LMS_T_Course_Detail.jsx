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
  EyeOff,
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
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import ListFilterBar from '../../components/ListFilterBar';
import Pagination, { usePagination } from '../../components/Pagination';
import ListSkeleton from '../../components/ListSkeleton';
import StatCard from '../../components/StatCard';
import Card from '../../components/Card';
import Button from '../../components/Button';
import SearchableSelect from '../../components/SearchableSelect';
import SearchInput from '../../components/SearchInput';
import StatusBadge from '../../components/StatusBadge';
import Modal from '../../components/Modal';
import ProgressiveImage from '../../components/ProgressiveImage';
import EditMaterialModal from '../materials/EditMaterialModal';
import SubmitMaterialModal from '../materials/SubmitMaterialModal';
import FinalMaterialDetailModal from '../materials/FinalMaterialDetailModal';
import TargetStudentSelector from './TargetStudentSelector';
import PostTestEditor, { emptyPostTestQuestion } from '../quizzes/PostTestEditor';
import showAlert from '../../utils/alert';
import { compressImageToWebP } from '../../utils/compress-forum-image';
import { hasPermission } from '../../utils/access-control';
import { useQueryParamState } from '../../utils/useQueryParamState';
import { useListTransition } from '../../hooks/useListTransition';
import {
  getCourseCategoryLabel,
  getCourseReviewBadgeStatus,
  getCourseReviewLabel,
  getCourseReviewStatus
} from '../../utils/course-status';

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
  const id = publicId || legacyId;
  const navigate = useNavigate();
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
    maxTabViolations: 3,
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
  const [newSessionStatus, setNewSessionStatus] = useState('active');
  const [moduleQuizzes, setModuleQuizzes] = useState({});
  const [moduleQuizModalSession, setModuleQuizModalSession] = useState(null);
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [emailCheckReport, setEmailCheckReport] = useState(null);
  const [participantsState, setParticipantsState] = useState({
    summary: { total: 0, in_progress: 0, completed: 0, not_started: 0 },
    participants: []
  });
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const [participantStatusFilter, setParticipantStatusFilter] = useState('all');
  const [participantSearch, setParticipantSearch] = useState('');
  const [moduleQuizDraft, setModuleQuizDraft] = useState({
    title: 'Quiz Modul',
    description: '',
    passingScore: 75,
    maxTabViolations: 3,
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

  async function toggleSessionStatus(session) {
    const nextStatus = session.status === 'draft' ? 'active' : 'draft';
    setBusy(true);
    setError('');
    try {
      const res = await api(`/courses/sessions/${session.session_id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus })
      });
      showAlert.success(
        nextStatus === 'draft' ? 'Sesi Diubah ke Draft' : 'Sesi Diaktifkan',
        res?.reviewReset
          ? `Sesi "${session.title}" kini berstatus ${nextStatus === 'draft' ? 'Draft' : 'Aktif'}. Karena ada perubahan oleh Teacher, status course dikembalikan ke Draft dan wajib dikirim ulang ke Reviewer.`
          : nextStatus === 'draft'
            ? `Sesi "${session.title}" berstatus Draft dan tidak akan muncul di Reviewer maupun Student.`
            : `Sesi "${session.title}" kini berstatus Aktif dan akan tampil saat diajukan ke Reviewer.`
      );
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Mengubah Status Sesi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function loadParticipants() {
    setParticipantsLoading(true);
    try {
      const res = await api(`/courses/${id}/participants`);
      setParticipantsState({
        summary: res?.summary || { total: 0, in_progress: 0, completed: 0, not_started: 0 },
        participants: Array.isArray(res?.participants) ? res.participants : []
      });
    } catch {
      // Abaikan jika gagal memuat peserta sementara
    } finally {
      setParticipantsLoading(false);
    }
  }

  async function load() {
    try {
      const response = await api(`/courses/${id}/detail`);
      setDetail(response);
      setEnrollmentScope(response.course?.enrollment_scope || 'all');
      setTargetStudentNpks((response.targetStudents || []).map((s) => s.npk));
      setModuleQuizzes(response.moduleQuizzes || {});
      loadParticipants();
      if (response.quiz) {
        setHasExistingQuiz(true);
        setPostTest({
          title: response.quiz.title || 'Post Test Evaluasi Akhir',
          description: response.quiz.description || '',
          passingScore: Number(response.quiz.passing_score ?? 75),
          maxTabViolations: Number(response.quiz.max_tab_violations ?? 3),
          status: response.quiz.status || 'published',
          questions: (response.quiz.questions || []).length
            ? response.quiz.questions.map((q) => ({
                questionType: q.question_type || 'pg',
                text: q.text || '',
                imagePath: q.image_path || null,
                options: Array.isArray(q.options) ? q.options : [],
                correctOption: Number(q.correct_option ?? 0),
                answerKey: q.answer_key || null,
                points: Number(q.points ?? 10)
              }))
            : []
        });
      } else {
        setHasExistingQuiz(false);
      }
      if (canSendToReviewer || hasPermission(user, 'courses.create')) {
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
            answerKey: null,
            points: Number(q.points ?? 10)
          };
        }
        return {
          questionType: qType,
          text,
          imagePath: q.imagePath || null,
          options: [],
          correctOption: 0,
          answerKey: String(q.answerKey || '').trim() || null,
          points: Number(q.points ?? 10)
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
    const totalPoints = Math.round(validQuestions.reduce((acc, q) => acc + Number(q.points || 0), 0) * 100) / 100;
    if (Math.abs(totalPoints - 100) > 0.01) {
      showAlert.warning(
        'Total Skor Post Test Harus Tepat 100',
        `Total bobot skor soal Post Test saat ini ${totalPoints}. Seluruh soal wajib berjumlah tepat 100 poin (misalnya 2 soal masing-masing 50 poin) sebelum disimpan.`
      );
      return;
    }
    const maxViol = Number(postTest.maxTabViolations ?? 3);
    if (!Number.isInteger(maxViol) || maxViol < 0 || maxViol > 20) {
      showAlert.warning('Batas Peringatan Tidak Valid', 'Maksimal peringatan pelanggaran Post Test harus bilangan bulat 0 sampai 20.');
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
          maxTabViolations: maxViol,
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
        maxTabViolations: Number(existing.max_tab_violations ?? 3),
        status: existing.status || 'published',
        questions: (existing.questions || []).map((q) => ({
          questionType: q.question_type || 'pg',
          text: q.text || '',
          imagePath: q.image_path || null,
          options: Array.isArray(q.options) ? q.options : [],
          correctOption: Number(q.correct_option ?? 0),
          answerKey: q.answer_key || null,
          points: Number(q.points ?? 10)
        }))
      });
    } else {
      setModuleQuizDraft({
        title: `Quiz ${session.title}`,
        description: '',
        passingScore: 75,
        maxTabViolations: 3,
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
    const totalPoints = Math.round(validQuestions.reduce((acc, q) => acc + Number(q.points || 0), 0) * 100) / 100;
    const quizKindLabel =
      String(moduleQuizModalSession.session_category || '').toLowerCase() === 'pretest' ? 'Pretest' : 'Quiz Modul';
    if (Math.abs(totalPoints - 100) > 0.01) {
      showAlert.warning(
        `Total Skor ${quizKindLabel} Harus Tepat 100`,
        `Total bobot skor soal ${quizKindLabel} saat ini ${totalPoints}. Seluruh soal wajib berjumlah tepat 100 poin (misalnya 2 soal masing-masing 50 poin) sebelum disimpan.`
      );
      return;
    }
    const maxViol = Number(moduleQuizDraft.maxTabViolations ?? 3);
    if (!Number.isInteger(maxViol) || maxViol < 0 || maxViol > 20) {
      showAlert.warning('Batas Peringatan Tidak Valid', `Maksimal peringatan pelanggaran ${quizKindLabel} harus bilangan bulat 0 sampai 20.`);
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
          maxTabViolations: maxViol,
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

  const contentCompleteness = useMemo(() => {
    const hasTeacher = Boolean(String(detail?.course?.assigned_trainer_npk || '').trim());
    const activeSessions = (detail?.sessions || []).filter((s) => (s.status || 'active') === 'active');
    const modQuizzes = detail?.moduleQuizzes || {};
    const hasPretest = activeSessions.some((s) => {
      if (String(s.session_category || '').toLowerCase() !== 'pretest') return false;
      const qz = modQuizzes[String(s.session_id)];
      return (qz?.questions || []).length > 0;
    });
    const hasModuleMaterial = activeSessions.some(
      (s) => String(s.session_category || 'modul').toLowerCase() === 'modul' && (s.materials || []).length > 0
    );
    const hasPostTest = (detail?.quiz?.questions || []).length > 0;

    // Validasi total skor tepat 100 pada setiap Pretest, Quiz Modul (yang terisi), dan Post Test
    const invalidScoreQuizzes = [];
    for (const s of activeSessions) {
      const qz = modQuizzes[String(s.session_id)];
      if (qz && (qz.questions || []).length > 0) {
        const sumPts = Math.round((qz.questions || []).reduce((acc, q) => acc + Number(q.points ?? 0), 0) * 100) / 100;
        if (Math.abs(sumPts - 100) > 0.01) {
          const kindLabel = String(s.session_category || '').toLowerCase() === 'pretest' ? 'Pretest' : 'Quiz Modul';
          invalidScoreQuizzes.push(`${kindLabel} "${s.title}" (saat ini ${sumPts}/100)`);
        }
      }
    }
    if (hasPostTest) {
      const ptPts = Math.round((detail.quiz.questions || []).reduce((acc, q) => acc + Number(q.points ?? 0), 0) * 100) / 100;
      if (Math.abs(ptPts - 100) > 0.01) {
        invalidScoreQuizzes.push(`Post Test (saat ini ${ptPts}/100)`);
      }
    }
    const scoresExact100 = hasPretest && hasPostTest && invalidScoreQuizzes.length === 0;

    const missing = [];
    if (!hasTeacher) missing.push('Teacher Penanggung Jawab (pilih Teacher pengampu course terlebih dahulu)');
    if (!hasPretest) missing.push('Pretest (minimal 1 sesi Pretest berstatus Aktif beserta minimal 1 soal)');
    if (!hasModuleMaterial) missing.push('Modul / Materi (minimal 1 sesi Modul berstatus Aktif beserta minimal 1 konten materi)');
    if (!hasPostTest) missing.push('Post Test (minimal 1 soal Post Test)');
    if (invalidScoreQuizzes.length > 0) {
      missing.push(`Total skor soal wajib tepat 100 pada: ${invalidScoreQuizzes.join(', ')}`);
    }
    return {
      hasTeacher,
      hasPretest,
      hasModuleMaterial,
      hasPostTest,
      scoresExact100,
      isComplete: missing.length === 0,
      missing
    };
  }, [detail]);

  async function submitCourseForReview() {
    if (!contentCompleteness.isComplete) {
      showAlert.warning(
        'Konten Course Belum Lengkap',
        `Wajib melengkapi seluruh komponen berikut sebelum mengirim ke Reviewer:\n• ${contentCompleteness.missing.join('\n• ')}`
      );
      return;
    }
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
    if (!contentCompleteness.isComplete) {
      showAlert.warning(
        'Konten Course Belum Lengkap',
        `Wajib melengkapi seluruh komponen berikut sebelum mengirim ke Reviewer:\n• ${contentCompleteness.missing.join('\n• ')}`
      );
      return;
    }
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
      const delivery = res.emailDelivery || {};
      if (res.emailSent) {
        showAlert.success(
          'Undangan Email Reviewer Terkirim',
          `Course dikirim ke ${res.reviewer_name} (${res.reviewer_email || selectedReviewerEmail}). Server SMTP menerima email${delivery.messageId ? ` (Message-ID: ${delivery.messageId})` : ''}.`
        );
      } else {
        showAlert.warning(
          'Course Masuk Antrean, Email Tidak Terkirim',
          `Course sudah masuk ke antrean portal Reviewer (${res.reviewer_name}), tetapi pengiriman email ke ${res.reviewer_email || selectedReviewerEmail} GAGAL: ${delivery.error || 'Periksa alamat email reviewer & konfigurasi SMTP.'}`
        );
      }
      setAdminReviewComment('');
      setEmailCheckReport(null);
      await load();
    } catch (e) {
      showAlert.error('Gagal Mengirim ke Reviewer', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function verifySelectedReviewerEmail() {
    if (!selectedReviewerEmail) {
      showAlert.warning('Pilih Reviewer', 'Pilih akun reviewer terlebih dahulu untuk memeriksa validitas email.');
      return;
    }
    setVerifyingEmail(true);
    setEmailCheckReport(null);
    try {
      const res = await api('/courses/verify-reviewer-email', {
        method: 'POST',
        body: JSON.stringify({ email: selectedReviewerEmail })
      });
      const report = res.report || null;
      setEmailCheckReport(report);
      if (report?.deliverable) {
        showAlert.success(
          'Email Reviewer Valid & Siap Kirim',
          `Domain "${report.domain}" memiliki MX record aktif (${(report.checks?.mxHosts || []).slice(0, 2).join(', ')}) dan koneksi SMTP terverifikasi.`
        );
      } else {
        showAlert.warning(
          'Email Reviewer Tidak Dapat Menerima Email',
          report?.error || 'Domain email tidak memiliki MX record aktif atau SMTP gagal terhubung.'
        );
      }
    } catch (e) {
      showAlert.error('Gagal Memeriksa Email', e.message);
    } finally {
      setVerifyingEmail(false);
    }
  }

  async function publishEntireCourse() {
    if (!contentCompleteness.isComplete) {
      showAlert.warning(
        'Konten Course Belum Lengkap',
        `Wajib melengkapi seluruh komponen berikut sebelum mempublikasikan course:\n• ${contentCompleteness.missing.join('\n• ')}`
      );
      return;
    }
    setBusy(true);
    try {
      const res = await api(`/courses/${id}/publish`, { method: 'POST', body: '{}' });
      const totalActive = Number(res.totalEnrolled ?? res.enrolled ?? 0);
      showAlert.success(
        'Course Dipublikasikan',
        `Course aktif di portal Student (${totalActive} student terdaftar aktif).`
      );
      await load();
    } catch (e) {
      showAlert.error('Gagal Mempublikasikan Course', e.message);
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
  const filteredParticipants = useMemo(() => {
    const q = participantSearch.trim().toLowerCase();
    return (participantsState.participants || []).filter((p) => {
      if (participantStatusFilter !== 'all' && p.learning_status !== participantStatusFilter) return false;
      if (!q) return true;
      return (
        String(p.fullname || '').toLowerCase().includes(q) ||
        String(p.npk || '').toLowerCase().includes(q) ||
        String(p.email || '').toLowerCase().includes(q) ||
        String(p.department || '').toLowerCase().includes(q)
      );
    });
  }, [participantsState.participants, participantStatusFilter, participantSearch]);
  const participantsPage = usePagination(filteredParticipants, 10);
  const participantsSummary = participantsState.summary || { total: 0, in_progress: 0, completed: 0, not_started: 0 };
  const tabTransitionLoading = useListTransition(activeTab);

  const hasPretestSession = (detail?.sessions || []).some(
    (s) => String(s.session_category || '').toLowerCase() === 'pretest'
  );
  const hasPosttestSession = (detail?.sessions || []).some(
    (s) => String(s.session_category || '').toLowerCase() === 'posttest'
  );

  async function addSession(event) {
    event.preventDefault();
    if (newSessionCategory === 'pretest' && hasPretestSession) {
      showAlert.warning('Batas Sesi Pretest', 'Sesi Pretest hanya boleh dibuat maksimal 1 kali per course.');
      return;
    }
    if (newSessionCategory === 'posttest' && hasPosttestSession) {
      showAlert.warning('Batas Sesi Posttest', 'Sesi Posttest hanya boleh dibuat maksimal 1 kali per course.');
      return;
    }
    const form = event.currentTarget;
    const title = new FormData(form).get('title');
    setBusy(true);
    setError('');
    try {
      const res = await api(`/courses/${id}/sessions`, {
        method: 'POST',
        body: JSON.stringify({ title, sessionCategory: newSessionCategory, status: newSessionStatus })
      });
      showAlert.success(
        'Sesi Pembelajaran Dibuat',
        res?.reviewReset
          ? `Sesi "${title}" ditambahkan. Karena course diubah oleh Teacher, status course dikembalikan ke Draft dan wajib diajukan ulang ke Reviewer sebelum publikasi.`
          : `Sesi "${title}" (${newSessionStatus === 'draft' ? 'Draft — disembunyikan dari Reviewer' : 'Aktif — tampil di Reviewer'}) berhasil ditambahkan.`
      );
      form.reset();
      setNewSessionCategory('modul');
      setNewSessionStatus('active');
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
  const courseReviewStatus = getCourseReviewStatus(course);
  const courseReviewLabel = getCourseReviewLabel(course);
  const isCoursePublished = courseReviewStatus === 'published';
  const isCoursePendingReview = courseReviewStatus === 'pending_review' || courseReviewStatus === 'pending_admin';
  const isCourseEditLocked = isCoursePublished || isCoursePendingReview;
  const editLockTitle = isCoursePendingReview
    ? 'Course sedang menunggu pemeriksaan Reviewer — penyuntingan dikunci sementara'
    : 'Tarik course dari publikasi terlebih dahulu untuk mengedit';
  const activeLearnersCount = Number(course.active_learners_count || 0);
  const canUnpublishCourse = canPublishMaterial || hasPermission(user, 'courses.create');
  const canDeleteAny =
    canDeleteMaterial &&
    (isAdmin ||
      canSendToReviewer ||
      course.assigned_trainer_npk === user?.npk ||
      course.created_by === user?.npk);

  async function unpublishCourseForEdit() {
    const activeWarning = activeLearnersCount > 0
      ? ` Saat ini ada ${activeLearnersCount} student aktif yang sedang mengikuti course ini. Student akan menerima notifikasi dan progres belajar mereka tetap tersimpan aman.`
      : '';
    const confirmed = await showAlert.confirm({
      title: 'Tarik Course dari Publikasi?',
      text: `Course "${course.title}" akan dikembalikan ke status Draft agar dapat diedit (sampul, sesi, materi, target peserta, dan Post Test/Quiz).${activeWarning} Setelah selesai mengedit, Anda perlu mengajukan persetujuan Reviewer sebelum mempublikasikan ulang.`,
      confirmText: 'Ya, Tarik dari Publikasi',
      cancelText: 'Batal',
      danger: true
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api(`/courses/${id}/unpublish`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      const affected = Number(res.active_students_affected || 0);
      setNotice(
        affected > 0
          ? `Course berhasil ditarik dari publikasi (${affected} student aktif telah dinotifikasi). Anda sekarang dapat mengedit course ini.`
          : 'Course berhasil ditarik dari publikasi ke status Draft. Anda sekarang dapat mengedit course ini.'
      );
      showAlert.success(
        'Publikasi Ditarik',
        affected > 0
          ? `Course kini dalam mode Draft dan siap diedit. ${affected} student aktif menerima notifikasi pembaruan.`
          : 'Course kini dalam mode Draft dan semua menu penyuntingan sudah terbuka.'
      );
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menarik Publikasi', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteCurrentCourse() {
    if (!isAdmin || !course) return;
    const learnerHint =
      activeLearnersCount > 0
        ? ` Saat ini ada ${activeLearnersCount} student aktif yang sedang mengikuti course ini.`
        : '';
    const confirmed = await showAlert.confirm({
      title: 'Hapus Course Permanen?',
      text: `Course "${course.title}" (${course.course_code}) beserta seluruh sesi, materi, soal Pretest/Quiz/Post Test, forum, dan data enrollment terkait akan dihapus permanen.${learnerHint} Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Ya, Hapus Course',
      cancelText: 'Batal',
      danger: true
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    try {
      await api(`/courses/${id}`, { method: 'DELETE' });
      await showAlert.success(
        'Course Dihapus',
        `Course "${course.title}" (${course.course_code}) telah dihapus permanen dari sistem.`
      );
      navigate('/courses', { replace: true });
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menghapus Course', e.message);
    } finally {
      setBusy(false);
    }
  }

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
          {isAdmin && (
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={busy}
              icon={<Trash2 className="size-3.5" />}
              onClick={deleteCurrentCourse}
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
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                  course.category === 'Pilihan'
                    ? 'border-sky-400/30 bg-sky-500/15 text-sky-100'
                    : 'border-red-400/35 bg-red-500/20 text-red-100'
                }`}
              >
                Kategori: {getCourseCategoryLabel(course.category, { detailed: true })}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-slate-100">
                Teacher: {course.assigned_trainer_name || 'Belum ditugaskan'}
              </span>
            </div>
          </div>

          {/* Sampul Course & Kontrol Upload */}
          <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-72">
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/15 bg-slate-900/90 shadow-inner">
              {course.thumbnail_path && !coverImgFailed ? (
                <ProgressiveImage
                  src={resolveCourseThumbnailUrl(course.thumbnail_path)}
                  alt={`Sampul ${course.title}`}
                  onError={() => setCoverImgFailed(true)}
                  className="h-full w-full object-cover"
                  skeletonClassName="bg-slate-800"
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
                  disabled={isCourseEditLocked || uploadingCover || busy}
                  loading={uploadingCover}
                  title={isCourseEditLocked ? editLockTitle : undefined}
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
                    disabled={isCourseEditLocked || uploadingCover || busy}
                    title={isCourseEditLocked ? editLockTitle : undefined}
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

      {/* Banner Kunci Edit saat Course Sedang Menunggu Review */}
      {isCoursePendingReview && (
        <div className="flex flex-col gap-3 rounded-xl border border-blue-300/80 bg-blue-50/90 px-5 py-4 text-blue-950 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-blue-800/70 dark:bg-blue-950/35 dark:text-blue-100">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-blue-500/20 text-blue-700 dark:text-blue-300">
              <Lock className="size-4.5" />
            </span>
            <div>
              <p className="text-sm font-bold">
                Course Sedang Menunggu Review — Penyuntingan Dikunci
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-blue-900/90 dark:text-blue-200/90">
                Course sedang diperiksa oleh Reviewer{course.reviewer_name ? ` (${course.reviewer_name})` : ''}. Seluruh perubahan sampul, sesi, status sesi, materi, target peserta, dan Pretest/Quiz/Post Test dikunci sementara hingga Reviewer memberikan keputusan.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Banner Kunci Edit saat Course Sedang Dipublikasikan */}
      {isCoursePublished && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-300/80 bg-amber-50/90 px-5 py-4 text-amber-950 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300">
              <Lock className="size-4.5" />
            </span>
            <div>
              <p className="text-sm font-bold">
                Course Sedang Dipublikasikan — Penyuntingan Dikunci
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                Untuk mengubah sampul, sesi, materi, target peserta, atau Post Test/Quiz, tarik course dari publikasi terlebih dahulu.
                {activeLearnersCount > 0 ? (
                  <> Saat ini terdapat <strong>{activeLearnersCount} student aktif</strong> yang sedang mengikuti course ini.</>
                ) : (
                  <> Setelah selesai mengedit, ajukan kembali ke Reviewer sebelum mempublikasikan ulang.</>
                )}
              </p>
            </div>
          </div>
          {canUnpublishCourse && (
            <Button
              type="button"
              size="sm"
              variant="warning"
              disabled={busy}
              icon={<Lock className="size-3.5" />}
              onClick={unpublishCourseForEdit}
              className="shrink-0"
            >
              Tarik dari Publikasi untuk Edit
            </Button>
          )}
        </div>
      )}

      {/* Ringkasan KPI Sesi, Materi & Student Mengerjakan */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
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
          label="Student Mengerjakan"
          onClick={() => setActiveTab('participants')}
          value={participantsSummary.in_progress}
          icon={<Users className="size-5" />}
          tone="info"
          subtext={`${participantsSummary.completed} selesai · ${participantsSummary.not_started} belum mulai · ${participantsSummary.total} terdaftar`}
          deltaLabel="Lihat Daftar →"
        />
        <StatCard
          label="Status Review Course"
          onClick={() => setActiveTab('review')}
          value={courseReviewLabel}
          icon={
            courseReviewStatus === 'published' || courseReviewStatus === 'approved'
              ? <CheckCircle2 className="size-5" />
              : <Clock className="size-5" />
          }
          tone={
            courseReviewStatus === 'published'
              ? 'tertiary'
              : courseReviewStatus === 'approved'
                ? 'info'
                : courseReviewStatus === 'revision_requested'
                  ? 'primary'
                  : courseReviewStatus === 'draft'
                    ? 'neutral'
                    : 'warning'
          }
          subtext={course.enrollment_scope === 'specific' ? `Target: Specific (${targetStudentNpks.length} student)` : 'Target: All Student Aktif'}
          deltaLabel="Detail Review →"
        >
          <p className="truncate">
            Reviewer:{' '}
            <strong className="font-semibold text-on-surface">
              {course.reviewer_name
                ? `${course.reviewer_name}${course.reviewer_npk ? ` (${course.reviewer_npk})` : ''}`
                : 'Belum ditugaskan'}
            </strong>
          </p>
          <p className="line-clamp-1 text-[11px]">
            {courseReviewStatus === 'published'
              ? `Aktif di portal Student${course.published_at ? ` · ${new Date(course.published_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}` : ''}${activeLearnersCount > 0 ? ` · ${activeLearnersCount} student aktif` : ''}`
              : courseReviewStatus === 'approved'
                ? `Disetujui Reviewer${course.reviewed_at ? ` · ${new Date(course.reviewed_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}` : ''} · Siap dipublikasikan`
                : courseReviewStatus === 'pending_review' || courseReviewStatus === 'pending_admin'
                  ? 'Sedang menunggu pemeriksaan & persetujuan Reviewer'
                  : courseReviewStatus === 'revision_requested'
                    ? (course.reviewer_comment ? `Catatan: ${course.reviewer_comment}` : 'Perlu perbaikan sebelum diajukan ulang')
                    : 'Belum diajukan ke Reviewer (mode Draft)'}
          </p>
        </StatCard>
      </section>

      {/* Filter & Navigasi Workspace Course (Search + Dropdown) */}
      <ListFilterBar
        search={contentSearch}
        onSearch={setContentSearch}
        placeholder="Cari nama sesi, judul materi, atau tipe konten..."
        filter={['sessions', 'participants', 'post-test', 'enrollment', 'review'].includes(activeTab) ? activeTab : 'sessions'}
        onFilter={setActiveTab}
        label="Pilih bagian workspace course"
        options={[
          { value: 'sessions', label: `Sesi & Materi (${sessions.length} sesi)` },
          {
            value: 'participants',
            label: `Student Mengerjakan (${participantsSummary.in_progress} aktif · ${participantsSummary.total} peserta)`
          },
          {
            value: 'post-test',
            label: `Post Test (${hasExistingQuiz ? `${(postTest.questions || []).length} soal` : 'Belum diatur'})`
          },
          {
            value: 'enrollment',
            label: `Target Peserta (${enrollmentScope === 'specific' ? `Specific (${targetStudentNpks.length})` : 'All Student'})`
          },
          {
            value: 'review',
            label: `Review & Publikasi (${courseReviewLabel})`
          }
        ]}
      />

      {/* TAB: Daftar Student yang Mengerjakan & Progres Peserta Course */}
      {tabTransitionLoading ? (
        <ListSkeleton variant="rows" count={4} />
      ) : (
      <>
      {activeTab === 'participants' && (
        <Card
          title="Daftar Student & Progres Course"
          actions={
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={participantsLoading}
              onClick={loadParticipants}
            >
              Muat Ulang
            </Button>
          }
        >
          <div className="space-y-4">
            {/* Filter KPI Chips */}
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {[
                { key: 'all', label: 'Total Terdaftar', count: participantsSummary.total, cls: 'border-outline/60 bg-surface-low/60 text-on-surface' },
                { key: 'in_progress', label: 'Sedang Mengerjakan', count: participantsSummary.in_progress, cls: 'border-blue-200 bg-blue-50/70 text-blue-900 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-200' },
                { key: 'completed', label: 'Selesai (100%)', count: participantsSummary.completed, cls: 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-200' },
                { key: 'not_started', label: 'Belum Mulai', count: participantsSummary.not_started, cls: 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200' }
              ].map((item) => {
                const active = participantStatusFilter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setParticipantStatusFilter(item.key)}
                    className={`cursor-pointer rounded-xl border px-3.5 py-2.5 text-left transition ${item.cls} ${
                      active ? 'ring-2 ring-primary ring-offset-1 dark:ring-offset-slate-900' : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    <span className="block text-[11px] font-semibold uppercase tracking-wider opacity-75">{item.label}</span>
                    <span className="mt-1 block text-xl font-extrabold tabular-nums">{item.count}</span>
                  </button>
                );
              })}
            </div>

            {/* Pencarian Student */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SearchInput
                wrapperClassName="w-full max-w-md"
                value={participantSearch}
                onChange={(e) => setParticipantSearch(e.target.value)}
                onClear={() => setParticipantSearch('')}
                placeholder="Cari nama student, NPK, email, atau departemen..."
                className="w-full rounded-lg border border-outline bg-surface py-2 pl-9 text-sm text-on-surface placeholder:text-muted focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
              <span className="text-xs font-medium text-muted">
                Menampilkan <strong className="text-on-surface">{filteredParticipants.length}</strong> dari {participantsSummary.total} student
              </span>
            </div>

            {/* Tabel Detail Student */}
            {participantsLoading && participantsState.participants.length === 0 ? (
              <div className="rounded-xl border border-outline/50 bg-surface-low/50 p-8 text-center text-sm text-muted">
                Memuat daftar student...
              </div>
            ) : filteredParticipants.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline/70 bg-surface-low/40 p-8 text-center text-sm text-muted">
                Tidak ada student yang cocok dengan filter saat ini.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-outline/60 dark:border-slate-800">
                <table className="min-w-full divide-y divide-outline/50 text-left text-sm dark:divide-slate-800">
                  <thead className="bg-surface-low/80 text-[11px] font-bold uppercase tracking-wider text-muted dark:bg-slate-900/70">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Progres Materi</th>
                      <th className="px-4 py-3">Evaluasi &amp; Nilai</th>
                      <th className="px-4 py-3">Waktu Dibuka &amp; Aktivitas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline/40 bg-surface dark:divide-slate-800/80 dark:bg-slate-900/30">
                    {(participantsPage.pagedItems || []).map((p) => {
                      const statusMeta =
                        p.learning_status === 'completed'
                          ? { label: 'Selesai', badge: 'approved' }
                          : p.learning_status === 'in_progress'
                            ? { label: 'Sedang Mengerjakan', badge: 'in_progress' }
                            : { label: 'Belum Mulai', badge: 'draft' };
                      const fmtDt = (iso) =>
                        iso
                          ? new Date(iso).toLocaleString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })
                          : '—';
                      return (
                        <tr key={p.student_id || p.npk} className="transition hover:bg-surface-low/50 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 align-top">
                            <p className="font-semibold text-on-surface">{p.fullname}</p>
                            <p className="mt-0.5 text-xs text-muted">
                              <span className="font-mono font-semibold">{p.npk}</span>
                              {p.department ? ` · ${p.department}` : ''}
                            </p>
                            {p.email && <p className="text-[11px] text-muted">{p.email}</p>}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <StatusBadge status={statusMeta.badge} label={statusMeta.label} dot />
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="flex items-center gap-2">
                              <div className="h-2 w-24 overflow-hidden rounded-full bg-surface-low dark:bg-slate-800">
                                <div
                                  className={`h-full rounded-full ${p.learning_status === 'completed' ? 'bg-emerald-500' : 'bg-primary'}`}
                                  style={{ width: `${Math.min(100, Math.max(0, Number(p.progress || 0)))}%` }}
                                />
                              </div>
                              <span className="font-mono text-xs font-bold text-on-surface">{p.progress}%</span>
                            </div>
                            <p className="mt-1 text-[11px] text-muted">
                              {p.completed_materials} / {p.total_materials} materi selesai
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top text-xs">
                            <p className="font-semibold text-on-surface">
                              {p.attempted_quizzes} / {p.total_quizzes} evaluasi dikerjakan
                            </p>
                            {p.avg_released_score !== null ? (
                              <p className="mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                                Rata-rata nilai rilis: <strong className="font-mono">{p.avg_released_score}</strong> ({p.released_quizzes} rilis)
                              </p>
                            ) : p.attempted_quizzes > 0 ? (
                              <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                                Menunggu publikasi nilai
                              </p>
                            ) : (
                              <p className="mt-0.5 text-[11px] text-muted">Belum ada evaluasi</p>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top text-xs text-muted whitespace-nowrap">
                            <p>Dibuka: <span className="font-medium text-on-surface">{fmtDt(p.opened_at)}</span></p>
                            {p.completed_at ? (
                              <p className="mt-0.5 text-emerald-700 dark:text-emerald-300">
                                Selesai: <span className="font-medium">{fmtDt(p.completed_at)}</span>
                              </p>
                            ) : (
                              <p className="mt-0.5">
                                Aktivitas: <span className="font-medium text-on-surface">{fmtDt(p.latest_activity_at)}</span>
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {filteredParticipants.length > 0 && (
              <Pagination
                page={participantsPage.page}
                pageCount={participantsPage.pageCount}
                total={participantsPage.total}
                pageSize={participantsPage.pageSize}
                onPageChange={participantsPage.setPage}
                onPageSizeChange={participantsPage.setPageSize}
              />
            )}
          </div>
        </Card>
      )}

      {/* TAB 4: Panel Review & Publikasi Course */}
      {activeTab === 'review' && (
      <Card
        id="course-review-bar"
        title="Review & Publikasi Course"
        subtitle="Review dilakukan pada level Course (info, seluruh sesi, konten materi, dan Post Test)."
        actions={
          <StatusBadge
            status={getCourseReviewBadgeStatus(course)}
            label={courseReviewLabel}
            dot
          />
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Status Review</span>
              <span className="mt-1 block text-sm font-bold text-on-surface">{courseReviewLabel}</span>
            </div>
            <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Reviewer Ditugaskan</span>
              <span className="mt-1 block truncate text-sm font-bold text-on-surface">
                {course.reviewer_name
                  ? `${course.reviewer_name}${course.reviewer_npk ? ` (${course.reviewer_npk})` : ''}`
                  : 'Belum ditugaskan'}
              </span>
            </div>
            <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Target Peserta</span>
              <span className="mt-1 block text-sm font-bold text-on-surface">
                {course.enrollment_scope === 'specific'
                  ? `Specific (${targetStudentNpks.length} student)`
                  : 'All Student Aktif'}
              </span>
            </div>
            <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">
                {courseReviewStatus === 'published' ? 'Dipublikasikan' : 'Terakhir Direview'}
              </span>
              <span className="mt-1 block text-sm font-bold text-on-surface">
                {courseReviewStatus === 'published' && course.published_at
                  ? new Date(course.published_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                  : course.reviewed_at
                    ? new Date(course.reviewed_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                    : 'Belum ada keputusan'}
              </span>
            </div>
          </div>

          {course.reviewer_comment && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-100">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                Catatan Reviewer
              </p>
              <p className="mt-1.5 whitespace-pre-wrap text-base font-semibold leading-relaxed">
                {course.reviewer_comment}
              </p>
            </div>
          )}
          {course.admin_comment && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-5 py-4 text-blue-950 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-100">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300">
                Catatan Pengaju ({course.submitted_by_role === 'teacher' ? 'Teacher' : 'Admin'}{course.submitted_by_name ? ` · ${course.submitted_by_name}` : ''})
              </p>
              <p className="mt-1.5 whitespace-pre-wrap text-sm font-medium leading-relaxed">
                {course.admin_comment}
              </p>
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

          {isCoursePublished && canUnpublishCourse && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
              <span>
                Course ini sedang aktif di portal Student ({activeLearnersCount} student aktif). Tarik dari publikasi jika ingin melakukan revisi konten/soal.
              </span>
              <Button
                type="button"
                variant="warning"
                size="sm"
                disabled={busy}
                icon={<Lock className="size-3.5" />}
                onClick={unpublishCourseForEdit}
              >
                Tarik dari Publikasi untuk Edit
              </Button>
            </div>
          )}

          {/* Checklist Kelengkapan Wajib: Pretest, Modul/Materi, Post Test */}
          {!isCoursePublished && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs ${
                contentCompleteness.isComplete
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                  : 'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200'
              }`}
            >
              <p className="font-bold">
                {contentCompleteness.isComplete
                  ? 'Kelengkapan Konten Wajib Terpenuhi (Siap Review / Publikasi)'
                  : 'Syarat Wajib Sebelum Kirim ke Reviewer / Publikasi:'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  { label: 'Teacher Pengampu', ok: contentCompleteness.hasTeacher },
                  { label: 'Pretest (Sesi + Soal)', ok: contentCompleteness.hasPretest },
                  { label: 'Modul / Materi', ok: contentCompleteness.hasModuleMaterial },
                  { label: 'Post Test (Soal)', ok: contentCompleteness.hasPostTest },
                  { label: 'Total Skor Soal = 100', ok: contentCompleteness.scoresExact100 }
                ].map((item) => (
                  <span
                    key={item.label}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      item.ok
                        ? 'border-emerald-300 bg-white text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'border-amber-300 bg-white text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                    }`}
                  >
                    <span>{item.ok ? '✓' : '✕'}</span>
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {((isAdmin && !isCoursePublished) || (canPublishMaterial && (course.review_status || 'draft') === 'approved')) && (
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="success"
                size="sm"
                disabled={busy}
                icon={<CheckCircle2 className="size-3.5" />}
                onClick={publishEntireCourse}
              >
                {isAdmin && (course.review_status || 'draft') !== 'approved'
                  ? 'Langsung Publish ke Student (Admin)'
                  : 'Terbitkan Course ke Student'}
              </Button>
            </div>
          )}

          {detail.emailDelivery && (() => {
            const ed = detail.emailDelivery;
            const isOpened = ed.status === 'opened' || Boolean(ed.usedAt);
            const isAccepted = ed.status === 'accepted';
            const isFailed = !isOpened && !isAccepted && ed.status !== 'unknown' && ed.status !== 'sending';
            return (
              <div
                className={`rounded-xl border px-4 py-3 text-xs ${
                  isOpened
                    ? 'border-emerald-300 bg-emerald-50/80 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/35 dark:text-emerald-100'
                    : isAccepted
                      ? 'border-sky-300 bg-sky-50/80 text-sky-950 dark:border-sky-800/70 dark:bg-sky-950/35 dark:text-sky-100'
                      : isFailed
                        ? 'border-red-300 bg-red-50/80 text-red-950 dark:border-red-800/70 dark:bg-red-950/35 dark:text-red-100'
                        : 'border-outline/60 bg-surface-low/50 text-on-surface dark:border-slate-700 dark:bg-slate-800/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">
                    Bukti Pengiriman Email Reviewer ({ed.recipientEmail || '—'})
                  </span>
                  <StatusBadge
                    status={isOpened || isAccepted ? 'completed' : isFailed ? 'rejected' : 'pending_review'}
                    label={
                      isOpened
                        ? 'Dibuka Reviewer (Terbukti Masuk Inbox)'
                        : isAccepted
                          ? 'Diterima Server SMTP (250 OK)'
                          : ed.status === 'mx_invalid'
                            ? 'Domain Email Tidak Valid (No MX)'
                            : isFailed
                              ? 'Gagal Terkirim ke Email'
                              : 'Menunggu Pengiriman'
                    }
                    dot
                  />
                </div>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {ed.sentAt && (
                    <p>
                      <span className="opacity-75">Waktu Kirim:</span>{' '}
                      <strong>{new Date(ed.sentAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</strong>
                    </p>
                  )}
                  {ed.usedAt && (
                    <p>
                      <span className="opacity-75">Link Email Dibuka:</span>{' '}
                      <strong>{new Date(ed.usedAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</strong>
                    </p>
                  )}
                  {ed.mxHosts?.length > 0 && (
                    <p className="truncate">
                      <span className="opacity-75">DNS MX Server:</span>{' '}
                      <code className="font-mono text-[11px]">{ed.mxHosts.slice(0, 2).join(', ')}</code>
                    </p>
                  )}
                  {ed.messageId && (
                    <p className="truncate">
                      <span className="opacity-75">Message-ID:</span>{' '}
                      <code className="font-mono text-[11px]">{ed.messageId}</code>
                    </p>
                  )}
                </div>
                {ed.smtpResponse && (
                  <p className="mt-1 truncate opacity-85">
                    <span className="opacity-75">Respons SMTP:</span>{' '}
                    <code className="font-mono text-[11px]">{ed.smtpResponse}</code>
                  </p>
                )}
                {ed.error && (
                  <p className="mt-1.5 font-semibold text-red-700 dark:text-red-300">
                    Penyebab Gagal: {ed.error}
                  </p>
                )}
              </div>
            );
          })()}

          {(canSendToReviewer || hasPermission(user, 'courses.create')) && !['published', 'approved'].includes(course.review_status || 'draft') && (
            <form onSubmit={sendCourseToReviewer} className="space-y-3 border-t border-outline/40 pt-3 dark:border-slate-800">
              <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto_auto]">
                <SearchableSelect
                  title="Pilih Reviewer Course"
                  value={selectedReviewerEmail}
                  onChange={(e) => {
                    setSelectedReviewerEmail(e.target.value);
                    setEmailCheckReport(null);
                  }}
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
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy || verifyingEmail || !selectedReviewerEmail}
                  loading={verifyingEmail}
                  onClick={verifySelectedReviewerEmail}
                >
                  Cek Email (MX/SMTP)
                </Button>
                <Button type="submit" variant="indigo" size="sm" disabled={busy || !selectedReviewerEmail} icon={<Send className="size-3.5" />}>
                  Minta Persetujuan Reviewer
                </Button>
              </div>
              {emailCheckReport && (
                <div
                  className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                    emailCheckReport.deliverable
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200'
                      : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200'
                  }`}
                >
                  {emailCheckReport.deliverable ? (
                    <>
                      <strong>Email Valid &amp; Siap Menerima:</strong> {emailCheckReport.recipient} · MX aktif:{' '}
                      <code className="font-mono">{(emailCheckReport.checks?.mxHosts || []).slice(0, 2).join(', ')}</code> · Handshake SMTP terverifikasi.
                    </>
                  ) : (
                    <>
                      <strong>Email Tidak Valid / Tidak Dapat Diterima:</strong> {emailCheckReport.error}
                    </>
                  )}
                </div>
              )}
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
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={isCourseEditLocked || busy}
            title={isCourseEditLocked ? editLockTitle : undefined}
            icon={<Save className="size-3.5" />}
            onClick={saveEnrollmentTarget}
          >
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
          disabled={isCourseEditLocked || busy}
        />
      </Card>
      )}

      {/* TAB 1: Daftar Sesi & Materi (Index Bersih) */}
      {(activeTab === 'sessions' || !['post-test', 'enrollment', 'review'].includes(activeTab)) && (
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
              disabled={isCourseEditLocked || busy}
              title={isCourseEditLocked ? editLockTitle : undefined}
              icon={<Plus className="size-4" />}
              onClick={() => {
                setNewSessionCategory('modul');
                setNewSessionStatus('active');
                setShowAddSessionModal(true);
              }}
            >
              Tambah Sesi Baru
            </Button>
          )}
        </div>

        {visibleSessions.length ? (
          sessionPage.listLoading ? (
            <ListSkeleton variant="rows" count={3} />
          ) : (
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
              const isSessionDraft = session.status === 'draft';
              const sessionStatusBadge = isSessionDraft
                ? { status: 'draft', label: 'Draft' }
                : isCoursePublished
                  ? { status: 'published', label: 'Dipublikasikan' }
                  : { status: 'active', label: 'Aktif (Siap Review)' };

              return (
                <article
                  key={session.session_id}
                  className="overflow-hidden rounded-2xl border border-outline/60 bg-white shadow-xs transition hover:border-outline dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-col gap-3.5 border-b border-outline/40 bg-slate-50/80 px-4 py-3.5 sm:px-5 sm:py-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-800/50">
                    <div className="flex min-w-0 items-start gap-3 sm:items-center">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-sm font-extrabold text-primary ring-1 ring-primary/15 dark:bg-red-950/50 dark:text-red-300">
                        {String((sessionPage.page - 1) * sessionPage.pageSize + index + 1).padStart(
                          2,
                          '0'
                        )}
                      </span>
                      <div className="min-w-0">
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
                          <span
                            title={
                              isSessionDraft
                                ? 'Status: Draft (disembunyikan dari Reviewer & Student)'
                                : isCoursePublished
                                  ? 'Status: Dipublikasikan'
                                  : 'Status: Aktif (Siap Review)'
                            }
                            aria-label={sessionStatusBadge.label}
                            className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full border ${
                              isSessionDraft
                                ? 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-200'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200'
                            }`}
                          >
                            {isSessionDraft ? (
                              <EyeOff className="size-3.5" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            )}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          {isPretest
                            ? `${modQuizCount} soal Pretest`
                            : isPosttest
                              ? `${postTestCount} soal Post Test`
                              : `${visibleMaterials.length} konten materi${modQuizCount ? ` · ${modQuizCount} soal Quiz Modul` : ''}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canManageSessions && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isCourseEditLocked || busy}
                          title={
                            isCourseEditLocked
                              ? editLockTitle
                              : isSessionDraft
                                ? 'Aktifkan agar sesi ini tampil saat dikirim ke Reviewer'
                                : 'Jadikan Draft agar sesi ini disembunyikan dari Reviewer'
                          }
                          onClick={() => toggleSessionStatus(session)}
                        >
                          {isSessionDraft ? 'Aktifkan Sesi' : 'Jadikan Draft'}
                        </Button>
                      )}
                      {(canSubmitMaterial || canManageSessions) && (
                        isPretest ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            disabled={isCourseEditLocked || busy}
                            title={isCourseEditLocked ? editLockTitle : undefined}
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
                            disabled={isCourseEditLocked || busy}
                            title={isCourseEditLocked ? editLockTitle : undefined}
                            icon={<ClipboardCheck className="size-3.5" />}
                            onClick={() => setActiveTab('post-test')}
                          >
                            {postTestCount ? `Kelola Post Test (${postTestCount} soal)` : 'Atur Soal Post Test'}
                          </Button>
                        ) : (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isCourseEditLocked || busy}
                              title={isCourseEditLocked ? editLockTitle : undefined}
                              icon={<ClipboardCheck className="size-3.5" />}
                              onClick={() => openModuleQuizModal(session)}
                            >
                              {modQuiz ? `Quiz Modul (${modQuizCount} soal)` : '+ Quiz Modul'}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              disabled={isCourseEditLocked || busy}
                              title={isCourseEditLocked ? editLockTitle : undefined}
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
                            ? `Post Test Course (${postTestCount} soal · KKM ${postTest.passingScore ?? 75}).`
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
                        materialNumber={matIdx + 1}
                        totalMaterials={session.materials.length}
                        canReorder={!isCourseEditLocked && !contentSearch && (canManageSessions || canSubmitMaterial)}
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
                        canEdit={!isCourseEditLocked && (canManageSessions || canSubmitMaterial)}
                        canDelete={!isCourseEditLocked && (canDeleteAny || canManageSessions)}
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
          )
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

        {/* Aksi Cepat Review & Publikasi Course */}
        {!isCoursePublished && (isAdmin || canSendToReviewer || canPublishMaterial || hasPermission(user, 'courses.create')) && (() => {
          const activeSessionCount = sessions.filter((s) => s.status !== 'draft').length;
          const draftSessionCount = sessions.length - activeSessionCount;
          const canDirectPublishHere =
            isAdmin || (canPublishMaterial && courseReviewStatus === 'approved');
          const canSendReviewHere =
            (canSendToReviewer || hasPermission(user, 'courses.create')) &&
            !['published', 'approved'].includes(courseReviewStatus);

          return (
            <div className="dls-card-surface flex flex-col gap-3 rounded-xl border border-outline/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700/80">
              <div className="min-w-0">
                <p className="text-sm font-bold text-on-surface">
                  Siap Ajukan ke Reviewer atau Publikasikan Course?
                </p>
                <p className="mt-1 text-xs text-muted">
                  {activeSessionCount} sesi aktif siap ditinjau
                  {draftSessionCount > 0
                    ? ` · ${draftSessionCount} sesi Draft (disembunyikan dari Reviewer & Student)`
                    : ''}
                  .{' '}
                  {isAdmin
                    ? 'Sebagai Admin, Anda dapat mengirim ke Reviewer terlebih dahulu atau langsung mempublikasikan ke Student.'
                    : courseReviewStatus === 'approved'
                      ? 'Course sudah disetujui Reviewer dan siap dipublikasikan ke Student.'
                      : 'Kirim ke Reviewer untuk mendapatkan persetujuan sebelum dipublikasikan ke Student.'}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {canSendReviewHere && (
                  <Button
                    type="button"
                    size="sm"
                    variant="indigo"
                    disabled={busy}
                    icon={<Send className="size-3.5" />}
                    onClick={() => {
                      setActiveTab('review');
                      setTimeout(() => {
                        document.getElementById('course-review-bar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 80);
                    }}
                  >
                    {courseReviewStatus === 'pending_review'
                      ? 'Cek / Kirim Ulang ke Reviewer'
                      : 'Kirim ke Reviewer'}
                  </Button>
                )}
                {canDirectPublishHere && (
                  <Button
                    type="button"
                    size="sm"
                    variant="success"
                    disabled={busy}
                    loading={busy}
                    icon={<CheckCircle2 className="size-3.5" />}
                    onClick={async () => {
                      const ok = await showAlert.confirm({
                        title: isAdmin && courseReviewStatus !== 'approved'
                          ? 'Langsung Publikasikan Course?'
                          : 'Terbitkan Course ke Student?',
                        text: isAdmin && courseReviewStatus !== 'approved'
                          ? `Course "${course.title}" akan langsung dipublikasikan ke portal Student tanpa menunggu Reviewer (${activeSessionCount} sesi aktif).`
                          : `Course "${course.title}" akan dipublikasikan ke portal Student (${activeSessionCount} sesi aktif).`,
                        confirmText: 'Ya, Publikasikan Sekarang',
                        cancelText: 'Batal',
                        icon: 'question'
                      });
                      if (ok) await publishEntireCourse();
                    }}
                  >
                    {isAdmin && courseReviewStatus !== 'approved'
                      ? 'Langsung Publikasi (Admin)'
                      : 'Terbitkan ke Student'}
                  </Button>
                )}
              </div>
            </div>
          );
        })()}
      </section>
      )}

      {/* TAB 2: Pengelolaan Post Test (Tahap Akhir Course) */}
      {activeTab === 'post-test' && (
      <section id="course-post-test" data-persist-form={!hasExistingQuiz ? 'true' : undefined} data-no-persist={hasExistingQuiz ? 'true' : undefined} className="scroll-mt-20">
        <Card
          title="Post Test (Tahap Akhir Course)"
          subtitle="Post Test menjadi tahap akhir penilaian student setelah menyelesaikan seluruh materi sesi (tidak ada Final Assessment terpisah)."
          footer={
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted">
                Pastikan total bobot skor seluruh soal tepat <strong>100 poin</strong> sebelum menyimpan.
              </span>
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={isCourseEditLocked || busy}
                loading={busy}
                title={isCourseEditLocked ? editLockTitle : undefined}
                icon={<Save className="size-3.5" />}
                onClick={savePostTest}
              >
                Simpan Post Test
              </Button>
            </div>
          }
        >
          <PostTestEditor value={postTest} onChange={setPostTest} disabled={isCourseEditLocked || busy} />
        </Card>
      </section>
      )}
      </>
      )}

      {/* Modal Tambah Sesi Baru */}
      <Modal
        isOpen={showAddSessionModal}
        onClose={() => setShowAddSessionModal(false)}
        title="Tambah Sesi Baru"
        subtitle="Pilih kategori sesi (Pretest, Modul, atau Posttest) dan lengkapi judul pertemuan."
        maxWidth="2xl"
      >
        <form onSubmit={addSession} data-persist-form="true" className="space-y-5">
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
              1. Kategori Sesi *
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  id: 'pretest',
                  label: 'Pretest',
                  desc: 'Evaluasi awal sebelum materi modul dimulai.',
                  Icon: ClipboardCheck
                },
                {
                  id: 'modul',
                  label: 'Modul',
                  desc: 'Sesi pembelajaran inti berisi materi & quiz modul.',
                  Icon: Layers
                },
                {
                  id: 'posttest',
                  label: 'Posttest',
                  desc: 'Evaluasi akhir setelah seluruh modul selesai.',
                  Icon: CheckCircle2
                }
              ].map((cat) => {
                const isLimitReached =
                  (cat.id === 'pretest' && hasPretestSession) ||
                  (cat.id === 'posttest' && hasPosttestSession);
                const active = !isLimitReached && newSessionCategory === cat.id;
                const Icon = cat.Icon;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-dls-action-ignore="true"
                    disabled={isLimitReached}
                    onClick={() => {
                      if (!isLimitReached) setNewSessionCategory(cat.id);
                    }}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                      isLimitReached
                        ? 'cursor-not-allowed border-outline/50 bg-surface-low/60 opacity-60 dark:border-slate-800 dark:bg-slate-800/40'
                        : active
                          ? 'cursor-pointer border-primary bg-primary/[0.06] shadow-xs ring-2 ring-primary/20 dark:bg-red-950/30'
                          : 'cursor-pointer border-outline/70 bg-surface-lowest hover:border-primary/40 hover:bg-surface-low/60 dark:border-slate-700 dark:bg-slate-900'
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
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-on-surface">{cat.label}</span>
                        {isLimitReached && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                            Sudah ada (Maks. 1)
                          </span>
                        )}
                      </span>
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

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
              3. Status Sesi *
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  id: 'active',
                  label: 'Aktif (Siap Review)',
                  desc: 'Sesi ikut tampil di halaman Reviewer saat course diajukan.'
                },
                {
                  id: 'draft',
                  label: 'Draft',
                  desc: 'Sesi disembunyikan dari Reviewer & Student sampai diaktifkan.'
                }
              ].map((st) => {
                const active = newSessionStatus === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setNewSessionStatus(st.id)}
                    className={`flex cursor-pointer flex-col rounded-xl border p-3.5 text-left transition-all ${
                      active
                        ? 'border-primary bg-primary/[0.06] shadow-xs ring-2 ring-primary/20 dark:bg-red-950/30'
                        : 'border-outline/70 bg-surface-lowest hover:border-primary/40 hover:bg-surface-low/60 dark:border-slate-700 dark:bg-slate-900'
                    }`}
                  >
                    <span className="text-sm font-bold text-on-surface">{st.label}</span>
                    <span className="mt-0.5 text-xs leading-snug text-muted">{st.desc}</span>
                  </button>
                );
              })}
            </div>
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

      {/* Modal Quiz per Module / Pretest Sesi */}
      {(() => {
        const isPretestModal =
          String(moduleQuizModalSession?.session_category || '').toLowerCase() === 'pretest';
        const modalEvalLabel = isPretestModal ? 'Pretest' : 'Quiz Modul';
        return (
          <Modal
            isOpen={Boolean(moduleQuizModalSession)}
            onClose={() => setModuleQuizModalSession(null)}
            title={
              moduleQuizModalSession
                ? `${modalEvalLabel}: ${moduleQuizModalSession.title}`
                : modalEvalLabel
            }
            subtitle={
              isPretestModal
                ? 'Kelola soal evaluasi awal sebelum student mempelajari materi modul.'
                : 'Kelola soal latihan atau evaluasi khusus untuk modul/sesi ini.'
            }
            maxWidth="4xl"
          >
            <div className="space-y-4" data-persist-form={!moduleQuizModalSession?.quiz ? 'true' : undefined} data-no-persist={moduleQuizModalSession?.quiz ? 'true' : undefined}>
              <PostTestEditor
                value={moduleQuizDraft}
                onChange={setModuleQuizDraft}
                disabled={busy}
                modeLabel={modalEvalLabel}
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
                  Simpan {modalEvalLabel}
                </Button>
              </div>
            </div>
          </Modal>
        );
      })()}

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
        <form onSubmit={handleAdminReject} data-persist-form="true" className="space-y-4">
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
              aria-label="Naikkan urutan"
              className="grid size-9 cursor-pointer place-items-center rounded-lg hover:bg-surface-container disabled:opacity-30 sm:size-6 sm:rounded"
            >
              <ArrowUp className="size-4 sm:size-3" />
            </button>
            <button
              type="button"
              disabled={materialNumber >= totalMaterials}
              onClick={onMoveDown}
              title="Turunkan urutan"
              aria-label="Turunkan urutan"
              className="grid size-9 cursor-pointer place-items-center rounded-lg hover:bg-surface-container disabled:opacity-30 sm:size-6 sm:rounded"
            >
              <ArrowDown className="size-4 sm:size-3" />
            </button>
          </div>
        )}
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-outline/40 bg-surface-low text-secondary dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <IconComp className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-muted">
            Materi {materialNumber}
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
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(material.content) }}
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
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(previewText) }}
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
