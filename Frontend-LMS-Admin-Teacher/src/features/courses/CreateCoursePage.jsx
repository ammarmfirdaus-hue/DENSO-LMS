import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  FileEdit,
  FileText,
  Film,
  HelpCircle,
  ImagePlus,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  Video,
  X
} from 'lucide-react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../../api/client';
import Button from '../../components/Button';
import Card from '../../components/Card';
import Modal from '../../components/Modal';
import PageHeader from '../../components/PageHeader';
import SearchableSelect from '../../components/SearchableSelect';
import showAlert from '../../utils/alert';
import { hasPermission } from '../../utils/access-control';
import { compressImageToWebP } from '../../utils/compress-forum-image';
import usePersistentDraft from '../../hooks/usePersistentDraft';
import TargetStudentSelector from './TargetStudentSelector';
import PostTestEditor from '../quizzes/PostTestEditor';
import VideoPreviewBox from '../materials/VideoPreviewBox';
import TinyEditor from '../../components/TinyEditor';

const FIELD_CLASS =
  'h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

const CREATE_COURSE_DRAFT_KEY = 'dls_draft_create_course_v3';

const MATERIAL_TYPE_OPTIONS = [
  { value: 'text', label: 'Teks / Artikel' },
  { value: 'video', label: 'Video (YouTube / File)' },
  { value: 'pdf', label: 'Dokumen PDF' },
  { value: 'image', label: 'Gambar' },
  { value: 'document', label: 'Dokumen Office (DOCX/PPTX/XLSX)' },
  { value: 'audio', label: 'Audio' },
  { value: 'link', label: 'Tautan Eksternal (HTTPS)' }
];

const SESSION_CATEGORIES = [
  {
    id: 'pretest',
    label: 'Pretest',
    desc: 'Evaluasi awal sebelum materi modul dimulai.',
    Icon: HelpCircle,
    badge: 'bg-amber-50 text-amber-800 border-amber-200'
  },
  {
    id: 'modul',
    label: 'Modul',
    desc: 'Sesi pembelajaran inti berisi materi & quiz modul.',
    Icon: BookOpen,
    badge: 'bg-blue-50 text-blue-700 border-blue-200'
  },
  {
    id: 'posttest',
    label: 'Posttest',
    desc: 'Evaluasi akhir setelah seluruh modul selesai.',
    Icon: ClipboardCheck,
    badge: 'bg-red-50 text-red-700 border-red-200'
  }
];

function createDefaultQuizState(label = 'Post Test') {
  return {
    title: label,
    description: '',
    passingScore: 75,
    maxTabViolations: 3,
    status: 'published',
    questions: []
  };
}

function createEmptyMaterial(seq = 1) {
  return {
    key: `mat-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 6)}`,
    title: '',
    type: 'text',
    minReadMinutes: 1,
    content: ''
  };
}

function createEmptySession(seq = 1, category = 'modul', titleOverride = '', status = 'active') {
  const defaultTitle =
    titleOverride ||
    (category === 'pretest'
      ? 'Pretest — Evaluasi Awal'
      : category === 'posttest'
        ? 'Post Test — Evaluasi Akhir'
        : seq === 1
          ? 'Modul 1: Pengenalan & Materi Utama'
          : `Modul ${seq}`);
  return {
    key: `sess-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 6)}`,
    title: defaultTitle,
    sessionCategory: category,
    status,
    materials: [],
    hasQuiz: category === 'pretest' || category === 'posttest',
    quiz: createDefaultQuizState(
      category === 'pretest' ? 'Pretest' : category === 'posttest' ? 'Post Test Evaluasi Akhir' : `Quiz ${defaultTitle}`
    )
  };
}

function createInitialCourseDraft() {
  return {
    courseCode: '',
    title: '',
    category: 'Wajib',
    trainerNpk: '',
    description: '',
    enrollmentScope: 'all',
    targetStudentNpks: [],
    targetStudentBulkText: '',
    sessions: [createEmptySession(1)],
    publishMode: 'draft',
    reviewerEmail: '',
    reviewComment: ''
  };
}

export default function CreateCoursePage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';
  const canCreateCourse = hasPermission(user, 'courses.create');
  const canAssignTrainer = hasPermission(user, 'courses.assign_trainer');
  const [trainers, setTrainers] = useState([]);
  const [reviewers, setReviewers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState('');
  const [materialFiles, setMaterialFiles] = useState({});
  const [addSessionOpen, setAddSessionOpen] = useState(false);
  const [editingSessionKey, setEditingSessionKey] = useState(null);
  const [newSessionCategory, setNewSessionCategory] = useState('modul');
  const [newSessionTitle, setNewSessionTitle] = useState('');
  const [newSessionStatus, setNewSessionStatus] = useState('active');
  const [quizModalSessionKey, setQuizModalSessionKey] = useState(null);
  const [materialModalState, setMaterialModalState] = useState(null); // { sessionKey, matKey | null, form: {...}, file: File|null }
  const coverInputRef = useRef(null);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [draft, setDraft, clearDraft, hasSavedDraft] = usePersistentDraft(
    CREATE_COURSE_DRAFT_KEY,
    createInitialCourseDraft
  );

  const {
    courseCode,
    title,
    category,
    trainerNpk,
    description,
    enrollmentScope,
    targetStudentNpks,
    targetStudentBulkText,
    sessions = [],
    publishMode,
    reviewerEmail,
    reviewComment
  } = draft;

  const effectivePublishMode = !isAdmin && publishMode === 'publish_now' ? 'draft' : (publishMode || 'draft');

  function updateSession(sessionKey, patch) {
    setDraft({
      sessions: sessions.map((s) => (s.key === sessionKey ? { ...s, ...patch } : s))
    });
  }

  const hasOtherPretestSession = sessions.some(
    (s) => s.key !== editingSessionKey && String(s.sessionCategory || '').toLowerCase() === 'pretest'
  );
  const hasOtherPosttestSession = sessions.some(
    (s) => s.key !== editingSessionKey && String(s.sessionCategory || '').toLowerCase() === 'posttest'
  );

  function openAddSessionModal(defaultCat = 'modul') {
    const alreadyPretest = sessions.some((s) => String(s.sessionCategory || '').toLowerCase() === 'pretest');
    const alreadyPosttest = sessions.some((s) => String(s.sessionCategory || '').toLowerCase() === 'posttest');
    const safeCat =
      (defaultCat === 'pretest' && alreadyPretest) || (defaultCat === 'posttest' && alreadyPosttest)
        ? 'modul'
        : defaultCat;
    setEditingSessionKey(null);
    setNewSessionCategory(safeCat);
    setNewSessionTitle('');
    setNewSessionStatus('active');
    setAddSessionOpen(true);
  }

  function openEditSessionModal(sess) {
    setEditingSessionKey(sess.key);
    setNewSessionCategory(sess.sessionCategory || 'modul');
    setNewSessionTitle(sess.title || '');
    setNewSessionStatus(sess.status === 'draft' ? 'draft' : 'active');
    setAddSessionOpen(true);
  }

  function handleConfirmAddSession(e) {
    e.preventDefault();
    e.stopPropagation();
    if (newSessionCategory === 'pretest' && hasOtherPretestSession) {
      showAlert.warning('Batas Sesi Pretest', 'Sesi Pretest hanya boleh dibuat maksimal 1 kali per course.');
      return;
    }
    if (newSessionCategory === 'posttest' && hasOtherPosttestSession) {
      showAlert.warning('Batas Sesi Posttest', 'Sesi Posttest hanya boleh dibuat maksimal 1 kali per course.');
      return;
    }
    const cleanTitle = newSessionTitle.trim();
    if (cleanTitle.length < 2) {
      showAlert.warning('Judul Sesi Wajib Diisi', 'Masukkan judul sesi minimal 2 karakter.');
      return;
    }
    if (editingSessionKey) {
      updateSession(editingSessionKey, {
        title: cleanTitle,
        sessionCategory: newSessionCategory,
        status: newSessionStatus,
        hasQuiz: newSessionCategory === 'pretest' || newSessionCategory === 'posttest'
          ? true
          : Boolean(sessions.find((s) => s.key === editingSessionKey)?.hasQuiz)
      });
    } else {
      const createdSess = createEmptySession(
        sessions.length + 1,
        newSessionCategory,
        cleanTitle,
        newSessionStatus
      );
      setDraft({
        sessions: [...sessions, createdSess]
      });
    }
    setAddSessionOpen(false);
    setEditingSessionKey(null);
  }

  function openMaterialModal(sessionKey, existingMat = null) {
    if (existingMat) {
      setMaterialModalState({
        sessionKey,
        matKey: existingMat.key,
        form: {
          title: existingMat.title || '',
          type: existingMat.type || 'text',
          minReadMinutes: existingMat.minReadMinutes ?? 1,
          content: existingMat.content || ''
        },
        file: materialFiles[existingMat.key] || null
      });
    } else {
      const fresh = createEmptyMaterial(1);
      setMaterialModalState({
        sessionKey,
        matKey: null,
        tempKey: fresh.key,
        form: {
          title: '',
          type: 'text',
          minReadMinutes: 1,
          content: ''
        },
        file: null
      });
    }
  }

  function handleSaveMaterialModal(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!materialModalState) return;
    const { sessionKey, matKey, tempKey, form: mForm, file } = materialModalState;
    const keyToUse = matKey || tempKey;
    const cleanTitle = String(mForm.title || '').trim();
    const cleanContent = String(mForm.content || '').trim();
    if (cleanTitle.length < 2) {
      showAlert.warning('Judul Materi Wajib Diisi', 'Masukkan judul materi minimal 2 karakter.');
      return;
    }
    if (mForm.type === 'text' && cleanContent.length < 5) {
      showAlert.warning('Isi Teks Belum Lengkap', 'Isi teks materi minimal 5 karakter.');
      return;
    }
    if (mForm.type === 'link' && !/^https:\/\//i.test(cleanContent)) {
      showAlert.warning('URL Tidak Valid', 'Masukkan URL tautan HTTPS yang valid.');
      return;
    }
    if (mForm.type === 'video' && !file && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)/i.test(cleanContent)) {
      showAlert.warning('Konten Video Belum Lengkap', 'Unggah file video atau masukkan link YouTube HTTPS yang valid.');
      return;
    }
    if (['pdf', 'image', 'document', 'audio'].includes(mForm.type) && !file) {
      showAlert.warning('File Wajib Diunggah', `Unggah file bertipe ${mForm.type.toUpperCase()} terlebih dahulu.`);
      return;
    }

    const savedMat = {
      key: keyToUse,
      title: cleanTitle,
      type: mForm.type,
      minReadMinutes: Math.max(0, Number(mForm.minReadMinutes ?? 1)),
      content: cleanContent
    };
    setMaterialFiles((prev) => {
      const next = { ...prev };
      if (file) next[keyToUse] = file;
      else delete next[keyToUse];
      return next;
    });
    setDraft({
      sessions: sessions.map((s) => {
        if (s.key !== sessionKey) return s;
        const list = s.materials || [];
        if (matKey) {
          return { ...s, materials: list.map((m) => (m.key === matKey ? savedMat : m)) };
        }
        return { ...s, materials: [...list, savedMat] };
      })
    });
    setMaterialModalState(null);
  }

  const activeQuizModalSession = sessions.find((s) => s.key === quizModalSessionKey) || null;

  function normalizeQuizQuestionsForApi(rawQuestions) {
    return (rawQuestions || [])
      .map((q) => {
        const qType = q.questionType || q.question_type || 'pg';
        const qText = String(q.text || '').trim();
        if (qText.length < 2) return null;
        if (qType === 'pg') {
          const cleanOpts = (q.options || []).map((o) => String(o || '').trim()).filter(Boolean);
          if (cleanOpts.length < 2) return null;
          return {
            questionType: 'pg',
            text: qText,
            imagePath: q.imagePath || null,
            options: cleanOpts,
            correctOption: Math.min(Number(q.correctOption ?? 0), cleanOpts.length - 1),
            answerKey: null,
            points: Number(q.points ?? 10)
          };
        }
        return {
          questionType: qType,
          text: qText,
          imagePath: q.imagePath || null,
          options: [],
          correctOption: 0,
          answerKey: String(q.answerKey || '').trim() || null,
          points: Number(q.points ?? 10)
        };
      })
      .filter(Boolean);
  }

  const contentCompleteness = useMemo(() => {
    const hasTeacher = !canAssignTrainer || String(trainerNpk || '').trim().length > 0;
    const activeSessions = sessions.filter((s) => (s.status || 'active') === 'active');
    const hasPretest = activeSessions.some(
      (s) => (s.sessionCategory || 'modul') === 'pretest' && normalizeQuizQuestionsForApi(s.quiz?.questions).length > 0
    );
    const hasModuleMaterial = activeSessions.some(
      (s) =>
        (s.sessionCategory || 'modul') === 'modul' &&
        (s.materials || []).some((m) => String(m.title || '').trim().length >= 2)
    );
    const hasPostTest = activeSessions.some(
      (s) => (s.sessionCategory || 'modul') === 'posttest' && normalizeQuizQuestionsForApi(s.quiz?.questions).length > 0
    );

    const invalidScoreQuizzes = [];
    for (const s of activeSessions) {
      const qs = normalizeQuizQuestionsForApi(s.quiz?.questions);
      if (qs.length > 0) {
        const sumPts = Math.round(qs.reduce((acc, q) => acc + Number(q.points || 0), 0) * 100) / 100;
        if (Math.abs(sumPts - 100) > 0.01) {
          const cat = s.sessionCategory || 'modul';
          const kindLabel = cat === 'pretest' ? 'Pretest' : cat === 'posttest' ? 'Post Test' : 'Quiz Modul';
          invalidScoreQuizzes.push(`${kindLabel} "${s.title || 'Tanpa Judul'}" (saat ini ${sumPts}/100)`);
        }
      }
    }
    const scoresExact100 = hasPretest && hasPostTest && invalidScoreQuizzes.length === 0;

    const missing = [];
    if (!hasTeacher) missing.push('Teacher Penanggung Jawab (wajib dipilih sebelum kirim ke Reviewer / Publish)');
    if (!hasPretest) missing.push('Pretest (minimal 1 sesi Pretest berstatus Aktif beserta minimal 1 soal)');
    if (!hasModuleMaterial) missing.push('Modul / Materi (minimal 1 sesi Modul berstatus Aktif beserta minimal 1 konten materi)');
    if (!hasPostTest) missing.push('Post Test (minimal 1 sesi Posttest berstatus Aktif beserta minimal 1 soal)');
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
  }, [sessions, trainerNpk, canAssignTrainer]);

  function removeSessionRow(sessionKey) {
    setDraft({
      sessions: sessions.filter((s) => s.key !== sessionKey)
    });
  }

  function addMaterialRow(sessionKey) {
    setDraft({
      sessions: sessions.map((s) =>
        s.key === sessionKey
          ? { ...s, materials: [...(s.materials || []), createEmptyMaterial((s.materials || []).length + 1)] }
          : s
      )
    });
  }

  function updateMaterialRow(sessionKey, matKey, patch) {
    setDraft({
      sessions: sessions.map((s) =>
        s.key === sessionKey
          ? {
              ...s,
              materials: (s.materials || []).map((m) => (m.key === matKey ? { ...m, ...patch } : m))
            }
          : s
      )
    });
  }

  function removeMaterialRow(sessionKey, matKey) {
    setMaterialFiles((prev) => {
      const next = { ...prev };
      delete next[matKey];
      return next;
    });
    setDraft({
      sessions: sessions.map((s) =>
        s.key === sessionKey
          ? { ...s, materials: (s.materials || []).filter((m) => m.key !== matKey) }
          : s
      )
    });
  }

  function validateMaterialPayload(mat) {
    const cleanTitle = String(mat.title || '').trim();
    const cleanContent = String(mat.content || '').trim();
    const file = materialFiles[mat.key] || null;
    if (cleanTitle.length < 2) return `Judul materi minimal 2 karakter.`;
    if (mat.type === 'text' && cleanContent.length < 5) return `Materi "${cleanTitle}": isi teks minimal 5 karakter.`;
    if (mat.type === 'link' && !/^https:\/\//i.test(cleanContent)) return `Materi "${cleanTitle}": masukkan URL HTTPS yang valid.`;
    if (mat.type === 'video' && !file && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)/i.test(cleanContent)) {
      return `Materi "${cleanTitle}": unggah file video atau masukkan link YouTube HTTPS yang valid.`;
    }
    if (['pdf', 'image', 'document', 'audio'].includes(mat.type) && !file) {
      return `Materi "${cleanTitle}": unggah file bertipe ${mat.type.toUpperCase()} terlebih dahulu.`;
    }
    return null;
  }

  const filledMaterialCount = sessions.reduce((acc, s) => {
    const mats = (s.materials || []).filter((m) => String(m.title || '').trim().length >= 2);
    return acc + mats.length;
  }, 0);

  async function generateNextCode() {
    setGeneratingCode(true);
    try {
      const res = await api('/courses/next-code');
      if (res?.code) setDraft({ courseCode: res.code });
    } catch {
      /* keep current input if offline */
    } finally {
      setGeneratingCode(false);
    }
  }

  useEffect(() => {
    if (!canCreateCourse) {
      setLoading(false);
      return;
    }
    if (!draft.courseCode) {
      generateNextCode();
    }
    api('/material-workflow/reviewers')
      .then((result) => setReviewers(result.reviewers || []))
      .catch(() => {});
    if (!canAssignTrainer) {
      setLoading(false);
      return;
    }
    api('/material-workflow/trainers')
      .then((result) => setTrainers(result.trainers || []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCreateCourse, canAssignTrainer]);

  useEffect(() => () => coverPreview && URL.revokeObjectURL(coverPreview), [coverPreview]);

  async function handleSelectCover(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      showAlert.error('Format Tidak Didukung', 'Pilih file gambar JPG, PNG, GIF, atau WebP.');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showAlert.error('Ukuran Terlalu Besar', 'Ukuran foto sampul maksimal 5 MB.');
      event.target.value = '';
      return;
    }
    const optimized = await compressImageToWebP(file);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(optimized);
    setCoverPreview(URL.createObjectURL(optimized));
  }

  function clearSelectedCover() {
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(null);
    setCoverPreview('');
    if (coverInputRef.current) coverInputRef.current.value = '';
  }

  async function createCourse(event) {
    event.preventDefault();
    const cleanCourseCode = String(courseCode || '').trim().toUpperCase();
    const cleanTitle = String(title || '').trim();
    const cleanCategory = category || 'Wajib';
    const cleanTrainerNpk = String(trainerNpk || '').trim();
    const cleanDescription = String(description || '').trim();

    if (cleanCourseCode.length < 2) {
      showAlert.warning('Kode Course Wajib Diisi', 'Masukkan kode course minimal 2 karakter (atau klik tombol Generate).');
      return;
    }
    if (cleanTitle.length < 2) {
      showAlert.warning('Judul Course Wajib Diisi', 'Masukkan judul course minimal 2 karakter.');
      return;
    }
    if (enrollmentScope === 'specific' && targetStudentNpks.length === 0) {
      showAlert.warning('Pilih Student', 'Pilih minimal satu student untuk enrollment Specific.');
      return;
    }

    // Kumpulkan sesi, materi, dan quiz/pretest/posttest yang diisi user
    const preparedSessions = [];
    for (const s of sessions) {
      const sCat = s.sessionCategory || 'modul';
      const sTitle = String(s.title || '').trim();
      const sStatus = s.status === 'draft' ? 'draft' : 'active';
      const nonEmptyMats =
        sCat === 'modul'
          ? (s.materials || []).filter(
              (m) => String(m.title || '').trim() !== '' || String(m.content || '').trim() !== '' || Boolean(materialFiles[m.key])
            )
          : [];
      const validQuizQuestions = normalizeQuizQuestionsForApi(s.quiz?.questions);

      if ((nonEmptyMats.length > 0 || validQuizQuestions.length > 0) && sTitle.length < 2) {
        showAlert.warning('Judul Sesi Wajib Diisi', 'Setiap sesi yang memiliki konten atau soal wajib memiliki judul minimal 2 karakter.');
        return;
      }
      for (const m of nonEmptyMats) {
        const errMsg = validateMaterialPayload(m);
        if (errMsg) {
          showAlert.warning('Konten Materi Belum Lengkap', errMsg);
          return;
        }
      }
      if (validQuizQuestions.length > 0) {
        const kindLabel = sCat === 'pretest' ? 'Pretest' : sCat === 'posttest' ? 'Post Test' : 'Quiz Modul';
        const maxViol = Number(s.quiz?.maxTabViolations ?? 3);
        if (!Number.isInteger(maxViol) || maxViol < 0 || maxViol > 20) {
          showAlert.warning(
            `Batas Peringatan ${kindLabel} Tidak Valid`,
            `Batas maksimal peringatan pelanggaran pada ${kindLabel} "${sTitle}" harus bilangan bulat antara 0 sampai 20.`
          );
          return;
        }
        const totalPts = Math.round(validQuizQuestions.reduce((acc, q) => acc + Number(q.points || 0), 0) * 100) / 100;
        if (Math.abs(totalPts - 100) > 0.01) {
          showAlert.warning(
            `Total Skor ${kindLabel} Harus Tepat 100`,
            `Total bobot skor soal pada ${kindLabel} "${sTitle}" saat ini ${totalPts}. Seluruh soal wajib berjumlah tepat 100 poin (misal 2 soal = 50 + 50) sebelum disimpan.`
          );
          return;
        }
      }
      if (sTitle.length >= 2 && (nonEmptyMats.length > 0 || validQuizQuestions.length > 0 || sCat !== 'modul')) {
        preparedSessions.push({
          title: sTitle,
          sessionCategory: sCat,
          status: sStatus,
          materials: nonEmptyMats,
          hasQuiz: Boolean(s.hasQuiz || sCat === 'pretest' || sCat === 'posttest'),
          quiz: s.quiz || createDefaultQuizState(sTitle),
          validQuizQuestions
        });
      }
    }

    const totalPreparedMaterials = preparedSessions.reduce((sum, s) => sum + s.materials.length, 0);
    if (effectivePublishMode !== 'draft' && !contentCompleteness.isComplete) {
      showAlert.warning(
        'Konten Wajib Course Belum Lengkap',
        `Wajib melengkapi komponen berikut sebelum mengirim ke Reviewer atau mempublikasikan course:\n• ${contentCompleteness.missing.join('\n• ')}\n\nAtau pilih "Simpan sebagai Draft" terlebih dahulu.`
      );
      return;
    }

    if (effectivePublishMode === 'submit_review' && !reviewerEmail) {
      showAlert.warning('Pilih Reviewer', 'Pilih akun Reviewer tujuan sebelum mengajukan review course.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      // 1. Buat course sebagai draft dulu agar sampul, sesi, materi, dan soal bisa diunggah bersih
      const created = await api('/courses', {
        method: 'POST',
        body: JSON.stringify({
          courseCode: cleanCourseCode,
          title: cleanTitle,
          category: cleanCategory,
          trainerNpk: cleanTrainerNpk,
          description: cleanDescription,
          enrollmentScope,
          targetStudentNpks,
          publishMode: 'draft',
          quiz: null
        })
      });
      const courseId = created?.course?.course_id;
      const savedCourseCode = created?.course?.course_code || cleanCourseCode;
      const publicId = created?.course?.public_id || courseId;

      // 2. Unggah sampul jika ada
      if (coverFile && courseId) {
        const fd = new FormData();
        fd.append('thumbnail', coverFile);
        await api(`/courses/${courseId}/thumbnail`, { method: 'POST', body: fd });
      }

      // 3. Simpan sesi, konten materi, Pretest, Quiz Modul, dan Post Test
      let postTestSaved = false;
      for (let sIdx = 0; sIdx < preparedSessions.length; sIdx += 1) {
        const sess = preparedSessions[sIdx];
        const sessRes = await api(`/courses/${courseId}/sessions`, {
          method: 'POST',
          body: JSON.stringify({
            title: sess.title,
            sessionCategory: sess.sessionCategory,
            status: sess.status,
            sortOrder: sIdx + 1
          })
        });
        const sessionId = sessRes?.session?.session_id;
        if (!sessionId) continue;

        if (sess.sessionCategory === 'modul') {
          for (let mIdx = 0; mIdx < sess.materials.length; mIdx += 1) {
            const mat = sess.materials[mIdx];
            const fd = new FormData();
            fd.append('title', String(mat.title || '').trim());
            fd.append('type', mat.type || 'text');
            fd.append('content', String(mat.content || '').trim());
            fd.append('minReadMinutes', String(Math.max(0, Number(mat.minReadMinutes ?? 1))));
            fd.append('sortOrder', String(mIdx + 1));
            if (materialFiles[mat.key]) {
              fd.append('file', materialFiles[mat.key]);
            }
            await api(`/courses/sessions/${sessionId}/materials`, { method: 'POST', body: fd });
          }
          if (sess.hasQuiz && sess.validQuizQuestions.length > 0) {
            await api(`/quizzes/${encodeURIComponent(savedCourseCode)}?sessionId=${sessionId}`, {
              method: 'POST',
              body: JSON.stringify({
                title: String(sess.quiz?.title || `Quiz ${sess.title}`).trim(),
                description: String(sess.quiz?.description || '').trim(),
                passingScore: Number(sess.quiz?.passingScore ?? 75),
                maxTabViolations: Number(sess.quiz?.maxTabViolations ?? 3),
                status: sess.quiz?.status || 'published',
                sessionId,
                questions: sess.validQuizQuestions
              })
            });
          }
        } else if (sess.sessionCategory === 'pretest' && sess.validQuizQuestions.length > 0) {
          await api(`/quizzes/${encodeURIComponent(savedCourseCode)}?sessionId=${sessionId}`, {
            method: 'POST',
            body: JSON.stringify({
              title: String(sess.quiz?.title || sess.title || 'Pretest').trim(),
              description: String(sess.quiz?.description || '').trim(),
              passingScore: Number(sess.quiz?.passingScore ?? 75),
              maxTabViolations: Number(sess.quiz?.maxTabViolations ?? 3),
              status: sess.quiz?.status || 'published',
              sessionId,
              questions: sess.validQuizQuestions
            })
          });
        } else if (sess.sessionCategory === 'posttest' && sess.validQuizQuestions.length > 0 && !postTestSaved) {
          await api(`/quizzes/${encodeURIComponent(savedCourseCode)}`, {
            method: 'POST',
            body: JSON.stringify({
              title: String(sess.quiz?.title || sess.title || 'Post Test Evaluasi Akhir').trim(),
              description: String(sess.quiz?.description || '').trim(),
              passingScore: Number(sess.quiz?.passingScore ?? 75),
              maxTabViolations: Number(sess.quiz?.maxTabViolations ?? 3),
              status: sess.quiz?.status || 'published',
              sessionId: 0,
              questions: sess.validQuizQuestions
            })
          });
          postTestSaved = true;
        }
      }

      // 4. Jalankan aksi akhir sesuai publishMode
      let reviewSendResult = null;
      if (effectivePublishMode === 'submit_review' && courseId) {
        reviewSendResult = await api(`/courses/${courseId}/send-to-reviewer`, {
          method: 'POST',
          body: JSON.stringify({
            reviewerEmail,
            adminComment: reviewComment || ''
          })
        });
      } else if (effectivePublishMode === 'publish_now' && courseId) {
        await api(`/courses/${courseId}/publish`, { method: 'POST', body: '{}' });
      }

      clearDraft();
      setMaterialFiles({});
      if (effectivePublishMode === 'submit_review' && reviewSendResult && !reviewSendResult.emailSent) {
        showAlert.warning(
          'Course Dibuat, Email Reviewer Gagal Terkirim',
          `Course "${cleanTitle}" sudah masuk antrean portal Reviewer, namun email ke ${reviewerEmail} GAGAL dikirim: ${reviewSendResult.emailDelivery?.error || 'Periksa alamat email reviewer & konfigurasi SMTP.'}`
        );
      } else {
        const successMsg =
          effectivePublishMode === 'publish_now'
            ? `Course "${cleanTitle}" beserta ${totalPreparedMaterials} materi berhasil dibuat dan langsung dipublikasikan ke portal Student.`
            : effectivePublishMode === 'submit_review'
              ? `Course "${cleanTitle}" beserta ${totalPreparedMaterials} materi berhasil dibuat dan undangan email telah diterima server SMTP untuk ${reviewerEmail}.`
              : `Course "${cleanTitle}" tersimpan sebagai Draft${totalPreparedMaterials ? ` (${totalPreparedMaterials} materi tersimpan)` : ''}.`;
        showAlert.success('Course Berhasil Dibuat', successMsg);
      }
      navigate(`/courses/view/${publicId}`);
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Membuat Course', e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!canCreateCourse) return null;

  return (
    <div className="w-full max-w-none min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Manajemen Pembelajaran"
        title="Buat Course Baru"
        description="Lengkapi info course, target peserta, sesi materi, Pretest, dan Post Test."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasSavedDraft && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={() => {
                  clearDraft();
                  clearSelectedCover();
                  setMaterialFiles({});
                  generateNextCode();
                }}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-muted transition hover:border-red-400 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900"
                title="Hapus draft tersimpan dan reset form"
              >
                <RotateCcw className="size-3.5" />
                Reset Draft
              </button>
            )}
            <Link to="/courses" className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-300 bg-red-100/80 px-4 text-sm font-semibold text-red-800 transition hover:bg-red-200/80 dark:border-red-700/70 dark:bg-red-950/60 dark:text-red-200">
              <ArrowLeft className="size-4" />
              Kembali ke Course
            </Link>
          </div>
        }
      />

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{error}</div>}

      <form data-persist-managed="true" onSubmit={createCourse} className="space-y-6">
        <Card title="Informasi & Target Enrollment Course" subtitle="Field bertanda * wajib diisi.">
          <div className="grid gap-5 md:grid-cols-2">
            <label className="block text-xs font-semibold text-on-surface-variant">
              Kode Course *
              <div className="mt-1 flex items-center gap-2">
                <input
                  name="courseCode"
                  required
                  maxLength="30"
                  value={courseCode}
                  onChange={(e) => setDraft({ courseCode: e.target.value.toUpperCase() })}
                  placeholder="Contoh: DX-CRS-021"
                  className={`${FIELD_CLASS} mt-0 flex-1 font-mono`}
                />
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={generatingCode}
                  onClick={generateNextCode}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary hover:text-primary disabled:opacity-60 cursor-pointer dark:border-slate-700 dark:bg-slate-900"
                  title="Generate kode course berurutan berikutnya"
                >
                  <RefreshCw className={`size-3.5 ${generatingCode ? 'animate-spin' : ''}`} />
                  <span>Generate</span>
                </button>
              </div>
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Judul Course *
              <input
                name="title"
                required
                maxLength="200"
                value={title}
                onChange={(e) => setDraft({ title: e.target.value })}
                placeholder="Masukkan judul pelatihan"
                className={FIELD_CLASS}
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Kategori Course
              <select
                name="category"
                value={category}
                onChange={(e) => setDraft({ category: e.target.value })}
                className={FIELD_CLASS}
              >
                <option value="Wajib">Mandatory (My Course Student)</option>
                <option value="Pilihan">Opsional (Catalog Student)</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Teacher Penanggung Jawab {effectivePublishMode !== 'draft' && canAssignTrainer ? '*' : ''}
              <SearchableSelect
                name="trainerNpk"
                title="Pilih Teacher Penanggung Jawab"
                value={trainerNpk}
                onChange={(e) => setDraft({ trainerNpk: e.target.value })}
                className={FIELD_CLASS}
                placeholder={loading ? 'Memuat teacher...' : (effectivePublishMode !== 'draft' ? 'Pilih teacher (wajib untuk Review / Publish)' : 'Pilih teacher (wajib saat Review / Publish)')}
                options={trainers.map((t) => ({ value: t.employee_npk, label: `${t.fullname} (${t.employee_npk})` }))}
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant md:col-span-2">
              Deskripsi Ringkas
              <textarea
                name="description"
                maxLength="4000"
                rows="3"
                value={description}
                onChange={(e) => setDraft({ description: e.target.value })}
                placeholder="Tujuan dan cakupan materi course"
                className={`${FIELD_CLASS} h-auto py-2.5`}
              />
            </label>
            <div className="md:col-span-2">
              <TargetStudentSelector
                scope={enrollmentScope}
                onScopeChange={(nextScope) => setDraft({ enrollmentScope: nextScope })}
                selectedNpks={targetStudentNpks}
                onSelectedNpksChange={(nextNpks) => setDraft({ targetStudentNpks: nextNpks })}
                bulkText={targetStudentBulkText}
                onBulkTextChange={(nextText) => setDraft({ targetStudentBulkText: nextText })}
              />
            </div>
            <div className="md:col-span-2">
              <p className="text-xs font-semibold text-on-surface-variant">Foto Sampul Course <span className="font-normal text-muted">(Opsional · JPG/PNG/GIF/WebP, maks. 5 MB)</span></p>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-outline bg-surface-lowest px-3.5 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                  <ImagePlus className="size-4 text-primary" />
                  <span>{coverFile ? coverFile.name : 'Pilih Foto Sampul'}</span>
                  <input ref={coverInputRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" onChange={handleSelectCover} className="sr-only" />
                </label>
                {coverPreview && <div className="flex items-center gap-2 rounded-lg border border-outline/60 bg-surface-low p-1.5 dark:border-slate-700 dark:bg-slate-800/70"><img src={coverPreview} alt="Pratinjau sampul course" className="h-12 w-20 rounded object-cover" /><button type="button" onClick={clearSelectedCover} aria-label="Hapus foto sampul" className="grid size-7 place-items-center rounded text-muted hover:bg-red-500/10 hover:text-red-500"><X className="size-4" /></button></div>}
              </div>
            </div>
          </div>
        </Card>

        {/* 2. Struktur Pembelajaran — Sesi & Materi Course (100% selaras dengan Detail Course) */}
        <Card
          title="Sesi & Materi Course"
          subtitle="Kelola daftar sesi, tambah konten per sesi, dan atur soal Pretest, Quiz Modul, serta Post Test secara fleksibel."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-outline/60 bg-surface-low px-2.5 py-1 text-[11px] font-semibold text-muted dark:border-slate-700 dark:bg-slate-800">
                {sessions.length} Sesi · {filledMaterialCount} Materi
              </span>
              <Button type="button" size="sm" variant="primary" icon={<Plus className="size-3.5" />} onClick={() => openAddSessionModal('modul')}>
                Tambah Sesi Baru
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            {/* Checklist Kelengkapan Wajib */}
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
                  { label: 'Post Test (Sesi + Soal)', ok: contentCompleteness.hasPostTest },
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

            {sessions.map((sess, sIdx) => {
              const sCat = sess.sessionCategory || 'modul';
              const catMeta = SESSION_CATEGORIES.find((c) => c.id === sCat) || SESSION_CATEGORIES[1];
              const isDraftSess = sess.status === 'draft';
              const qCount = normalizeQuizQuestionsForApi(sess.quiz?.questions).length;
              const kkm = Number(sess.quiz?.passingScore ?? 75);
              const mats = sess.materials || [];
              return (
                <div
                  key={sess.key}
                  className="overflow-hidden rounded-xl border border-outline/70 bg-surface-lowest shadow-2xs dark:border-slate-700 dark:bg-slate-900"
                >
                  {/* Header Sesi — persis seperti Detail Course */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline/40 bg-surface-low/50 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 font-mono text-xs font-extrabold text-primary">
                        {String(sIdx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="truncate text-sm font-bold text-on-surface">{sess.title}</h4>
                          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${catMeta.badge}`}>
                            {catMeta.label}
                          </span>
                          <span
                            title={isDraftSess ? 'Status: Draft (disembunyikan dari Reviewer & Student)' : 'Status: Aktif (Siap Review)'}
                            aria-label={isDraftSess ? 'Draft' : 'Aktif (Siap Review)'}
                            className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full border ${
                              isDraftSess
                                ? 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-200'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200'
                            }`}
                          >
                            {isDraftSess ? (
                              <EyeOff className="size-3.5" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            )}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          {sCat === 'modul'
                            ? `${mats.length} konten materi${qCount > 0 ? ` · ${qCount} soal Quiz Modul` : ''}`
                            : `${qCount} soal ${catMeta.label}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditSessionModal(sess)}
                        title="Edit judul/kategori sesi"
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-outline bg-surface-lowest px-2.5 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Pencil className="size-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSession(sess.key, { status: isDraftSess ? 'active' : 'draft' })}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-outline bg-surface-lowest px-2.5 text-xs font-semibold text-on-surface transition hover:border-primary/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {isDraftSess ? 'Aktifkan' : 'Jadikan Draft'}
                      </button>

                      {sCat === 'pretest' ? (
                        <Button
                          type="button"
                          size="xs"
                          variant="primary"
                          icon={<HelpCircle className="size-3.5" />}
                          onClick={() => setQuizModalSessionKey(sess.key)}
                        >
                          Kelola Soal Pretest ({qCount})
                        </Button>
                      ) : sCat === 'posttest' ? (
                        <Button
                          type="button"
                          size="xs"
                          variant="primary"
                          icon={<ClipboardCheck className="size-3.5" />}
                          onClick={() => setQuizModalSessionKey(sess.key)}
                        >
                          Kelola Soal Post Test ({qCount})
                        </Button>
                      ) : (
                        <>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            icon={<ClipboardCheck className="size-3.5" />}
                            onClick={() => {
                              updateSession(sess.key, { hasQuiz: true });
                              setQuizModalSessionKey(sess.key);
                            }}
                          >
                            {qCount > 0 ? `Quiz Modul (${qCount})` : '+ Quiz Modul'}
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="primary"
                            icon={<Plus className="size-3.5" />}
                            onClick={() => openMaterialModal(sess.key, null)}
                          >
                            Tambah Konten
                          </Button>
                        </>
                      )}

                      {sessions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSessionRow(sess.key)}
                          title="Hapus sesi"
                          className="grid size-8 cursor-pointer place-items-center rounded-lg border border-red-200 bg-red-50/70 text-red-600 transition hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-400"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Body Sesi */}
                  <div className="p-4">
                    {sCat === 'pretest' || sCat === 'posttest' ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                        <span>
                          {qCount > 0
                            ? `${catMeta.label} ${isDraftSess ? 'draft' : 'aktif'} dengan ${qCount} soal (KKM ${kkm}).`
                            : `Belum ada soal ${catMeta.label}. Klik "Kelola Soal ${catMeta.label}" di atas untuk menambahkan soal atau import dari Excel.`}
                        </span>
                      </div>
                    ) : mats.length > 0 ? (
                      <div className="space-y-2.5">
                        {mats.map((mat, mIdx) => {
                          const attachedFile = materialFiles[mat.key] || null;
                          const previewText =
                            mat.type === 'text'
                              ? String(mat.content || '').slice(0, 140)
                              : mat.type === 'link'
                                ? mat.content
                                : attachedFile
                                  ? `File: ${attachedFile.name}`
                                  : mat.content || '';
                          return (
                            <div
                              key={mat.key}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline/60 bg-surface-low/30 px-4 py-3 transition hover:border-primary/40 dark:border-slate-800 dark:bg-slate-800/30"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-[11px] font-medium text-muted">
                                  {title || 'Course Baru'} &rsaquo; Sesi {sIdx + 1}: {sess.title} &rsaquo; Materi {mIdx + 1}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                  <h5 className="text-sm font-bold text-on-surface">{mat.title}</h5>
                                  <span className="rounded bg-surface-lowest px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase text-on-surface-variant ring-1 ring-outline/60 dark:bg-slate-900">
                                    {mat.type}
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                                    <Clock className="size-3" />
                                    {mat.minReadMinutes ?? 1} menit baca
                                  </span>
                                </div>
                                {previewText && (
                                  <p className="mt-1 truncate text-xs text-muted">{previewText}</p>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="outline"
                                  onClick={() => openMaterialModal(sess.key, mat)}
                                >
                                  Detail
                                </Button>
                                <button
                                  type="button"
                                  onClick={() => removeMaterialRow(sess.key, mat.key)}
                                  title="Hapus materi"
                                  className="grid size-7 cursor-pointer place-items-center rounded-md text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs italic text-muted">
                        Belum ada konten materi pada sesi ini. Klik <strong>Tambah Konten</strong> di atas untuk menambahkan materi.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* 3. Opsi Status & Publikasi Course (Role-based: Teacher 2 opsi, Admin 3 opsi) */}
        <Card
          title="Opsi Status & Publikasi Course"
          subtitle={
            isAdmin
              ? 'Sebagai Admin, Anda dapat menyimpan sebagai Draft, mengajukan Review dulu ke Reviewer, atau Langsung Publish ke Student.'
              : 'Sebagai Teacher, Anda dapat menyimpan sebagai Draft terlebih dahulu atau mengajukan ke Reviewer sebelum dipublikasikan.'
          }
        >
          <div className="space-y-4">
            <div className={`grid gap-3 ${isAdmin ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
              {[
                {
                  id: 'draft',
                  label: 'Simpan sebagai Draft',
                  desc: 'Belum tampil di portal Student. Cocok untuk melengkapi sesi, materi, dan Post Test terlebih dahulu.',
                  Icon: FileEdit
                },
                {
                  id: 'submit_review',
                  label: 'Review Dulu ke Reviewer',
                  desc: 'Course dikirim ke Reviewer untuk ditinjau. Publikasi terbuka setelah Reviewer menyetujui.',
                  Icon: Send
                },
                ...(isAdmin
                  ? [
                      {
                        id: 'publish_now',
                        label: 'Langsung Publish ke Student',
                        desc: 'Khusus Admin: terbitkan langsung ke portal Student tanpa menunggu persetujuan Reviewer.',
                        Icon: CheckCircle2
                      }
                    ]
                  : [])
              ].map((opt) => {
                const active = effectivePublishMode === opt.id;
                const Icon = opt.Icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setDraft({ publishMode: opt.id })}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-left transition ${
                      active
                        ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/20 dark:border-red-500 dark:bg-red-950/30'
                        : 'border-outline/70 bg-surface-lowest hover:border-primary/40 dark:border-slate-700 dark:bg-slate-900'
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
                      <span className="block text-sm font-bold text-on-surface">{opt.label}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted">{opt.desc}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {effectivePublishMode === 'submit_review' && (
              <div className="grid gap-3 rounded-xl border border-outline/60 bg-surface-low/50 p-4 md:grid-cols-2 dark:border-slate-700 dark:bg-slate-800/40">
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Pilih Reviewer Tujuan *
                  <SearchableSelect
                    title="Pilih Reviewer Course"
                    value={reviewerEmail}
                    onChange={(e) => setDraft({ reviewerEmail: e.target.value })}
                    placeholder="Cari Reviewer aktif..."
                    options={reviewers.map((r) => ({
                      value: r.email,
                      label: `${r.fullname} (${r.email})`
                    }))}
                    className={`${FIELD_CLASS} mt-1`}
                  />
                </label>
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Catatan untuk Reviewer (Opsional)
                  <input
                    type="text"
                    maxLength="1000"
                    value={reviewComment}
                    onChange={(e) => setDraft({ reviewComment: e.target.value })}
                    placeholder="Contoh: Mohon tinjau struktur materi & evaluasi course ini..."
                    className={`${FIELD_CLASS} mt-1`}
                  />
                </label>
              </div>
            )}
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={busy} loading={busy} icon={<Plus className="size-4" />} className="w-full sm:w-auto sm:min-w-56">
            {effectivePublishMode === 'publish_now'
              ? 'Buat & Langsung Publish ke Student'
              : effectivePublishMode === 'submit_review'
                ? 'Buat Course & Ajukan ke Reviewer'
                : 'Simpan sebagai Draft & Tambah Konten'}
          </Button>
        </div>
      </form>

      {/* Modal Tambah / Edit Sesi Baru (sama persis dengan Kelola Course) */}
      <Modal
        isOpen={addSessionOpen}
        onClose={() => {
          setAddSessionOpen(false);
          setEditingSessionKey(null);
        }}
        title={editingSessionKey ? 'Edit Sesi Pembelajaran' : 'Tambah Sesi Baru'}
        subtitle="Pilih kategori sesi (Pretest, Modul, atau Posttest), lengkapi judul pertemuan, dan tentukan statusnya."
        maxWidth="2xl"
      >
        <form onSubmit={handleConfirmAddSession} data-persist-form={!editingSessionKey ? 'true' : undefined} className="space-y-4">
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
              1. Kategori Sesi *
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              {SESSION_CATEGORIES.map((cat) => {
                const isLimitReached =
                  (cat.id === 'pretest' && hasOtherPretestSession) ||
                  (cat.id === 'posttest' && hasOtherPosttestSession);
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
                    className={`flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition ${
                      isLimitReached
                        ? 'cursor-not-allowed border-outline/50 bg-surface-low/60 opacity-60 dark:border-slate-800 dark:bg-slate-800/40'
                        : active
                          ? 'cursor-pointer border-primary bg-primary/[0.06] ring-2 ring-primary/20 dark:bg-red-950/30'
                          : 'cursor-pointer border-outline/70 bg-surface-lowest hover:border-primary/40 dark:border-slate-700 dark:bg-slate-900'
                    }`}
                  >
                    <span
                      className={`grid size-8 place-items-center rounded-lg ${
                        active ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-slate-800'
                      }`}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-on-surface">{cat.label}</span>
                      {isLimitReached && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                          Sudah ada (Maks. 1)
                        </span>
                      )}
                    </span>
                    <span className="text-xs leading-snug text-muted">{cat.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block text-xs font-bold uppercase tracking-wider text-muted">
            2. Judul Sesi *
            <input
              type="text"
              required
              autoFocus
              maxLength="200"
              value={newSessionTitle}
              onChange={(e) => setNewSessionTitle(e.target.value)}
              placeholder={
                newSessionCategory === 'pretest'
                  ? 'Contoh: Pretest — Pemahaman Awal K3'
                  : newSessionCategory === 'posttest'
                    ? 'Contoh: Post Test — Evaluasi Akhir'
                    : 'Contoh: Modul 1: Pengenalan Keselamatan Kerja'
              }
              className={`${FIELD_CLASS} mt-1.5 font-normal normal-case tracking-normal`}
            />
          </label>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">
              3. Status Sesi *
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'active', label: 'Aktif (Siap Review)', desc: 'Muncul di Reviewer & Student saat dipublikasi.' },
                { id: 'draft', label: 'Draft', desc: 'Disembunyikan sementara dari Reviewer & Student.' }
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => setNewSessionStatus(st.id)}
                  className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                    newSessionStatus === st.id
                      ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/20'
                      : 'border-outline/70 bg-surface-lowest hover:border-primary/40'
                  }`}
                >
                  <span className="block text-xs font-bold text-on-surface">{st.label}</span>
                  <span className="mt-0.5 block text-[11px] text-muted">{st.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setAddSessionOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" icon={<Plus className="size-4" />}>
              {editingSessionKey ? 'Simpan Perubahan Sesi' : 'Tambahkan Sesi'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah / Edit Konten Materi */}
      <Modal
        isOpen={Boolean(materialModalState)}
        onClose={() => setMaterialModalState(null)}
        title={materialModalState?.matKey ? 'Detail & Edit Konten Materi' : 'Tambah Konten Materi'}
        subtitle="Lengkapi judul, tipe konten, waktu baca minimal, dan isi/file materi pembelajaran."
        maxWidth="3xl"
      >
        {materialModalState && (() => {
          const mForm = materialModalState.form;
          const needsFile = ['pdf', 'image', 'document', 'audio'].includes(mForm.type);
          const supportsOptionalFile = mForm.type === 'video';
          const attachedFile = materialModalState.file;
          const videoSource = materialModalState.videoSource || (attachedFile ? 'file' : 'url');
          const contentCards = [
            { value: 'text', label: 'Materi Teks', desc: 'Artikel & format kaya', Icon: FileText },
            { value: 'video', label: 'Video', desc: 'URL atau unggah langsung', Icon: Video },
            { value: 'pdf', label: 'Dokumen', desc: 'PDF, Word, PPT, Excel', Icon: Upload },
          ];
          return (
            <form onSubmit={handleSaveMaterialModal} data-persist-form={!materialModalState?.matKey ? 'true' : undefined} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
                <label className="block text-xs font-bold text-on-surface-variant">
                  Judul Materi <span className="text-primary">*</span>
                  <input
                    type="text"
                    required
                    autoFocus
                    maxLength="200"
                    value={mForm.title}
                    onChange={(e) =>
                      setMaterialModalState((prev) => ({
                        ...prev,
                        form: { ...prev.form, title: e.target.value }
                      }))
                    }
                    placeholder="Contoh: Pengenalan Prosedur LOTO"
                    className={`${FIELD_CLASS} mt-1.5`}
                  />
                </label>
                <label className="block text-xs font-bold text-on-surface-variant">
                  Waktu Baca &amp; Pahami (Menit)
                  <input
                    type="number"
                    min="0"
                    max="180"
                    value={mForm.minReadMinutes ?? 1}
                    onChange={(e) =>
                      setMaterialModalState((prev) => ({
                        ...prev,
                        form: { ...prev.form, minReadMinutes: Number(e.target.value) }
                      }))
                    }
                    className={`${FIELD_CLASS} mt-1.5 font-semibold tabular-nums`}
                  />
                  <span className="mt-1 block text-[11px] font-normal text-muted">
                    Durasi wajib sebelum tombol Tandai Selesai aktif (0 = tanpa batas).
                  </span>
                </label>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-on-surface-variant">
                  Pilih Tipe Konten <span className="text-primary">*</span>
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {contentCards.map((t) => {
                    const isSelected = mForm.type === t.value;
                    const IconComp = t.Icon;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        data-dls-action-ignore="true"
                        onClick={() =>
                          setMaterialModalState((prev) => ({
                            ...prev,
                            file: null,
                            form: { ...prev.form, type: t.value }
                          }))
                        }
                        className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                          isSelected
                            ? 'border-primary bg-primary/10 text-primary ring-2 ring-primary/20 dark:bg-red-950/40 dark:text-red-300'
                            : 'border-outline/50 bg-surface-lowest text-on-surface-variant hover:border-outline-strong hover:bg-surface-low dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <span
                          className={`grid size-9 shrink-0 place-items-center rounded-lg ${
                            isSelected
                              ? 'bg-primary text-white'
                              : 'bg-surface-low text-muted dark:bg-slate-800'
                          }`}
                        >
                          <IconComp className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-xs font-bold leading-tight">{t.label}</span>
                          <span className="mt-0.5 block text-[11px] font-normal text-muted">{t.desc}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {mForm.type === 'text' ? (
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-on-surface-variant">
                    Isi Materi Teks Pembelajaran <span className="text-primary">*</span>
                    <span className="ml-1 font-normal text-muted">
                      (Mendukung heading, tabel, format teks, dan gambar)
                    </span>
                  </label>
                  <div className="min-h-[280px]">
                    <TinyEditor
                      value={mForm.content}
                      onChange={(val) =>
                        setMaterialModalState((prev) => ({
                          ...prev,
                          form: { ...prev.form, content: val }
                        }))
                      }
                    />
                  </div>
                </div>
              ) : mForm.type === 'link' ? (
                <label className="block text-xs font-bold text-on-surface-variant">
                  URL Tautan HTTPS <span className="text-primary">*</span>
                  <input
                    type="url"
                    value={mForm.content}
                    onChange={(e) =>
                      setMaterialModalState((prev) => ({
                        ...prev,
                        form: { ...prev.form, content: e.target.value }
                      }))
                    }
                    placeholder="https://..."
                    className={`${FIELD_CLASS} mt-1.5`}
                  />
                </label>
              ) : (
                <div className="space-y-3">
                  {supportsOptionalFile && (
                    <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 dark:border-primary/30 dark:bg-primary/10">
                      <p className="mb-2 text-xs font-bold text-on-surface-variant">
                        Pilih Sumber Video <span className="text-primary">*</span>
                      </p>
                      <div className="grid max-w-lg grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          data-dls-action-ignore="true"
                          onClick={() =>
                            setMaterialModalState((prev) => ({
                              ...prev,
                              videoSource: 'url',
                              file: null
                            }))
                          }
                          className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                            videoSource === 'url'
                              ? 'bg-primary text-white shadow-xs'
                              : 'border border-outline bg-surface-lowest text-on-surface-variant hover:bg-surface-low dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          <PlayCircle className="size-4" />
                          URL Video (YouTube / Link)
                        </button>
                        <button
                          type="button"
                          data-dls-action-ignore="true"
                          onClick={() =>
                            setMaterialModalState((prev) => ({
                              ...prev,
                              videoSource: 'file',
                              form: { ...prev.form, content: '' }
                            }))
                          }
                          className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                            videoSource === 'file'
                              ? 'bg-primary text-white shadow-xs'
                              : 'border border-outline bg-surface-lowest text-on-surface-variant hover:bg-surface-low dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          <Film className="size-4" />
                          Unggah File Video
                        </button>
                      </div>
                    </div>
                  )}
                  {supportsOptionalFile && videoSource === 'url' && (
                    <label className="block text-xs font-bold text-on-surface-variant">
                      URL Video (YouTube / Link) <span className="text-primary">*</span>
                      <input
                        type="url"
                        value={mForm.content}
                        onChange={(e) =>
                          setMaterialModalState((prev) => ({
                            ...prev,
                            form: { ...prev.form, content: e.target.value }
                          }))
                        }
                        placeholder="https://www.youtube.com/watch?v=..."
                        className={`${FIELD_CLASS} mt-1.5`}
                      />
                    </label>
                  )}
                  {(!supportsOptionalFile || videoSource === 'file') && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-outline bg-surface-low px-3.5 text-xs font-semibold text-on-surface transition hover:border-primary hover:text-primary dark:border-slate-700 dark:bg-slate-800">
                        <Upload className="size-4 text-primary" />
                        <span>
                          {attachedFile
                            ? attachedFile.name
                            : needsFile
                              ? `Pilih File ${mForm.type.toUpperCase()} *`
                              : 'Unggah File Video (MP4 / WebM / MOV) *'}
                        </span>
                        <input
                          type="file"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setMaterialModalState((prev) => ({
                            ...prev,
                            file: f,
                            form: {
                              ...prev.form,
                              title: String(prev.form.title || '').trim() ? prev.form.title : f.name.replace(/\.[^.]+$/, '')
                            }
                          }));
                        }}
                      />
                    </label>
                    {attachedFile && (
                      <button
                        type="button"
                        onClick={() => setMaterialModalState((prev) => ({ ...prev, file: null }))}
                        className="text-xs font-semibold text-red-600 hover:underline"
                      >
                        Hapus File
                      </button>
                    )}
                  </div>
                  )}
                  {mForm.type === 'video' && (attachedFile || mForm.content) && (
                    <VideoPreviewBox
                      file={attachedFile}
                      url={!attachedFile ? mForm.content : ''}
                      onClearFile={() => setMaterialModalState((prev) => ({ ...prev, file: null }))}
                    />
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-slate-800">
                <Button type="button" variant="outline" onClick={() => setMaterialModalState(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" icon={<CheckCircle2 className="size-4" />}>
                  Simpan Konten Materi
                </Button>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Modal Kelola Soal Pretest / Quiz Modul / Post Test (dengan Template, Import, Export & Tabel Rapi) */}
      <Modal
        isOpen={Boolean(activeQuizModalSession)}
        onClose={() => setQuizModalSessionKey(null)}
        title={
          activeQuizModalSession
            ? `Kelola Soal ${
                activeQuizModalSession.sessionCategory === 'pretest'
                  ? 'Pretest'
                  : activeQuizModalSession.sessionCategory === 'posttest'
                    ? 'Post Test'
                    : 'Quiz Modul'
              } — ${activeQuizModalSession.title}`
            : ''
        }
        subtitle="Tambahkan soal manual atau import dari template Excel (.xlsx / .csv). Total skor seluruh soal wajib tepat 100."
        maxWidth="5xl"
      >
        {activeQuizModalSession && (
          <div className="space-y-4">
            <PostTestEditor
              modeLabel={
                activeQuizModalSession.sessionCategory === 'pretest'
                  ? 'Pretest'
                  : activeQuizModalSession.sessionCategory === 'posttest'
                    ? 'Post Test'
                    : 'Quiz Modul'
              }
              value={
                activeQuizModalSession.quiz ||
                createDefaultQuizState(
                  activeQuizModalSession.sessionCategory === 'pretest'
                    ? 'Pretest'
                    : activeQuizModalSession.sessionCategory === 'posttest'
                      ? 'Post Test'
                      : `Quiz ${activeQuizModalSession.title}`
                )
              }
              onChange={(nextQuiz) => updateSession(activeQuizModalSession.key, { quiz: nextQuiz, hasQuiz: true })}
            />
            <div className="flex justify-end border-t border-outline/40 pt-3 dark:border-slate-800">
              <Button type="button" variant="primary" onClick={() => setQuizModalSessionKey(null)}>
                Selesai Kelola Soal
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
