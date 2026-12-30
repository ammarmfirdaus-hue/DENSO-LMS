import PropTypes from 'prop-types';
import { ArrowDown, ArrowUp, Edit3, FileText, ListChecks, Trash2, Upload } from 'lucide-react';
import ProgressiveImage from '../../../../components/ProgressiveImage';

const TYPE_META = {
  pg: { label: 'Pilihan Ganda', Icon: ListChecks, badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  essay: { label: 'Essay / Uraian', Icon: FileText, badge: 'bg-purple-50 text-purple-700 border-purple-200' },
  file_upload: { label: 'Upload File', Icon: Upload, badge: 'bg-amber-50 text-amber-800 border-amber-200' },
};

// Tabular question list with point badges, optional images, reorder controls, edit, and delete triggers.
export default function QuestionListTable({
  questions,
  modeLabel,
  disabled,
  resolveQuizImageUrl,
  onMoveQuestion,
  onEditQuestion,
  onRemoveQuestion,
}) {
  if (!questions.length) {
    return (
      <div className="rounded-xl border border-dashed border-outline/60 bg-surface-low/30 p-6 text-center dark:border-[#3f3f3f]">
        <p className="text-sm font-semibold text-on-surface">Belum ada soal {modeLabel}</p>
        <p className="mt-1 text-xs text-muted">
          Klik tombol <strong>Tambah Soal</strong> di atas untuk menambahkan soal Pilihan Ganda, Essay, atau Upload
          File.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-outline/70 bg-surface-lowest shadow-2xs dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
      <table className="w-full min-w-[680px] border-collapse text-center text-sm">
        <thead>
          <tr className="bg-[#f3f1ee] text-[11px] font-bold uppercase tracking-wider text-[#25292e] dark:bg-[#202020] dark:text-[#ededed]">
            <th className="w-12 px-3.5 py-3 text-center">No</th>
            <th className="w-36 px-3.5 py-3 text-center">Tipe Soal</th>
            <th className="px-3.5 py-3 text-center">Pertanyaan &amp; Kunci / Acuan</th>
            <th className="w-28 px-3.5 py-3 text-center">Skor</th>
            <th className="w-36 px-3.5 py-3 text-center">Aksi</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline/40 dark:divide-[#2e2e2e]">
          {questions
            .map((q, qIdx) => {
              const qType = q.questionType || q.question_type || 'pg';
              const meta = TYPE_META[qType] || TYPE_META.pg;
              const Icon = meta.Icon;
              const imgUrl = resolveQuizImageUrl(q.imagePath ?? q.image_path);
              const correctLetter = String.fromCodePoint(65 + Number(q.correctOption ?? q.correct_option ?? 0));
              return {
                q,
                qIdx,
                qType,
                meta,
                Icon,
                imgUrl,
                correctLetter,
                rowKey: q.questionId || q.question_id || q.id || `question-row-${qIdx + 1}`,
              };
            })
            .map(({ q, qIdx, qType, meta, Icon, imgUrl, correctLetter, rowKey }) => (
              <tr
                key={rowKey}
                className="align-middle transition-colors hover:bg-surface-low/60 dark:hover:bg-[#242424]/40"
              >
                <td className="px-3.5 py-3.5 text-center">
                  <span className="inline-grid size-7 place-items-center rounded-lg bg-primary/10 font-mono text-xs font-bold text-primary">
                    {qIdx + 1}
                  </span>
                </td>
                <td className="px-3.5 py-3.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badge}`}
                  >
                    <Icon className="size-3" />
                    {meta.label}
                  </span>
                </td>
                <td className="px-3.5 py-3.5">
                  <p className="font-semibold leading-snug text-on-surface">{q.text}</p>
                  {imgUrl && (
                    <div className="mt-2 h-20 w-32 overflow-hidden rounded-md border border-outline/50">
                      <ProgressiveImage
                        src={imgUrl}
                        alt={`Gambar soal ${qIdx + 1}`}
                        className="h-full w-full object-contain"
                      />
                    </div>
                  )}
                  {qType === 'pg' && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                      <span className="rounded bg-surface-low px-2 py-0.5 font-medium dark:bg-[#242424]">
                        {(q.options || []).length} opsi
                      </span>
                      <span className="rounded bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        Kunci: {correctLetter}
                      </span>
                    </div>
                  )}
                  {qType !== 'pg' && (q.answerKey || q.answer_key) && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-muted">
                      <strong className="text-on-surface-variant">Acuan:</strong> {q.answerKey || q.answer_key}
                    </p>
                  )}
                </td>
                <td className="px-3.5 py-3.5 text-center">
                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                    {Number(q.points ?? 10)} poin
                  </span>
                </td>
                <td className="px-3.5 py-3.5">
                  <div className="flex items-center justify-center gap-1">
                    <button
                      type="button"
                      disabled={disabled || qIdx === 0}
                      onClick={() => onMoveQuestion(qIdx, -1)}
                      title="Naikkan urutan"
                      className="rounded-md p-1.5 text-muted hover:bg-surface-low hover:text-on-surface disabled:opacity-30"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || qIdx === questions.length - 1}
                      onClick={() => onMoveQuestion(qIdx, 1)}
                      title="Turunkan urutan"
                      className="rounded-md p-1.5 text-muted hover:bg-surface-low hover:text-on-surface disabled:opacity-30"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onEditQuestion(qIdx)}
                      title="Edit soal"
                      className="rounded-md p-1.5 text-blue-600 hover:bg-blue-50 disabled:opacity-30 dark:text-blue-400 dark:hover:bg-blue-950/40"
                    >
                      <Edit3 className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onRemoveQuestion(qIdx)}
                      title="Hapus soal"
                      className="rounded-md p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-30 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

QuestionListTable.propTypes = {
  questions: PropTypes.array.isRequired,
  modeLabel: PropTypes.string.isRequired,
  disabled: PropTypes.bool,
  resolveQuizImageUrl: PropTypes.func.isRequired,
  onMoveQuestion: PropTypes.func.isRequired,
  onEditQuestion: PropTypes.func.isRequired,
  onRemoveQuestion: PropTypes.func.isRequired,
};
