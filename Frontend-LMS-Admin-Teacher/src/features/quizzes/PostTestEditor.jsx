import { useState } from 'react';
import { ArrowDown, ArrowUp, Edit3, FileText, ListChecks, Plus, Trash2, Upload } from 'lucide-react';
import { API_BASE } from '../../api/client';
import QuestionFormModal from './QuestionFormModal';

const TYPE_META = {
  pg: { label: 'Pilihan Ganda', Icon: ListChecks, badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  essay: { label: 'Essay / Uraian', Icon: FileText, badge: 'bg-purple-50 text-purple-700 border-purple-200' },
  file_upload: { label: 'Upload File', Icon: Upload, badge: 'bg-amber-50 text-amber-800 border-amber-200' }
};

export function emptyPostTestQuestion() {
  return {
    questionType: 'pg',
    text: '',
    imagePath: null,
    options: ['', '', '', ''],
    correctOption: 0,
    answerKey: null
  };
}

export function resolveQuizImageUrl(imagePath) {
  if (!imagePath) return '';
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  const base = String(API_BASE || '').replace(/\/+$/, '');
  return `${base}${imagePath.startsWith('/') ? imagePath : `/${imagePath}`}`;
}

/**
 * Editor Quiz / Post Test: metadata ringkas + daftar soal + modal "Tambah Soal" multi-tipe (PG, Essay, Upload File).
 */
export default function PostTestEditor({
  value,
  onChange,
  disabled = false,
  modeLabel = 'Post Test'
}) {
  const quiz = value || {
    title: modeLabel,
    description: '',
    passingScore: 75,
    status: 'published',
    questions: []
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);

  const questions = (quiz.questions || []).filter(
    (q) => q && (q.text?.trim() || q.imagePath || q.questionType !== 'pg')
  );

  function updateField(patch) {
    onChange({ ...quiz, ...patch });
  }

  function handleSaveQuestion(savedQuestion) {
    const next = [...(quiz.questions || [])];
    if (editingIndex !== null && editingIndex >= 0 && editingIndex < next.length) {
      next[editingIndex] = savedQuestion;
    } else {
      next.push(savedQuestion);
    }
    updateField({ questions: next });
  }

  function removeQuestion(index) {
    const next = (quiz.questions || []).filter((_, i) => i !== index);
    updateField({ questions: next });
  }

  function moveQuestion(index, delta) {
    const next = [...(quiz.questions || [])];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    updateField({ questions: next });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-on-surface-variant">
            Judul {modeLabel} *
          </label>
          <input
            type="text"
            disabled={disabled}
            value={quiz.title || ''}
            onChange={(e) => updateField({ title: e.target.value })}
            placeholder={`Contoh: ${modeLabel} Evaluasi`}
            className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-on-surface-variant">
            KKM / Passing Score (0–100)
          </label>
          <input
            type="number"
            min="0"
            max="100"
            disabled={disabled}
            value={quiz.passingScore ?? 75}
            onChange={(e) => updateField({ passingScore: Number(e.target.value) })}
            className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-on-surface-variant">
            Status
          </label>
          <select
            disabled={disabled}
            value={quiz.status || 'published'}
            onChange={(e) => updateField({ status: e.target.value })}
            className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="published">Siap Dikerjakan (Published)</option>
            <option value="draft">Draft</option>
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-on-surface-variant">
          Instruksi / Deskripsi {modeLabel}
        </label>
        <input
          type="text"
          disabled={disabled}
          value={quiz.description || ''}
          onChange={(e) => updateField({ description: e.target.value })}
          placeholder={`Petunjuk pengerjaan ${modeLabel.toLowerCase()}...`}
          className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>

      {/* Daftar Soal + Tombol Tambah Soal */}
      <div className="space-y-3 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted">
              Daftar Soal ({questions.length})
            </p>
            <p className="text-xs text-muted">
              Klik Tambah Soal untuk membuat soal Pilihan Ganda, Essay, atau Upload File.
            </p>
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setEditingIndex(null);
              setModalOpen(true);
            }}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-primary/90 disabled:opacity-50"
          >
            <Plus className="size-4" />
            Tambah Soal
          </button>
        </div>

        {questions.length ? (
          <div className="divide-y divide-outline/40 rounded-xl border border-outline/60 bg-surface-lowest dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
            {questions.map((q, qIdx) => {
              const qType = q.questionType || q.question_type || 'pg';
              const meta = TYPE_META[qType] || TYPE_META.pg;
              const Icon = meta.Icon;
              const imgUrl = resolveQuizImageUrl(q.imagePath ?? q.image_path);
              return (
                <div key={qIdx} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                      {qIdx + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${meta.badge}`}>
                          <Icon className="size-3" />
                          {meta.label}
                        </span>
                        {qType === 'pg' && (
                          <span className="text-[11px] font-medium text-muted">
                            {(q.options || []).length} opsi · Kunci: {String.fromCharCode(65 + Number(q.correctOption ?? q.correct_option ?? 0))}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-on-surface">{q.text}</p>
                      {imgUrl && (
                        <img
                          src={imgUrl}
                          alt={`Gambar soal ${qIdx + 1}`}
                          className="max-h-24 rounded-md border border-outline/50 object-contain"
                        />
                      )}
                      {qType !== 'pg' && (q.answerKey || q.answer_key) && (
                        <p className="text-xs text-muted">
                          <strong>Acuan:</strong> {q.answerKey || q.answer_key}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={disabled || qIdx === 0}
                      onClick={() => moveQuestion(qIdx, -1)}
                      title="Naikkan urutan"
                      className="rounded-md p-1.5 text-muted hover:bg-surface-low hover:text-on-surface disabled:opacity-30"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || qIdx === questions.length - 1}
                      onClick={() => moveQuestion(qIdx, 1)}
                      title="Turunkan urutan"
                      className="rounded-md p-1.5 text-muted hover:bg-surface-low hover:text-on-surface disabled:opacity-30"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setEditingIndex(qIdx);
                        setModalOpen(true);
                      }}
                      title="Edit soal"
                      className="rounded-md p-1.5 text-muted hover:bg-surface-low hover:text-primary"
                    >
                      <Edit3 className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => removeQuestion(qIdx)}
                      title="Hapus soal"
                      className="rounded-md p-1.5 text-muted hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-outline/60 bg-surface-low/30 p-6 text-center dark:border-slate-700">
            <p className="text-sm font-semibold text-on-surface">Belum ada soal {modeLabel}</p>
            <p className="mt-1 text-xs text-muted">
              Klik tombol <strong>Tambah Soal</strong> di atas untuk menambahkan soal Pilihan Ganda, Essay, atau Upload File.
            </p>
          </div>
        )}
      </div>

      <QuestionFormModal
        isOpen={modalOpen}
        initialQuestion={editingIndex !== null ? questions[editingIndex] : null}
        questionIndex={editingIndex}
        onClose={() => {
          setModalOpen(false);
          setEditingIndex(null);
        }}
        onSave={handleSaveQuestion}
      />
    </div>
  );
}
