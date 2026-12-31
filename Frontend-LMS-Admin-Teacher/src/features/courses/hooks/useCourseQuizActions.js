import { useState } from 'react';
import { api } from '../../../api/client';
import showAlert from '../../../utils/alert';
import { emptyPostTestQuestion } from '../../quizzes/components/PostTestEditor';
import { normalizeQuizQuestions } from '../utils/courseDetailUtils';

// Manages Post Test and per-module / Pretest quiz draft state and persistence.
export function useCourseQuizActions({ detail, setBusy, load }) {
  const [postTest, setPostTest] = useState({
    title: 'Post Test Evaluasi Akhir',
    description: '',
    passingScore: 75,
    maxTabViolations: 3,
    status: 'published',
    questions: [emptyPostTestQuestion()],
  });
  const [hasExistingQuiz, setHasExistingQuiz] = useState(false);
  const [moduleQuizzes, setModuleQuizzes] = useState({});
  const [moduleQuizModalSession, setModuleQuizModalSession] = useState(null);
  const [moduleQuizDraft, setModuleQuizDraft] = useState({
    title: 'Quiz Modul',
    description: '',
    passingScore: 75,
    maxTabViolations: 3,
    status: 'published',
    questions: [],
  });

  // Syncs local quiz editors from the latest course detail API response.
  function hydrateQuizzes(response) {
    setModuleQuizzes(response.moduleQuizzes || {});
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
              points: Number(q.points ?? 10),
            }))
          : [],
      });
    } else {
      setHasExistingQuiz(false);
    }
  }

  // Validates non-empty questions and exact 100-point total before persisting the course Post Test.
  async function savePostTest() {
    const validQuestions = normalizeQuizQuestions(postTest.questions);
    if (!validQuestions.length) {
      void showAlert.warning('Post Test Belum Lengkap', 'Tambahkan minimal satu soal menggunakan tombol Tambah Soal.');
      return;
    }
    const totalPoints = Math.round(validQuestions.reduce((acc, q) => acc + Number(q.points || 0), 0) * 100) / 100;
    if (Math.abs(totalPoints - 100) > 0.01) {
      void showAlert.warning(
        'Total Skor Post Test Harus Tepat 100',
        `Total bobot skor soal Post Test saat ini ${totalPoints}. Seluruh soal wajib berjumlah tepat 100 poin (misalnya 2 soal masing-masing 50 poin) sebelum disimpan.`
      );
      return;
    }
    const maxViol = Number(postTest.maxTabViolations ?? 3);
    if (!Number.isInteger(maxViol) || maxViol < 0 || maxViol > 20) {
      void showAlert.warning(
        'Batas Peringatan Tidak Valid',
        'Maksimal peringatan pelanggaran Post Test harus bilangan bulat 0 sampai 20.'
      );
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
          questions: validQuestions,
        }),
      });
      void showAlert.success('Post Test Tersimpan', 'Post Test tahap akhir kursus berhasil disimpan.');
      await load();
    } catch (e) {
      void showAlert.error('Gagal Menyimpan Post Test', e.message);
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
          points: Number(q.points ?? 10),
        })),
      });
    } else {
      setModuleQuizDraft({
        title: `Quiz ${session.title}`,
        description: '',
        passingScore: 75,
        maxTabViolations: 3,
        status: 'published',
        questions: [],
      });
    }
  }

  async function saveModuleQuiz() {
    if (!moduleQuizModalSession) return;
    const validQuestions = normalizeQuizQuestions(moduleQuizDraft.questions);
    if (!validQuestions.length) {
      void showAlert.warning('Quiz Modul Belum Lengkap', 'Tambahkan minimal satu soal menggunakan tombol Tambah Soal.');
      return;
    }
    const totalPoints = Math.round(validQuestions.reduce((acc, q) => acc + Number(q.points || 0), 0) * 100) / 100;
    const quizKindLabel =
      String(moduleQuizModalSession.session_category || '').toLowerCase() === 'pretest' ? 'Pretest' : 'Quiz Modul';
    if (Math.abs(totalPoints - 100) > 0.01) {
      void showAlert.warning(
        `Total Skor ${quizKindLabel} Harus Tepat 100`,
        `Total bobot skor soal ${quizKindLabel} saat ini ${totalPoints}. Seluruh soal wajib berjumlah tepat 100 poin (misalnya 2 soal masing-masing 50 poin) sebelum disimpan.`
      );
      return;
    }
    const maxViol = Number(moduleQuizDraft.maxTabViolations ?? 3);
    if (!Number.isInteger(maxViol) || maxViol < 0 || maxViol > 20) {
      void showAlert.warning(
        'Batas Peringatan Tidak Valid',
        `Maksimal peringatan pelanggaran ${quizKindLabel} harus bilangan bulat 0 sampai 20.`
      );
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
          questions: validQuestions,
        }),
      });
      void showAlert.success('Quiz Modul Tersimpan', `Quiz untuk "${moduleQuizModalSession.title}" berhasil disimpan.`);
      setModuleQuizModalSession(null);
      await load();
    } catch (e) {
      void showAlert.error('Gagal Menyimpan Quiz Modul', e.message);
    } finally {
      setBusy(false);
    }
  }

  return {
    postTest,
    setPostTest,
    hasExistingQuiz,
    moduleQuizzes,
    moduleQuizModalSession,
    setModuleQuizModalSession,
    moduleQuizDraft,
    setModuleQuizDraft,
    hydrateQuizzes,
    savePostTest,
    openModuleQuizModal,
    saveModuleQuiz,
  };
}
