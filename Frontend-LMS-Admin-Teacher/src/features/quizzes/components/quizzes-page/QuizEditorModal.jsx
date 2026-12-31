import PropTypes from 'prop-types';
import { ClipboardList, Plus, Save, Trash2, X } from 'lucide-react';
import Button from '../../../../components/Button';
import Modal from '../../../../components/Modal';

const FIELD_CLASS =
  'mt-1.5 min-h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 py-2 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

export const blankQuestion = () => ({ text: '', options: ['', '', '', ''], correctOption: 0 });

function adjustCorrectOptionAfterRemoval(currentOption, removedIndex) {
  if (currentOption === removedIndex) return 0;
  return currentOption > removedIndex ? currentOption - 1 : currentOption;
}

// Modal editor for creating or modifying a course Post Test and its multiple-choice questions.
export default function QuizEditorModal({ editor, setEditor, busy, onClose, onSave }) {
  if (!editor) return null;

  function updateQuestion(questionIndex, patch) {
    setEditor((current) => ({
      ...current,
      questions: current.questions.map((question, index) =>
        index === questionIndex ? { ...question, ...patch } : question
      ),
    }));
  }

  function updateOption(questionIndex, optionIndex, value) {
    const question = editor.questions[questionIndex];
    updateQuestion(questionIndex, {
      options: question.options.map((option, index) => (index === optionIndex ? value : option)),
    });
  }

  const questionRows = editor.questions.map((question, questionIndex) => ({
    question,
    questionIndex,
    rowKey: `editor-q-${questionIndex + 1}`,
    optionRows: question.options.map((option, optionIndex) => ({
      option,
      optionIndex,
      optKey: `editor-q-${questionIndex + 1}-opt-${String.fromCodePoint(65 + optionIndex)}`,
    })),
  }));

  return (
    <Modal
      isOpen={Boolean(editor)}
      onClose={onClose}
      eyebrow={`${editor.course.course_code} · ${editor.course.title}`}
      icon={<ClipboardList className="size-5" />}
      title={editor.quizId ? 'Edit Quiz Course' : 'Buat Quiz Course'}
      subtitle="Tambahkan pertanyaan dan tandai satu opsi sebagai jawaban yang benar."
      maxWidth="3xl"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form="quiz-editor-form"
            variant="primary"
            disabled={busy}
            loading={busy}
            icon={<Save className="size-4" />}
          >
            Simpan Quiz
          </Button>
        </div>
      }
    >
      <form
        id="quiz-editor-form"
        onSubmit={onSave}
        data-persist-form={!editor.quizId ? 'true' : undefined}
        data-no-persist={editor.quizId ? 'true' : undefined}
        className="space-y-5"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-xs font-bold text-on-surface-variant">
            Judul Quiz <span className="text-red-600">*</span>
            <input
              required
              minLength="2"
              maxLength="200"
              value={editor.title}
              onChange={(event) => setEditor({ ...editor, title: event.target.value })}
              placeholder="Contoh: Evaluasi akhir kursus"
              className={FIELD_CLASS}
            />
          </label>

          <label className="text-xs font-bold text-on-surface-variant">
            Nilai Kelulusan (0–100) <span className="text-red-600">*</span>
            <input
              required
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={editor.passingScore}
              onChange={(event) => setEditor({ ...editor, passingScore: event.target.value })}
              className={FIELD_CLASS}
            />
          </label>

          <label className="text-xs font-bold text-on-surface-variant">
            <span>Maks. Peringatan Pelanggaran (0–20)</span>
            <input
              required
              type="number"
              min="0"
              max="20"
              step="1"
              value={editor.maxTabViolations === '' ? '' : (editor.maxTabViolations ?? 3)}
              onChange={(event) => {
                const raw = event.target.value;
                setEditor({ ...editor, maxTabViolations: raw === '' ? '' : Math.trunc(Number(raw)) });
              }}
              onBlur={() => {
                const cur = Number(editor.maxTabViolations);
                const clean =
                  editor.maxTabViolations === '' || !Number.isFinite(cur)
                    ? 3
                    : Math.max(0, Math.min(20, Math.trunc(cur)));
                setEditor((prev) => (prev ? { ...prev, maxTabViolations: clean } : prev));
              }}
              className={FIELD_CLASS}
            />
            <span className="mt-1 block text-[11px] font-normal text-muted">
              Mencakup pindah tab, buka window/aplikasi lain, split layar, DevTools &amp; copy.
            </span>
          </label>
        </div>

        <label className="block text-xs font-bold text-on-surface-variant">
          <span>Petunjuk Pengerjaan</span>
          <textarea
            maxLength="2000"
            rows="3"
            value={editor.description}
            onChange={(event) => setEditor({ ...editor, description: event.target.value })}
            placeholder="Jelaskan aturan mengerjakan quiz"
            className={FIELD_CLASS}
          />
        </label>

        <label className="block text-xs font-bold text-on-surface-variant">
          <span>Status Quiz</span>
          <select
            value={editor.status}
            onChange={(event) => setEditor({ ...editor, status: event.target.value })}
            className={FIELD_CLASS}
          >
            <option value="draft">Draft — belum tersedia untuk Student</option>
            <option value="published">Terbit — tersedia setelah semua materi selesai</option>
          </select>
        </label>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-on-surface">Daftar Pertanyaan ({editor.questions.length})</h3>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={editor.questions.length >= 100}
              icon={<Plus className="size-4" />}
              onClick={() => setEditor({ ...editor, questions: [...editor.questions, blankQuestion()] })}
            >
              Tambah Pertanyaan
            </Button>
          </div>

          {questionRows.map(({ question, questionIndex, rowKey, optionRows }) => (
            <section
              key={rowKey}
              className="rounded-xl border border-outline/50 bg-surface-low/30 p-4 sm:p-5 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/40"
            >
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-sm font-bold text-on-surface">Pertanyaan {questionIndex + 1}</h4>
                <Button
                  type="button"
                  size="xs"
                  variant="danger"
                  disabled={editor.questions.length <= 1}
                  icon={<Trash2 className="size-3.5" />}
                  onClick={() =>
                    setEditor({ ...editor, questions: editor.questions.filter((_, index) => index !== questionIndex) })
                  }
                >
                  Hapus Soal
                </Button>
              </div>

              <label className="mt-3 block text-xs font-semibold text-on-surface-variant">
                Teks Pertanyaan <span className="text-red-600">*</span>
                <textarea
                  required
                  minLength="2"
                  maxLength="2000"
                  rows="3"
                  value={question.text}
                  onChange={(event) => updateQuestion(questionIndex, { text: event.target.value })}
                  placeholder="Tulis pertanyaan dengan jelas..."
                  className={FIELD_CLASS}
                />
              </label>

              <fieldset className="mt-4 space-y-2">
                <legend className="mb-2 text-xs font-semibold text-on-surface-variant">
                  Opsi Jawaban <span className="font-normal text-muted">(tandai jawaban benar)</span>
                </legend>

                {optionRows.map(({ option, optionIndex, optKey }) => (
                  <div key={optKey} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`correct-${questionIndex}`}
                      checked={question.correctOption === optionIndex}
                      onChange={() => updateQuestion(questionIndex, { correctOption: optionIndex })}
                      className="size-4 shrink-0 accent-primary"
                      aria-label={`Tandai opsi ${optionIndex + 1} sebagai jawaban benar`}
                    />
                    <input
                      required
                      minLength="1"
                      maxLength="500"
                      value={option}
                      onChange={(event) => updateOption(questionIndex, optionIndex, event.target.value)}
                      placeholder={`Opsi ${optionIndex + 1}`}
                      className="min-h-9 min-w-0 flex-1 rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                    />
                    <button
                      type="button"
                      data-dls-action-ignore="true"
                      disabled={question.options.length <= 2}
                      onClick={() =>
                        updateQuestion(questionIndex, {
                          options: question.options.filter((_, index) => index !== optionIndex),
                          correctOption: adjustCorrectOptionAfterRemoval(question.correctOption, optionIndex),
                        })
                      }
                      className="grid size-9 shrink-0 place-items-center rounded-md border border-outline/60 text-muted hover:bg-surface-low disabled:opacity-40 dark:border-[#3f3f3f]"
                      aria-label={`Hapus opsi ${optionIndex + 1}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}

                {question.options.length < 6 && (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    icon={<Plus className="size-3.5" />}
                    onClick={() => updateQuestion(questionIndex, { options: [...question.options, ''] })}
                  >
                    Tambah Opsi
                  </Button>
                )}
              </fieldset>
            </section>
          ))}
        </div>
      </form>
    </Modal>
  );
}

QuizEditorModal.propTypes = {
  editor: PropTypes.shape({
    quizId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    title: PropTypes.string,
    passingScore: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    maxTabViolations: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    description: PropTypes.string,
    status: PropTypes.string,
    course: PropTypes.shape({
      course_code: PropTypes.string,
      title: PropTypes.string,
    }),
    questions: PropTypes.arrayOf(
      PropTypes.shape({
        text: PropTypes.string,
        options: PropTypes.array,
        correctOption: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      })
    ),
  }),
  setEditor: PropTypes.func.isRequired,
  busy: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
};
