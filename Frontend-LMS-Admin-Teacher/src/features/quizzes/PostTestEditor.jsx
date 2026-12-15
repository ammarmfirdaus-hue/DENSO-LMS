import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  ListChecks,
  Plus,
  Trash2,
  Upload
} from 'lucide-react';
import { API_BASE } from '../../api/client';
import ProgressiveImage from '../../components/ProgressiveImage';
import QuestionFormModal from './QuestionFormModal';
import showAlert from '../../utils/alert';
import {
  downloadQuizTemplateXlsx,
  exportQuizQuestionsXlsx,
  parseAndValidateQuizImportFile
} from './quiz-excel';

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
    answerKey: null,
    points: 10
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
    const base = Math.floor((100 / questions.length) * 100) / 100;
    const next = questions.map((q, idx) => {
      if (idx === questions.length - 1) {
        const used = Number((base * (questions.length - 1)).toFixed(2));
        return { ...q, points: Number((100 - used).toFixed(2)) };
      }
      return { ...q, points: base };
    });
    updateField({ questions: next });
  }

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
        showAlert.error(
          `Validasi Import Gagal (${result.errors.length} Kesalahan)`,
          `Perbaiki baris berikut pada file Excel/CSV Anda:\n• ${previewErrs}${more}`
        );
        return;
      }
      const imported = result.questions || [];
      if (!imported.length) {
        showAlert.warning('File Kosong', 'Tidak ada soal valid yang ditemukan di dalam file.');
        return;
      }
      if (questions.length > 0) {
        const combinedTotal = Number((totalPoints + (result.totalPoints || 0)).toFixed(2));
        if (combinedTotal <= 100.001) {
          const replaceAll = await showAlert.confirm(
            `Impor ${imported.length} Soal (${result.totalPoints} Poin)`,
            `Pilih "Ganti Semua Soal" untuk menimpa ${questions.length} soal saat ini, atau klik "Tambahkan ke Daftar" untuk menggabungkan (total gabungan ${combinedTotal}/100).`,
            {
              confirmText: 'Ganti Semua Soal',
              cancelText: 'Tambahkan ke Daftar'
            }
          );
          if (replaceAll) {
            updateField({ questions: imported });
            showAlert.success('Import Berhasil', `${imported.length} soal berhasil dimuat (Total Skor: ${result.totalPoints} / 100).`);
          } else {
            updateField({ questions: [...questions, ...imported] });
            showAlert.success('Soal Ditambahkan', `${imported.length} soal ditambahkan ke daftar (Total Skor: ${combinedTotal} / 100).`);
          }
        } else {
          const replaceAll = await showAlert.confirm(
            `Ganti Daftar Soal dengan ${imported.length} Soal Baru?`,
            `Menggabungkan soal akan membuat total skor menjadi ${combinedTotal} (melebihi batas 100). Ganti daftar soal saat ini dengan ${imported.length} soal dari file (${result.totalPoints} / 100 poin)?`,
            { confirmText: 'Ya, Ganti Daftar Soal', cancelText: 'Batal' }
          );
          if (replaceAll) {
            updateField({ questions: imported });
            showAlert.success('Import Berhasil', `${imported.length} soal berhasil dimuat (Total Skor: ${result.totalPoints} / 100).`);
          }
        }
      } else {
        updateField({ questions: imported });
        showAlert.success('Import Berhasil', `${imported.length} soal berhasil diimpor (Total Skor: ${result.totalPoints} / 100).`);
      }
    } catch (err) {
      showAlert.error('Gagal Membaca File Import', err.message || 'Pastikan file menggunakan template XLSX/CSV yang valid.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="xl:col-span-1">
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
            Maks. Peringatan Pelanggaran (0–20)
          </label>
          <input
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
              const cur = Number(quiz.maxTabViolations);
              const normalized =
                quiz.maxTabViolations === '' || !Number.isFinite(cur)
                  ? 3
                  : Math.max(0, Math.min(20, Math.trunc(cur)));
              if (normalized !== quiz.maxTabViolations) {
                updateField({ maxTabViolations: normalized });
              }
            }}
            className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <p className="mt-1 text-[11px] leading-tight text-muted">
            {Number(quiz.maxTabViolations === '' ? 3 : (quiz.maxTabViolations ?? 3)) > 0
              ? `Berlaku untuk semua evaluasi course (Pretest, Quiz & Post Test) — ke-${Number(quiz.maxTabViolations === '' ? 3 : (quiz.maxTabViolations ?? 3)) + 1} auto-submit.`
              : '0 = pelanggaran fokus/window/shortcut langsung auto-submit.'}
          </p>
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
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-slate-700 dark:bg-slate-900"
                  title="Unduh template Excel (.xlsx) siap isi beserta contoh soal PG, Essay, dan Upload File"
                >
                  <FileSpreadsheet className="size-3.5 text-emerald-600" />
                  Template
                </button>
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"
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
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-slate-700 dark:bg-slate-900"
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
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-slate-700 dark:bg-slate-900"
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

        {questions.length ? (
          <div className="overflow-x-auto rounded-xl border border-outline/70 bg-surface-lowest shadow-2xs dark:border-slate-700 dark:bg-slate-900">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-slate-900 text-[11px] font-bold uppercase tracking-wider text-white dark:bg-slate-950">
                  <th className="w-12 px-3.5 py-3 text-center">No</th>
                  <th className="w-36 px-3.5 py-3">Tipe Soal</th>
                  <th className="px-3.5 py-3">Pertanyaan &amp; Kunci / Acuan</th>
                  <th className="w-28 px-3.5 py-3 text-center">Skor</th>
                  <th className="w-36 px-3.5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline/40 dark:divide-slate-800">
                {questions.map((q, qIdx) => {
                  const qType = q.questionType || q.question_type || 'pg';
                  const meta = TYPE_META[qType] || TYPE_META.pg;
                  const Icon = meta.Icon;
                  const imgUrl = resolveQuizImageUrl(q.imagePath ?? q.image_path);
                  const correctLetter = String.fromCharCode(65 + Number(q.correctOption ?? q.correct_option ?? 0));
                  return (
                    <tr
                      key={qIdx}
                      className="align-top transition-colors hover:bg-surface-low/60 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-3.5 py-3.5 text-center">
                        <span className="inline-grid size-7 place-items-center rounded-lg bg-primary/10 font-mono text-xs font-bold text-primary">
                          {qIdx + 1}
                        </span>
                      </td>
                      <td className="px-3.5 py-3.5">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badge}`}>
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
                            <span className="rounded bg-surface-low px-2 py-0.5 font-medium dark:bg-slate-800">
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
                        <div className="flex items-center justify-end gap-1">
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
                            className="rounded-md p-1.5 text-blue-600 hover:bg-blue-50 disabled:opacity-30 dark:text-blue-400 dark:hover:bg-blue-950/40"
                          >
                            <Edit3 className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => removeQuestion(qIdx)}
                            title="Hapus soal"
                            className="rounded-md p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-30 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
