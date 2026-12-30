import { BookOpen, ClipboardCheck, HelpCircle } from 'lucide-react';

export { FIELD_CLASS } from '../../../constants/form-classes';
export const CREATE_COURSE_DRAFT_KEY = 'dls_draft_create_course_v3';

export const SESSION_CATEGORIES = [
  {
    id: 'pretest',
    label: 'Pretest',
    desc: 'Evaluasi awal sebelum materi modul dimulai.',
    Icon: HelpCircle,
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    id: 'modul',
    label: 'Modul',
    desc: 'Sesi pembelajaran inti berisi materi & quiz modul.',
    Icon: BookOpen,
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    id: 'posttest',
    label: 'Posttest',
    desc: 'Evaluasi akhir setelah seluruh modul selesai.',
    Icon: ClipboardCheck,
    badge: 'bg-red-50 text-red-700 border-red-200',
  },
];

// Creates default configuration for a new Pretest, Quiz Modul, or Post Test.
export function createDefaultQuizState(label = 'Post Test') {
  return {
    title: label,
    description: '',
    passingScore: 75,
    maxTabViolations: 3,
    status: 'published',
    questions: [],
  };
}

// Creates a blank draft material row inside a module session.
export function createEmptyMaterial(seq = 1) {
  return {
    key: `mat-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 6)}`,
    title: '',
    type: 'text',
    minReadMinutes: 1,
    content: '',
  };
}

function resolveDefaultSessionTitle(seq, category, titleOverride) {
  if (titleOverride) return titleOverride;
  if (category === 'pretest') return 'Pretest — Evaluasi Awal';
  if (category === 'posttest') return 'Post Test — Evaluasi Akhir';
  return seq === 1 ? 'Modul 1: Pengenalan & Materi Utama' : `Modul ${seq}`;
}

function resolveDefaultSessionQuizTitle(category, defaultTitle) {
  if (category === 'pretest') return 'Pretest';
  if (category === 'posttest') return 'Post Test Evaluasi Akhir';
  return `Quiz ${defaultTitle}`;
}

// Creates an initial session object matching the selected category.
export function createEmptySession(seq = 1, category = 'modul', titleOverride = '', status = 'active') {
  const defaultTitle = resolveDefaultSessionTitle(seq, category, titleOverride);
  return {
    key: `sess-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 6)}`,
    title: defaultTitle,
    sessionCategory: category,
    status,
    materials: [],
    hasQuiz: category === 'pretest' || category === 'posttest',
    quiz: createDefaultQuizState(resolveDefaultSessionQuizTitle(category, defaultTitle)),
  };
}

// Builds initial persistent localStorage draft shape for course creation.
export function createInitialCourseDraft() {
  return {
    courseCode: '',
    title: '',
    category: 'Wajib',
    targetDivision: '',
    trainerNpk: '',
    description: '',
    enrollmentScope: 'all',
    targetStudentNpks: [],
    targetStudentBulkText: '',
    sessions: [createEmptySession(1)],
    publishMode: 'draft',
    reviewerEmail: '',
    reviewComment: '',
  };
}

// Normalizes and filters draft quiz questions into the backend API payload shape.
export function normalizeQuizQuestionsForApi(rawQuestions) {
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
          points: Number(q.points ?? 10),
        };
      }
      return {
        questionType: qType,
        text: qText,
        imagePath: q.imagePath || null,
        options: [],
        correctOption: 0,
        answerKey: String(q.answerKey || '').trim() || null,
        points: Number(q.points ?? 10),
      };
    })
    .filter(Boolean);
}

// Validates a staged material row against its uploaded File map.
export function validateMaterialDraftPayload(mat, materialFiles) {
  const cleanTitle = String(mat.title || '').trim();
  const cleanContent = String(mat.content || '').trim();
  const file = materialFiles[mat.key] || null;
  if (cleanTitle.length < 2) return 'Judul materi minimal 2 karakter.';
  if (mat.type === 'text' && cleanContent.length < 5) return `Materi "${cleanTitle}": isi teks minimal 5 karakter.`;
  if (mat.type === 'link' && !/^https:\/\//i.test(cleanContent))
    return `Materi "${cleanTitle}": masukkan URL HTTPS yang valid.`;
  if (
    mat.type === 'video' &&
    !file &&
    !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)/i.test(cleanContent)
  ) {
    return `Materi "${cleanTitle}": unggah file video atau masukkan link YouTube HTTPS yang valid.`;
  }
  if (['pdf', 'image', 'document', 'audio'].includes(mat.type) && !file) {
    return `Materi "${cleanTitle}": unggah file bertipe ${mat.type.toUpperCase()} terlebih dahulu.`;
  }
  return null;
}
