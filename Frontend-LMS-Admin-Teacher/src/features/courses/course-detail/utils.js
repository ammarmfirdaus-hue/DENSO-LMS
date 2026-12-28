import {
  File,
  FileBadge,
  FileText,
  Headphones,
  Image,
  Link2,
  PlayCircle
} from 'lucide-react';

export const STATUS_LABEL = {
  pending_admin: 'Menunggu admin',
  pending_review: 'Menunggu reviewer',
  approved: 'Disetujui reviewer',
  rejected: 'Perlu diperbaiki',
  published: 'Terbit untuk student'
};

export const INPUT_CLASS =
  'h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

export const TYPE_ICON = {
  text: FileText,
  pdf: FileBadge,
  video: PlayCircle,
  image: Image,
  document: File,
  audio: Headphones,
  link: Link2
};

// Extracts a privacy-enhanced YouTube embed URL from watch, share, or /embed links.
export function youtubeEmbed(value = '') {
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

// Strips blank/incomplete draft questions and clamps PG correctOption indices before saving.
export function normalizeQuizQuestions(rawQuestions = []) {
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

function findInvalidScoreQuizzes(activeSessions, modQuizzes, detail, hasPostTest) {
  const invalidScoreQuizzes = [];
  for (const s of activeSessions) {
    const qz = modQuizzes[String(s.session_id)];
    const questions = qz?.questions || [];
    if (!questions.length) continue;
    const sumPts = Math.round(questions.reduce((acc, q) => acc + Number(q.points ?? 0), 0) * 100) / 100;
    if (Math.abs(sumPts - 100) > 0.01) {
      const kindLabel = String(s.session_category || '').toLowerCase() === 'pretest' ? 'Pretest' : 'Quiz Modul';
      invalidScoreQuizzes.push(`${kindLabel} "${s.title}" (saat ini ${sumPts}/100)`);
    }
  }
  if (hasPostTest) {
    const ptPts = Math.round((detail.quiz.questions || []).reduce((acc, q) => acc + Number(q.points ?? 0), 0) * 100) / 100;
    if (Math.abs(ptPts - 100) > 0.01) {
      invalidScoreQuizzes.push(`Post Test (saat ini ${ptPts}/100)`);
    }
  }
  return invalidScoreQuizzes;
}

// Checks publish/review prerequisites: assigned teacher, active pretest, module material, post-test, and exact 100-point totals.
export function computeContentCompleteness(detail) {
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

  // Require every active quiz (Pretest, filled Module Quizzes, and Post Test) to sum to exactly 100 points.
  const invalidScoreQuizzes = findInvalidScoreQuizzes(activeSessions, modQuizzes, detail, hasPostTest);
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
}

// Formats an ISO timestamp using Indonesian locale with date and time.
export function formatDateTimeId(iso) {
  return iso
    ? new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : '—';
}

// Formats an ISO timestamp using Indonesian short date format.
export function formatDateId(iso) {
  return new Date(iso).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}
