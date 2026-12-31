import PropTypes from 'prop-types';
import { CheckCircle2, ClipboardCheck, Pencil, Plus } from 'lucide-react';
import Button from '../../../../components/Button';
import Modal from '../../../../components/Modal';
import StatusBadge from '../../../../components/StatusBadge';

function renderQuizDetailQuestions(loading, questions) {
  if (loading) {
    return (
      <div className="space-y-2 py-4">
        {[1, 2].map((idx) => (
          <div key={idx} className="h-16 animate-pulse rounded-lg bg-surface-container" />
        ))}
      </div>
    );
  }
  if (!questions?.length) {
    return (
      <div className="rounded-lg border border-dashed border-outline/60 p-4 text-center text-xs text-muted">
        Rincian butir soal belum dimuat. Buka editor untuk meninjau opsi soal.
      </div>
    );
  }
  const questionRows = questions.map((q, qIdx) => ({
    q,
    qIdx,
    rowKey: q.question_id || q.id || `detail-q-${qIdx + 1}`,
    optionRows: (Array.isArray(q.options) ? q.options : []).map((opt, oIdx) => ({
      opt,
      oIdx,
      letter: String.fromCodePoint(65 + oIdx),
      optKey: `detail-opt-${qIdx}-${String.fromCodePoint(65 + oIdx)}`,
    })),
  }));
  return (
    <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
      {questionRows.map(({ q, qIdx, rowKey, optionRows }) => (
        <div
          key={rowKey}
          className="rounded-lg border border-outline/40 bg-surface-low/80 p-3.5 text-xs dark:border-[#2e2e2e] dark:bg-[#242424]/40"
        >
          <p className="font-semibold text-on-surface">
            <span className="text-primary font-bold">#{qIdx + 1}. </span>
            {q.text}
          </p>
          <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {optionRows.map(({ opt, oIdx, letter, optKey }) => {
              const isCorrect = Number(q.correct_option) === oIdx;
              return (
                <div
                  key={optKey}
                  className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs ${
                    isCorrect
                      ? 'border border-emerald-300 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border border-outline/30 bg-white text-muted dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                  }`}
                >
                  <span className="font-mono font-bold">{letter}.</span>
                  <span className="truncate">{opt}</span>
                  {isCorrect && (
                    <CheckCircle2 className="ml-auto size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// Read-only detail modal displaying quiz thresholds, attempt counts, and question answer keys.
export default function QuizDetailModal({ course, details, loading, canManageQuiz, onClose, onEdit }) {
  if (!course) return null;

  return (
    <Modal isOpen={Boolean(course)} onClose={onClose} title="Detail Quiz Course" maxWidth="3xl">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3 rounded-lg border border-outline/40 bg-surface-low p-4 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <div className="min-w-0">
            <span className="inline-block rounded-md bg-surface-container px-2 py-0.5 font-mono text-xs font-bold text-on-surface-variant">
              {course.course_code}
            </span>
            <h4 className="mt-1.5 font-bold text-on-surface">{course.title}</h4>
            {course.quiz?.title && (
              <p className="mt-0.5 text-xs text-muted">
                Judul: <span className="font-semibold text-on-surface">{course.quiz.title}</span>
              </p>
            )}
          </div>
          <StatusBadge
            status={course.quiz?.status || 'not_created'}
            label={{ published: 'Terbit', draft: 'Draft', inactive: 'Nonaktif' }[course.quiz?.status] || 'Belum Dibuat'}
          />
        </div>

        {course.quiz ? (
          <>
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-outline/40 bg-surface-low p-3.5 text-xs sm:grid-cols-4 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
              <div>
                <span className="text-muted">Nilai Kelulusan</span>
                <strong className="mt-0.5 block font-mono text-sm font-bold text-primary">
                  {Number(course.quiz.passing_score || 75).toLocaleString('id-ID')}
                </strong>
              </div>
              <div>
                <span className="text-muted">Jumlah Soal</span>
                <strong className="mt-0.5 block font-mono text-sm font-bold text-on-surface">
                  {course.quiz.question_count ?? 0} soal
                </strong>
              </div>
              <div>
                <span className="text-muted">Total Dikerjakan</span>
                <strong className="mt-0.5 block font-mono text-sm font-bold text-on-surface">
                  {course.quiz.attempt_count ?? 0} peserta
                </strong>
              </div>
              <div>
                <span className="text-muted">Terakhir Diperbarui</span>
                <strong className="mt-0.5 block text-xs font-semibold text-on-surface">
                  {course.quiz.updated_at ? new Date(course.quiz.updated_at).toLocaleDateString('id-ID') : '—'}
                </strong>
              </div>
            </div>

            {details?.description && (
              <div>
                <span className="text-xs font-semibold text-muted">Petunjuk / Deskripsi:</span>
                <p className="mt-1 rounded-lg border border-outline/40 bg-white p-3 text-xs leading-relaxed text-on-surface dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
                  {details.description}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Daftar Pertanyaan ({details?.questions?.length || course.quiz.question_count || 0})
                </span>
                {loading && <span className="text-xs text-muted">Memuat pertanyaan...</span>}
              </div>

              {renderQuizDetailQuestions(loading, details?.questions)}
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-dashed border-outline/60 p-6 text-center text-sm text-muted">
            <ClipboardCheck className="mx-auto size-8 text-muted/60" />
            <p className="mt-2 font-medium">Belum ada quiz yang dikonfigurasi untuk kursus ini.</p>
            <p className="mt-0.5 text-xs">Klik tombol Buat Quiz untuk membuat soal evaluasi bagi peserta.</p>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
          {canManageQuiz && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={course.quiz ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />}
              onClick={() => onEdit(course)}
            >
              {course.quiz ? 'Edit Quiz' : 'Buat Quiz'}
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </Modal>
  );
}

QuizDetailModal.propTypes = {
  course: PropTypes.shape({
    course_code: PropTypes.string,
    title: PropTypes.string,
    quiz: PropTypes.shape({
      title: PropTypes.string,
      status: PropTypes.string,
      passing_score: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      question_count: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      attempt_count: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      updated_at: PropTypes.string,
    }),
  }),
  details: PropTypes.shape({
    description: PropTypes.string,
    questions: PropTypes.array,
  }),
  loading: PropTypes.bool,
  canManageQuiz: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
};
