import { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Download, FileSpreadsheet, Plus, Upload } from 'lucide-react';
import { API_BASE } from '../../api/client';
import QuestionFormModal from './QuestionFormModal';
import QuestionListTable from './post-test-editor/QuestionListTable';
import showAlert from '../../utils/alert';
import {
  downloadQuizTemplateXlsx,
  exportQuizQuestionsXlsx,
  parseAndValidateQuizImportFile
} from './quiz-excel';

export function emptyPostTestQuestion() {
  return {
    questionType: 'pg',
    text: '',
    imagePath: null,
    options: ['', '', '', ''],
    correctOption: 0,
    answerKey: null,
    points: 10
  };
}

export function resolveQuizImageUrl(imagePath) {
  if (!imagePath) return '';
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  let base = String(API_BASE || '');
  while (base.endsWith('/')) base = base.slice(0, -1);
  const normalizedPath = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return `${base}${normalizedPath}`;
}

function getRemainingViolationsHint(val) {
  const normalized = val === '' || val === null || val === undefined ? 3 : val;
  const maxViolations = Number(normalized);
  if (maxViolations > 0) {
    return `Berlaku untuk semua evaluasi course (Pretest, Quiz & Post Test) — ke-${maxViolations + 1} auto-submit.`;
  }
  return '0 = pelanggaran fokus/window/shortcut langsung auto-submit.';
}

function computeNormalizedViolations(rawValue) {
  const cur = Number(rawValue);
  if (rawValue === '' || !Number.isFinite(cur)) return 3;
  return Math.max(0, Math.min(20, Math.trunc(cur)));
}

// Splits 100 points evenly across questions, putting any rounding remainder on the last item.
function distributeListEvenly(list = []) {
  if (!list.length) return list;
  const base = Math.floor((100 / list.length) * 100) / 100;
  return list.map((q, idx) => {
    if (idx === list.length - 1) {
      const used = Number((base * (list.length - 1)).toFixed(2));
      return { ...q, points: Number((100 - used).toFixed(2)) };
    }
    return { ...q, points: base };
  });
}

function isAllPgQuestions(list = []) {
  return list.length > 0 && list.every((q) => (q?.questionType || q?.question_type || 'pg') === 'pg');
}

async function applyImportedQuizQuestions({ imported, importedPoints, existingQuestions, totalPoints, updateField }) {
  if (!existingQuestions.length) {
    updateField({ questions: imported });
    void showAlert.success('Import Berhasil', `${imported.length} soal berhasil diimpor (Total Skor: ${importedPoints} / 100).`);
    return;
  }

  const combinedTotal = Number((totalPoints + (importedPoints || 0)).toFixed(2));
  if (combinedTotal <= 100.001) {
    const replaceAll = await showAlert.confirm(
      `Impor ${imported.length} Soal (${importedPoints} Poin)`,
      `Pilih "Ganti Semua Soal" untuk menimpa ${existingQuestions.length} soal saat ini, atau klik "Tambahkan ke Daftar" untuk menggabungkan (total gabungan ${combinedTotal}/100).`,
      {
        confirmText: 'Ganti Semua Soal',
        cancelText: 'Tambahkan ke Daftar'
      }
    );
    if (replaceAll) {
      updateField({ questions: imported });
      void showAlert.success('Import Berhasil', `${imported.length} soal berhasil dimuat (Total Skor: ${importedPoints} / 100).`);
    } else {
      updateField({ questions: [...existingQuestions, ...imported] });
      void showAlert.success('Soal Ditambahkan', `${imported.length} soal ditambahkan ke daftar (Total Skor: ${combinedTotal} / 100).`);
    }
    return;
  }

  const replaceAll = await showAlert.confirm(
    `Ganti Daftar Soal dengan ${imported.length} Soal Baru?`,
    `Menggabungkan soal akan membuat total skor menjadi ${combinedTotal} (melebihi batas 100). Ganti daftar soal saat ini dengan ${imported.length} soal dari file (${importedPoints} / 100 poin)?`,
    { confirmText: 'Ya, Ganti Daftar Soal', cancelText: 'Batal' }
  );
  if (replaceAll) {
    updateField({ questions: imported });
    void showAlert.success('Import Berhasil', `${imported.length} soal berhasil dimuat (Total Skor: ${importedPoints} / 100).`);
  }
}

// Reusable quiz/pretest/post-test editor supporting PG, essay, and file-upload questions plus Excel import/export.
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
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef(null);

  const questions = (quiz.questions || []).filter(
    (q) => q && (q.text?.trim() || q.imagePath || q.questionType !== 'pg')
  );
  const totalPoints = Number(
    questions.reduce((sum, q) => sum + Number(q.points ?? 10), 0).toFixed(2)
  );
  const usedOtherPoints = Number(
    questions
      .reduce((sum, q, idx) => (idx === editingIndex ? sum : sum + Number(q.points ?? 10)), 0)
      .toFixed(2)
  );

  function distributePointsEvenly() {
    if (!questions.length) return;
    updateField({ questions: distributeListEvenly(questions) });
  }

  function updateField(patch) {
    onChange({ ...quiz, ...patch });
  }

  // Re-balances points to 100 automatically when adding/removing in all-PG quizzes.
  function handleSaveQuestion(savedQuestion) {
    const next = [...(quiz.questions || [])];
    const isAddingNew = !(editingIndex !== null && editingIndex >= 0 && editingIndex < next.length);
    if (!isAddingNew) {
      next[editingIndex] = savedQuestion;
    } else {
      next.push(savedQuestion);
    }
    const finalQuestions = isAddingNew && isAllPgQuestions(next) ? distributeListEvenly(next) : next;
    updateField({ questions: finalQuestions });
  }

  function removeQuestion(index) {
    const next = (quiz.questions || []).filter((_, i) => i !== index);
    const finalQuestions = isAllPgQuestions(next) ? distributeListEvenly(next) : next;
    updateField({ questions: finalQuestions });
  }

  function moveQuestion(index, delta) {
    const next = [...(quiz.questions || [])];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    updateField({ questions: next });
  }

  // Parses/validates XLSX or CSV imports and prompts to replace or append based on the 100-point cap.
  async function handleImportFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const result = await parseAndValidateQuizImportFile(file);
      if (result.errors && result.errors.length > 0) {
        const previewErrs = result.errors.slice(0, 6).join('\n• ');
        const more = result.errors.length > 6 ? `\n...dan ${result.errors.length - 6} error lainnya.` : '';
        void showAlert.error(
          `Validasi Import Gagal (${result.errors.length} Kesalahan)`,
          `Perbaiki baris berikut pada file Excel/CSV Anda:\n• ${previewErrs}${more}`
        );
        return;
      }
      const imported = result.questions || [];
      if (!imported.length) {
        void showAlert.warning('File Kosong', 'Tidak ada soal valid yang ditemukan di dalam file.');
        return;
      }
      await applyImportedQuizQuestions({
        imported,
        importedPoints: result.totalPoints,
        existingQuestions: questions,
        totalPoints,
        updateField,
      });
    } catch (err) {
      void showAlert.error('Gagal Membaca File Import', err.message || 'Pastikan file menggunakan template XLSX/CSV yang valid.');
    } finally {
      setImporting(false);
    }
  }

  const isPostTest = /post[- ]?test/i.test(String(modeLabel || ''));

  return (
    <div className="space-y-4">
      <div className={`grid gap-3 ${isPostTest ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-3'}`}>
        <div className="xl:col-span-1">
          <label className="mb-1 block text-xs font-semibold text-on-surface-variant">
            Judul {modeLabel} <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            disabled={disabled}
            value={quiz.title || ''}
            onChange={(e) => updateField({ title: e.target.value })}
            placeholder={`Contoh: ${modeLabel} Evaluasi`}
            className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
          />
        </div>
        {isPostTest && (
          <div>
            <label htmlFor="posttesteditor-f214" className="mb-1 block text-xs font-semibold text-on-surface-variant">
              KKM / Passing Score (0–100)
            </label>
            <input id="posttesteditor-f214"
              type="number"
              min="0"
              max="100"
              disabled={disabled}
              value={quiz.passingScore ?? 75}
              onChange={(e) => updateField({ passingScore: Number(e.target.value) })}
              className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
            />
          </div>
        )}
        <div>
          <label htmlFor="posttesteditor-f228" className="mb-1 block text-xs font-semibold text-on-surface-variant">
            Maks. Peringatan Pelanggaran (0–20)
          </label>
          <input id="posttesteditor-f228"
            type="number"
            min="0"
            max="20"
            step="1"
            disabled={disabled}
            value={quiz.maxTabViolations === '' ? '' : (quiz.maxTabViolations ?? 3)}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === '') {
                updateField({ maxTabViolations: '' });
                return;
              }
              const parsed = Number(raw);
              if (Number.isFinite(parsed)) {
                updateField({ maxTabViolations: Math.trunc(parsed) });
              }
            }}
            onBlur={() => {
              const normalized = computeNormalizedViolations(quiz.maxTabViolations);
              if (normalized !== quiz.maxTabViolations) {
                updateField({ maxTabViolations: normalized });
              }
            }}
            className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
          />
          <p className="mt-1 text-[11px] leading-tight text-muted">
            {getRemainingViolationsHint(quiz.maxTabViolations)}
          </p>
        </div>
        <div>
          <label htmlFor="posttesteditor-f268" className="mb-1 block text-xs font-semibold text-on-surface-variant">
            Status
          </label>
          <select id="posttesteditor-f268"
            disabled={disabled}
            value={quiz.status || 'published'}
            onChange={(e) => updateField({ status: e.target.value })}
            className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
          >
            <option value="published">Siap Dikerjakan (Published)</option>
            <option value="draft">Draft</option>
          </select>
        </div>
      </div>

      {!isPostTest && (
        <p className="rounded-lg border border-blue-200/70 bg-blue-50/60 px-3 py-2 text-[11.5px] text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300">
          Tanpa KKM — <strong>{modeLabel}</strong> bersifat latihan/evaluasi awal; syarat kelulusan hanya dinilai dari <strong>Post Test</strong>.
        </p>
      )}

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
          className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
        />
      </div>

      {/* Question list and add-question action */}
      <div className="space-y-3 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                Daftar Soal ({questions.length})
              </p>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                  Math.abs(totalPoints - 100) <= 0.01
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-red-300 bg-red-50 text-red-700'
                }`}
              >
                Total Skor: {totalPoints} / 100 {Math.abs(totalPoints - 100) <= 0.01 ? '✓' : '(Wajib tepat 100)'}
              </span>
            </div>
            <p className="text-xs text-muted">
              Klik Tambah Soal untuk membuat soal Pilihan Ganda, Essay, atau Upload File (maks. total skor 100).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!disabled && (
              <>
                <button
                  type="button"
                  onClick={() => downloadQuizTemplateXlsx(modeLabel)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
                  title="Unduh template Excel (.xlsx) siap isi beserta contoh soal PG, Essay, dan Upload File"
                >
                  <FileSpreadsheet className="size-3.5 text-emerald-600" />
                  Template
                </button>
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary disabled:opacity-50 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
                  title="Import soal dari file Excel (.xlsx) atau CSV (.csv)"
                >
                  <Upload className="size-3.5 text-blue-600" />
                  {importing ? 'Memvalidasi...' : 'Import'}
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".xlsx,.csv"
                  className="sr-only"
                  onChange={handleImportFileChange}
                />
              </>
            )}
            {questions.length > 0 && (
              <button
                type="button"
                onClick={() => exportQuizQuestionsXlsx(questions, modeLabel, quiz.title)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
                title="Export seluruh daftar soal ke Excel (.xlsx)"
              >
                <Download className="size-3.5 text-primary" />
                Export
              </button>
            )}
            {questions.length > 0 && totalPoints !== 100 && !disabled && (
              <button
                type="button"
                onClick={distributePointsEvenly}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
              >
                Bagi Rata 100
              </button>
            )}
            <button
              type="button"
              disabled={disabled || totalPoints >= 100}
              title={totalPoints >= 100 ? 'Total skor sudah mencapai 100. Kurangi skor soal lain untuk menambah soal baru.' : 'Tambah soal baru'}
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
        </div>

        <QuestionListTable
          questions={questions}
          modeLabel={modeLabel}
          disabled={disabled}
          resolveQuizImageUrl={resolveQuizImageUrl}
          onMoveQuestion={moveQuestion}
          onEditQuestion={(qIdx) => { setEditingIndex(qIdx); setModalOpen(true); }}
          onRemoveQuestion={removeQuestion}
        />
      </div>

      <QuestionFormModal
        isOpen={modalOpen}
        initialQuestion={editingIndex !== null ? questions[editingIndex] : null}
        questionIndex={editingIndex}
        usedOtherPoints={usedOtherPoints}
        onClose={() => {
          setModalOpen(false);
          setEditingIndex(null);
        }}
        onSave={handleSaveQuestion}
      />
    </div>
  );
}

PostTestEditor.propTypes = {
  value: PropTypes.shape({
    title: PropTypes.string,
    description: PropTypes.string,
    passingScore: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    maxTabViolations: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    status: PropTypes.string,
    questions: PropTypes.array,
  }),
  onChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
  modeLabel: PropTypes.string,
};
