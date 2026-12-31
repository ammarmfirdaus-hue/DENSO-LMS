import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { ClipboardCheck } from 'lucide-react';
import { api } from '../../../api/client';
import Modal from '../../../components/Modal';
import showAlert from '../../../utils/alert';
import AttemptQuestionList from './quiz-answers/AttemptQuestionList';
import AttemptSummaryForm from './quiz-answers/AttemptSummaryForm';

const readGradeDraft = (attemptId) => {
  if (!attemptId) return null;
  try {
    const raw = localStorage.getItem(`dls_draft_grade_attempt_${attemptId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeGradeDraft = (attemptId, payload) => {
  if (!attemptId) return;
  try {
    localStorage.setItem(`dls_draft_grade_attempt_${attemptId}`, JSON.stringify(payload));
  } catch {}
};

const removeGradeDraft = (attemptId) => {
  if (!attemptId) return;
  try {
    localStorage.removeItem(`dls_draft_grade_attempt_${attemptId}`);
  } catch {}
};

function buildInitialQuestionResultsMap(activeAttempt, saved) {
  const initialMap = {};
  (activeAttempt.questions || []).forEach((q) => {
    if (q.question_type === 'pg') initialMap[String(q.question_id)] = Boolean(q.is_correct);
    else if (q.is_correct === true || q.is_correct === false) initialMap[String(q.question_id)] = q.is_correct;
    else initialMap[String(q.question_id)] = null;
  });
  if (saved?.results && typeof saved.results === 'object') {
    Object.entries(saved.results).forEach(([k, v]) => {
      if (v === true || v === false) initialMap[k] = v;
    });
  }
  return initialMap;
}

function getAttemptTypeTag(att) {
  if (att.session_category === 'pretest') return 'Pretest';
  return att.quiz_type === 'module_quiz' ? 'Quiz Modul' : 'Post Test';
}

function renderQuizAnswersBody({
  loading,
  error,
  attempts,
  activeAttempt,
  setSelectedAttemptId,
  canEditGrades,
  computedStats,
  feedbackInput,
  setFeedbackInput,
  questionResults,
  setQuestionVerdict,
  saving,
  releasing,
  saveScoreAction,
}) {
  if (loading) {
    return <div className="grid min-h-48 place-items-center text-sm text-muted">Memuat jawaban ujian student...</div>;
  }
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
        {error}
      </div>
    );
  }
  if (!attempts.length) {
    return (
      <div className="rounded-xl border border-dashed border-outline/70 p-10 text-center">
        <ClipboardCheck className="mx-auto size-10 text-muted opacity-50" />
        <p className="mt-3 text-sm font-bold text-on-surface">Belum Ada Jawaban Ujian / Quiz</p>
        <p className="mt-1 text-xs text-muted">
          Student ini belum mengerjakan Pretest, Quiz Modul, atau Post Test pada kursus ini.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {attempts.length > 1 && (
        <div className="flex flex-wrap gap-2 border-b border-outline/40 pb-3 dark:border-[#2e2e2e]">
          {attempts.map((att) => {
            const active = att.attempt_id === activeAttempt?.attempt_id;
            const typeTag = getAttemptTypeTag(att);
            const autoSubmitBadgeClass = active
              ? 'bg-white/20 text-white'
              : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300';
            return (
              <button
                key={att.attempt_id}
                type="button"
                data-dls-action-ignore="true"
                onClick={() => setSelectedAttemptId(att.attempt_id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-primary text-white shadow-xs'
                    : 'border border-outline/60 bg-surface-lowest text-on-surface hover:border-primary/50 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                }`}
              >
                <span>
                  {typeTag}: {att.quiz_title}
                </span>
                <span className="font-mono opacity-85">({att.score})</span>
                {att.is_auto_submit && (
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${autoSubmitBadgeClass}`}>
                    Auto-Submit
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {activeAttempt && (
        <>
          <AttemptSummaryForm
            activeAttempt={activeAttempt}
            canEditGrades={canEditGrades}
            computedStats={computedStats}
            feedbackInput={feedbackInput}
            onFeedbackChange={(nextVal) => {
              setFeedbackInput(nextVal);
              if (activeAttempt?.attempt_id)
                writeGradeDraft(activeAttempt.attempt_id, { feedback: nextVal, results: questionResults });
            }}
            saving={saving}
            releasing={releasing}
            onSaveDraft={(e) => {
              e.preventDefault();
              void saveScoreAction(false);
            }}
            onRelease={() => void saveScoreAction(true)}
          />
          <AttemptQuestionList
            activeAttempt={activeAttempt}
            questionResults={questionResults}
            canEditGrades={canEditGrades}
            onSetVerdict={setQuestionVerdict}
          />
        </>
      )}
    </div>
  );
}

// Per-attempt grading modal for PG, essay, and file-upload answers with localStorage drafts and score release.
export default function StudentQuizAnswersModal({
  courseRow,
  canEditGrades,
  initialAttemptId = null,
  onClose,
  onScoreSaved,
}) {
  const [loading, setLoading] = useState(Boolean(courseRow));
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [selectedAttemptId, setSelectedAttemptId] = useState(null);
  const [feedbackInput, setFeedbackInput] = useState('');
  const [questionResults, setQuestionResults] = useState({});
  const [saving, setSaving] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [syncedAttemptKey, setSyncedAttemptKey] = useState('');

  const loadAttempts = useCallback(async () => {
    if (!courseRow) return;
    setLoading(true);
    setError('');
    try {
      const res = await api(
        `/grades/${encodeURIComponent(courseRow.student_npk)}/${encodeURIComponent(courseRow.course_code)}/quiz-answers`
      );
      setData(res);
      const list = res.attempts || [];
      if (list.length) {
        const preferred =
          (initialAttemptId && list.find((a) => Number(a.attempt_id) === Number(initialAttemptId))) || list[0];
        setSelectedAttemptId(preferred.attempt_id);
        setFeedbackInput(preferred.grader_feedback || courseRow.grade_feedback || '');
      } else {
        setSelectedAttemptId(null);
      }
    } catch (e) {
      setError(e.message || 'Gagal memuat jawaban ujian student.');
    } finally {
      setLoading(false);
    }
  }, [courseRow, initialAttemptId]);

  useEffect(() => {
    if (!courseRow) return undefined;
    let active = true;
    void (async () => {
      try {
        const res = await api(
          `/grades/${encodeURIComponent(courseRow.student_npk)}/${encodeURIComponent(courseRow.course_code)}/quiz-answers`
        );
        if (!active) return;
        setData(res);
        const list = res.attempts || [];
        if (list.length) {
          const preferred =
            (initialAttemptId && list.find((a) => Number(a.attempt_id) === Number(initialAttemptId))) || list[0];
          setSelectedAttemptId(preferred.attempt_id);
          setFeedbackInput(preferred.grader_feedback || courseRow.grade_feedback || '');
        } else {
          setSelectedAttemptId(null);
        }
        setError('');
      } catch (e) {
        if (active) setError(e.message || 'Gagal memuat jawaban ujian student.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [courseRow, initialAttemptId]);

  const attempts = data?.attempts || [];
  const activeAttempt = attempts.find((a) => a.attempt_id === selectedAttemptId) || attempts[0] || null;
  const attemptSyncKey = activeAttempt ? `${activeAttempt.attempt_id}:${courseRow?.grade_feedback || ''}` : '';

  if (activeAttempt && attemptSyncKey !== syncedAttemptKey) {
    setSyncedAttemptKey(attemptSyncKey);
    const saved = readGradeDraft(activeAttempt.attempt_id);
    setFeedbackInput(
      saved && typeof saved.feedback === 'string'
        ? saved.feedback
        : activeAttempt.grader_feedback || courseRow?.grade_feedback || ''
    );
    setQuestionResults(buildInitialQuestionResultsMap(activeAttempt, saved));
  } else if (!activeAttempt && syncedAttemptKey !== '') {
    setSyncedAttemptKey('');
  }

  const computedStats = (() => {
    const qs = activeAttempt?.questions || [];
    let totalScore = 0;
    let correctCount = 0;
    const ungradedIndices = [];
    qs.forEach((q, idx) => {
      const verdict = questionResults[String(q.question_id)];
      if (verdict === true) {
        totalScore += Number(q.points ?? 0);
        correctCount += 1;
      } else if (verdict !== false) ungradedIndices.push(idx + 1);
    });
    return {
      totalScore: Math.min(100, Number(totalScore.toFixed(2))),
      correctCount,
      totalQuestions: qs.length,
      ungradedIndices,
    };
  })();

  function setQuestionVerdict(questionId, isCorrect) {
    setQuestionResults((prev) => {
      const next = { ...prev, [String(questionId)]: Boolean(isCorrect) };
      if (activeAttempt?.attempt_id)
        writeGradeDraft(activeAttempt.attempt_id, { feedback: feedbackInput, results: next });
      return next;
    });
  }

  async function saveScoreAction(releaseScore = false) {
    if (!activeAttempt || !courseRow) return;
    if (releaseScore && computedStats.ungradedIndices.length > 0) {
      void showAlert.warning(
        'Koreksi Belum Lengkap',
        `Tentukan status Benar / Salah terlebih dahulu untuk soal nomor: ${computedStats.ungradedIndices.join(', ')} sebelum mempublikasikan nilai.`
      );
      return;
    }
    const cleanResults = {};
    Object.entries(questionResults).forEach(([k, v]) => {
      if (v === true || v === false) cleanResults[k] = v;
    });
    if (releaseScore) setReleasing(true);
    else setSaving(true);
    try {
      await api(
        `/grades/${encodeURIComponent(courseRow.student_npk)}/${encodeURIComponent(courseRow.course_code)}/quiz-attempts/${activeAttempt.attempt_id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            score: computedStats.totalScore,
            feedback: feedbackInput,
            questionResults: cleanResults,
            releaseScore,
          }),
        }
      );
      removeGradeDraft(activeAttempt.attempt_id);
      void showAlert.success(
        releaseScore ? 'Nilai Dipublikasikan ke Student' : 'Koreksi Nilai Disimpan',
        releaseScore
          ? `Skor akhir ${computedStats.totalScore} / 100 untuk ${activeAttempt.quiz_title} telah dipublikasikan beserta modal & notifikasi real-time ke student.`
          : `Hasil koreksi (skor sementara ${computedStats.totalScore} / 100) berhasil disimpan sebagai draft.`
      );
      await loadAttempts();
      onScoreSaved?.();
    } catch (err) {
      void showAlert.error('Gagal Menyimpan Nilai', err.message);
    } finally {
      setSaving(false);
      setReleasing(false);
    }
  }

  return (
    <Modal
      isOpen={Boolean(courseRow)}
      onClose={onClose}
      title="Kelola Jawaban Ujian / Quiz Student"
      subtitle={
        courseRow
          ? `${courseRow.student_name || courseRow.student_npk} (${courseRow.student_npk}) · ${courseRow.course_title || courseRow.course_code} (${courseRow.course_code})`
          : ''
      }
      maxWidth="5xl"
    >
      {renderQuizAnswersBody({
        loading,
        error,
        attempts,
        activeAttempt,
        setSelectedAttemptId,
        canEditGrades,
        computedStats,
        feedbackInput,
        setFeedbackInput,
        questionResults,
        setQuestionVerdict,
        saving,
        releasing,
        saveScoreAction,
      })}
    </Modal>
  );
}

StudentQuizAnswersModal.propTypes = {
  courseRow: PropTypes.shape({
    student_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    student_name: PropTypes.string,
    course_code: PropTypes.string,
    course_title: PropTypes.string,
    grade_feedback: PropTypes.string,
  }),
  canEditGrades: PropTypes.bool,
  initialAttemptId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onClose: PropTypes.func.isRequired,
  onScoreSaved: PropTypes.func,
};
