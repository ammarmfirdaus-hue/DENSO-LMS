import PropTypes from 'prop-types';
import { CheckCircle2, XCircle } from 'lucide-react';
import { API_BASE } from '../../../../api/client';
import StudentAnswerFilePreview from './StudentAnswerFilePreview';

const QUESTION_TYPE_LABELS = {
  essay: 'Essay',
  file_upload: 'Upload File',
  pg: 'Pilihan Ganda',
};

function resolveQuestionImageUrl(imagePath) {
  if (!imagePath) return '';
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  let base = String(API_BASE || '');
  while (base.endsWith('/')) base = base.slice(0, -1);
  const pathSuffix = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return `${base}${pathSuffix}`;
}

function getManualVerdictStatusText(verdict, points) {
  if (verdict === true) return `Benar (+${points})`;
  if (verdict === false) return 'Salah (0)';
  return 'Belum Dikoreksi';
}

function getPgOptionClass(isSelected, isCorrectOpt) {
  if (isSelected && isCorrectOpt) {
    return 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200';
  }
  if (isSelected && !isCorrectOpt) {
    return 'border-red-400 bg-red-50 font-semibold text-red-900 dark:border-red-700 dark:bg-red-950/40 dark:text-red-200';
  }
  if (isCorrectOpt) {
    return 'border-emerald-300 bg-emerald-50/50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300';
  }
  return 'border-outline/50 bg-surface-low/40 text-muted dark:border-[#2e2e2e] dark:bg-[#242424]/40';
}

function getPgOptionTag(isSelected, isCorrectOpt) {
  if (isSelected && isCorrectOpt) return 'Dipilih · Benar';
  if (isSelected) return 'Dipilih Student';
  return isCorrectOpt ? 'Kunci Benar' : '';
}

function QuestionVerdictControls({ q, questionResults, canEditGrades, onSetVerdict }) {
  const pts = Number(q.points ?? 10);
  if (q.question_type === 'pg') {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${q.is_correct ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'}`}
      >
        {q.is_correct ? (
          <>
            <CheckCircle2 className="size-3.5" /> Benar (+{pts})
          </>
        ) : (
          <>
            <XCircle className="size-3.5" /> Salah (0)
          </>
        )}
      </span>
    );
  }
  if (!canEditGrades) {
    return (
      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
        {getManualVerdictStatusText(questionResults[String(q.question_id)], pts)}
      </span>
    );
  }
  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        data-dls-action-ignore="true"
        onClick={() => onSetVerdict(q.question_id, true)}
        className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition ${
          questionResults[String(q.question_id)] === true
            ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs'
            : 'border-emerald-300 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100'
        }`}
      >
        <CheckCircle2 className="size-3.5" />
        <span>Benar (+{pts})</span>
      </button>
      <button
        type="button"
        data-dls-action-ignore="true"
        onClick={() => onSetVerdict(q.question_id, false)}
        className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition ${
          questionResults[String(q.question_id)] === false
            ? 'border-red-600 bg-red-600 text-white shadow-2xs'
            : 'border-red-300 bg-red-50/70 text-red-700 hover:bg-red-100'
        }`}
      >
        <XCircle className="size-3.5" />
        <span>Salah (0)</span>
      </button>
    </div>
  );
}

QuestionVerdictControls.propTypes = {
  q: PropTypes.object.isRequired,
  questionResults: PropTypes.object.isRequired,
  canEditGrades: PropTypes.bool,
  onSetVerdict: PropTypes.func.isRequired,
};

function QuestionAnswerSection({ q, ans, isAutoSubmit }) {
  if (q.question_type === 'pg') {
    const optionItems = (q.options || []).map((opt, pos) => ({
      opt,
      pos,
      letter: String.fromCodePoint(65 + pos),
      optionKey: `${q.question_id}-opt-${String.fromCodePoint(65 + pos)}`,
    }));
    return (
      <div className="space-y-2">
        {ans.selectedIndex == null && (
          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            Student belum memilih jawaban untuk soal ini{isAutoSubmit ? ' (terhenti karena Auto-Submit)' : ''}.
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {optionItems.map((item) => {
            const isSelected = ans.selectedIndex === item.pos;
            const isCorrectOpt = Number(q.correct_option) === item.pos;
            return (
              <div
                key={item.optionKey}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${getPgOptionClass(isSelected, isCorrectOpt)}`}
              >
                <span>
                  <strong>{item.letter}.</strong> {item.opt}
                </span>
                <span className="shrink-0 text-[10px] font-bold uppercase">
                  {getPgOptionTag(isSelected, isCorrectOpt)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  if (q.question_type === 'essay') {
    const emptyText = isAutoSubmit ? '(Tidak dijawab — Auto-Submit)' : '(Tidak ada jawaban)';
    return (
      <div className="space-y-2.5">
        <div className="rounded-xl border border-outline/60 bg-surface-low/50 p-3.5 dark:border-[#3f3f3f] dark:bg-[#242424]/40">
          <span className="block text-[10.5px] font-bold uppercase tracking-wider text-muted">Jawaban Student</span>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-on-surface">
            {ans.text || <em className="text-muted">{emptyText}</em>}
          </p>
        </div>
        {q.answer_key && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
            <strong>Kunci / Pedoman Jawaban:</strong> {q.answer_key}
          </div>
        )}
      </div>
    );
  }
  if (q.question_type === 'file_upload') {
    return (
      <div className="space-y-2.5">
        <StudentAnswerFilePreview answer={ans} />
        {q.answer_key && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
            <strong>Catatan / Pedoman Penilaian:</strong> {q.answer_key}
          </div>
        )}
      </div>
    );
  }
  return null;
}

QuestionAnswerSection.propTypes = {
  q: PropTypes.object.isRequired,
  ans: PropTypes.object.isRequired,
  isAutoSubmit: PropTypes.oneOfType([PropTypes.bool, PropTypes.number]),
};

// Displays individual quiz questions, student answers (PG, Essay, File Upload), and manual verdict buttons.
export default function AttemptQuestionList({ activeAttempt, questionResults, canEditGrades, onSetVerdict }) {
  return (
    <div className="space-y-4">
      {(activeAttempt.questions || []).map((q, idx) => {
        const ans = q.student_answer || {};
        const typeLabel = QUESTION_TYPE_LABELS[q.question_type] || QUESTION_TYPE_LABELS.pg;
        return (
          <div
            key={q.question_id}
            className="rounded-xl border border-outline/60 bg-surface-lowest p-4 sm:p-5 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 font-mono text-xs font-bold text-primary">
                  {idx + 1}
                </span>
                <div>
                  <span className="inline-block rounded-full border border-outline/60 bg-surface-low px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted dark:border-[#3f3f3f] dark:bg-[#242424]">
                    {typeLabel}
                  </span>
                  <p className="mt-1 text-sm font-semibold leading-relaxed text-on-surface">{q.question_text}</p>
                  {q.image_path && (
                    <div className="mt-2.5 overflow-hidden rounded-lg border border-outline/60 bg-white p-1.5 dark:border-[#3f3f3f] dark:bg-[#121212]">
                      <img
                        src={resolveQuestionImageUrl(q.image_path)}
                        alt={`Gambar soal ${idx + 1}`}
                        loading="lazy"
                        className="max-h-48 max-w-full rounded object-contain"
                      />
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-outline/60 bg-surface-low px-2.5 py-1 font-mono text-[11px] font-bold text-on-surface-variant dark:border-[#3f3f3f] dark:bg-[#242424]">
                  Bobot: {Number(q.points ?? 10)} poin
                </span>
                <QuestionVerdictControls
                  q={q}
                  questionResults={questionResults}
                  canEditGrades={canEditGrades}
                  onSetVerdict={onSetVerdict}
                />
              </div>
            </div>

            <div className="mt-3.5 pl-0 sm:pl-10">
              <QuestionAnswerSection q={q} ans={ans} isAutoSubmit={activeAttempt.is_auto_submit} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

AttemptQuestionList.propTypes = {
  activeAttempt: PropTypes.shape({
    questions: PropTypes.array,
    is_auto_submit: PropTypes.oneOfType([PropTypes.bool, PropTypes.number]),
  }).isRequired,
  questionResults: PropTypes.object.isRequired,
  canEditGrades: PropTypes.bool,
  onSetVerdict: PropTypes.func.isRequired,
};
