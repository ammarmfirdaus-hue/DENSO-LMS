import { useState } from 'react';
import PropTypes from 'prop-types';
import { CheckCircle2, FileText, ImagePlus, ListChecks, Plus, Trash2, Upload, X } from 'lucide-react';
import Modal from '../../components/Modal';
import Button from '../../components/Button';
import showAlert from '../../utils/alert';
import { API_BASE, api } from '../../api/client';
import { compressImageToWebP } from '../../utils/compress-forum-image';

const QUESTION_TYPES = [
  {
    id: 'pg',
    label: 'Pilihan Ganda',
    desc: 'Opsi jawaban A–F dengan kunci jawaban otomatis.',
    Icon: ListChecks
  },
  {
    id: 'essay',
    label: 'Essay / Uraian',
    desc: 'Jawaban uraian teks disertai rubrik / kunci penilaian.',
    Icon: FileText
  },
  {
    id: 'file_upload',
    label: 'Upload File / Tugas',
    desc: 'Peserta mengunggah dokumen atau foto hasil praktik.',
    Icon: Upload
  }
];

function resolveImgUrl(imagePath) {
  if (!imagePath) return '';
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  let base = String(API_BASE || '');
  while (base.endsWith('/')) base = base.slice(0, -1);
  const normalizedPath = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return `${base}${normalizedPath}`;
}

function deriveInitialQuestionValues(initialQuestion, remainingPoints) {
  if (!initialQuestion) {
    return {
      questionType: 'pg',
      text: '',
      imagePath: null,
      options: ['', '', '', ''],
      correctOption: 0,
      answerKey: '',
      points: String(Math.max(0, Math.min(10, remainingPoints))),
    };
  }
  const opts = Array.isArray(initialQuestion.options) && initialQuestion.options.length >= 2
    ? initialQuestion.options
    : ['', '', '', ''];
  return {
    questionType: initialQuestion.questionType || initialQuestion.question_type || 'pg',
    text: initialQuestion.text || '',
    imagePath: initialQuestion.imagePath ?? initialQuestion.image_path ?? null,
    options: opts,
    correctOption: Number(initialQuestion.correctOption ?? initialQuestion.correct_option ?? 0),
    answerKey: initialQuestion.answerKey ?? initialQuestion.answer_key ?? '',
    points: String(initialQuestion.points ?? 10),
  };
}

function buildValidatedQuestionPayload({
  questionType,
  text,
  imagePath,
  options,
  correctOption,
  answerKey,
  points,
  remainingPoints,
}) {
  const cleanText = text.trim();
  if (cleanText.length < 2) {
    void showAlert.warning('Pertanyaan Wajib Diisi', 'Masukkan teks pertanyaan atau instruksi soal minimal 2 karakter.');
    return null;
  }
  const numericPoints = Number(points);
  if (!Number.isFinite(numericPoints) || numericPoints < 0 || numericPoints > 100) {
    void showAlert.warning('Skor Soal Tidak Valid', 'Masukkan skor soal antara 0 hingga 100.');
    return null;
  }
  if (numericPoints > remainingPoints + 0.001) {
    void showAlert.warning(
      'Total Skor Melebihi 100',
      `Sisa skor yang tersedia adalah ${remainingPoints} poin (total skor seluruh soal maksimal 100).`
    );
    return null;
  }
  if (questionType === 'pg') {
    const cleanOpts = options.map((o) => o.trim());
    const filled = cleanOpts.filter(Boolean);
    if (filled.length < 2 || !cleanOpts[correctOption]) {
      void showAlert.warning('Opsi Belum Lengkap', 'Isi minimal 2 opsi jawaban dan pastikan jawaban benar tidak kosong.');
      return null;
    }
    return {
      questionType: 'pg',
      text: cleanText,
      imagePath: imagePath || null,
      options: filled,
      correctOption: Math.min(correctOption, filled.length - 1),
      answerKey: null,
      points: Number(numericPoints.toFixed(2)),
    };
  }
  return {
    questionType,
    text: cleanText,
    imagePath: imagePath || null,
    options: [],
    correctOption: 0,
    answerKey: answerKey.trim() || null,
    points: Number(numericPoints.toFixed(2)),
  };
}

function PgOptionsEditor({ options, correctOption, setOptions, setCorrectOption }) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-muted">
          3. Opsi Jawaban &amp; Kunci Benar <span className="text-red-600">*</span>
        </span>
        {options.length < 6 && (
          <button
            type="button"
            onClick={() => setOptions([...options, ''])}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-semibold text-primary transition hover:bg-primary/10"
          >
            <Plus className="size-3.5" /> Tambah Opsi
          </button>
        )}
      </div>

      <div className="space-y-2">
        {options.map((opt, optIdx) => ({
          opt,
          optIdx,
          letter: String.fromCodePoint(65 + optIdx),
          rowKey: `pg-opt-${String.fromCodePoint(65 + optIdx)}`,
        })).map(({ opt, optIdx, letter, rowKey }) => {
          const isCorrect = Number(correctOption) === optIdx;
          return (
            <div
              key={rowKey}
              className={`flex items-center gap-2.5 rounded-xl border p-2 transition ${
                isCorrect
                  ? 'border-emerald-500/70 bg-emerald-50/60 dark:border-emerald-700 dark:bg-emerald-950/25'
                  : 'border-outline/70 bg-surface-lowest dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
              }`}
            >
              <button
                type="button"
                onClick={() => setCorrectOption(optIdx)}
                title={`Jadikan Opsi ${letter} sebagai kunci jawaban benar`}
                className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-bold transition ${
                  isCorrect
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'bg-surface-low text-muted hover:bg-surface-container dark:bg-[#242424]'
                }`}
              >
                {isCorrect && <CheckCircle2 className="size-3.5" />}
                <span>{letter}</span>
              </button>

              <input
                type="text"
                value={opt}
                onChange={(e) => {
                  const nextOpts = [...options];
                  nextOpts[optIdx] = e.target.value;
                  setOptions(nextOpts);
                }}
                placeholder={`Ketik jawaban opsi ${letter}...`}
                className="h-9 flex-1 bg-transparent px-1 text-sm text-on-surface outline-none placeholder:text-muted/60 dark:text-[#ededed]"
              />

              {options.length > 2 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextOpts = options.filter((_, idx) => idx !== optIdx);
                    setOptions(nextOpts);
                    if (correctOption >= nextOpts.length) setCorrectOption(0);
                  }}
                  title="Hapus opsi"
                  className="rounded-lg p-1.5 text-muted hover:bg-red-500/10 hover:text-red-500"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-muted">
        Klik huruf opsi (A, B, C, D) di sebelah kiri untuk menandai kunci jawaban yang benar.
      </p>
    </div>
  );
}

PgOptionsEditor.propTypes = {
  options: PropTypes.array.isRequired,
  correctOption: PropTypes.number.isRequired,
  setOptions: PropTypes.func.isRequired,
  setCorrectOption: PropTypes.func.isRequired,
};

function QuestionAttachmentPanel({ resolvedImg, uploading, onUpload, onClear }) {
  return (
    <div className="rounded-xl border border-outline/70 bg-surface-low/50 p-4 dark:border-[#3f3f3f] dark:bg-[#242424]/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-muted">
          Gambar Pendukung (Opsional)
        </span>
        <span className="text-[11px] text-muted">JPG, PNG, GIF, WebP · Maks. 1600 px · Maks. 5 MB</span>
      </div>

      {resolvedImg ? (
        <div className="relative mt-3 overflow-hidden rounded-xl border border-outline/60 bg-white dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
          <img
            src={resolvedImg}
            alt="Pratinjau gambar soal"
            className="max-h-52 w-full object-contain p-2"
          />
          <div className="flex items-center justify-between border-t border-outline/40 bg-surface-low/50 px-3 py-2 dark:border-[#2e2e2e]">
            <label className="cursor-pointer text-xs font-semibold text-primary hover:underline">
              <span>Ganti Gambar</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void onUpload(file);
                }}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={onClear}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
            >
              <X className="size-3.5" /> Hapus
            </button>
          </div>
        </div>
      ) : (
        <label className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-outline/70 bg-surface-lowest px-4 py-8 text-center transition hover:border-primary/60 hover:bg-primary/[0.03] dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
          <span className="grid size-11 place-items-center rounded-full bg-primary/10 text-primary">
            <ImagePlus className="size-5" />
          </span>
          <span className="text-xs font-semibold text-on-surface">
            {uploading ? 'Mengunggah gambar…' : 'Klik untuk pilih gambar soal'}
          </span>
          <span className="text-[11px] text-muted">JPG, PNG, GIF, atau WebP · Maks. 1600 px · Maks. 5 MB</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            disabled={uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void onUpload(file);
            }}
            className="sr-only"
          />
        </label>
      )}
    </div>
  );
}

QuestionAttachmentPanel.propTypes = {
  resolvedImg: PropTypes.string,
  uploading: PropTypes.bool,
  onUpload: PropTypes.func.isRequired,
  onClear: PropTypes.func.isRequired,
};

// Modal for adding/editing quiz questions (multiple choice, essay, or file upload) with a 100-point budget.
export default function QuestionFormModal({
  isOpen,
  initialQuestion = null,
  questionIndex = null,
  usedOtherPoints = 0,
  onClose,
  onSave
}) {
  const [questionType, setQuestionType] = useState('pg');
  const [text, setText] = useState('');
  const [imagePath, setImagePath] = useState(null);
  const [options, setOptions] = useState(['', '', '', '']);
  const [correctOption, setCorrectOption] = useState(0);
  const [answerKey, setAnswerKey] = useState('');
  const [points, setPoints] = useState('10');
  const [uploading, setUploading] = useState(false);

  const remainingPoints = Math.max(0, Number((100 - Number(usedOtherPoints || 0)).toFixed(2)));
  const syncToken = isOpen
    ? `${questionIndex ?? 'new'}:${remainingPoints}:${initialQuestion?.questionType || initialQuestion?.question_type || ''}:${initialQuestion?.text || ''}`
    : '';
  const [prevSyncToken, setPrevSyncToken] = useState('');

  // Hydrate form state when opening or switching questions without an effect cascading render.
  if (isOpen && syncToken !== prevSyncToken) {
    setPrevSyncToken(syncToken);
    const initial = deriveInitialQuestionValues(initialQuestion, remainingPoints);
    setQuestionType(initial.questionType);
    setText(initial.text);
    setImagePath(initial.imagePath);
    setOptions(initial.options);
    setCorrectOption(initial.correctOption);
    setAnswerKey(initial.answerKey);
    setPoints(initial.points);
  } else if (!isOpen && prevSyncToken !== '') {
    setPrevSyncToken('');
  }

  // Compresses selected question image to WebP before uploading to /quizzes/images.
  async function handleUploadImage(file) {
    if (!file) return;
    setUploading(true);
    try {
      const webpFile = await compressImageToWebP(file);
      const fd = new FormData();
      fd.append('image', webpFile, webpFile.name);
      const res = await api('/quizzes/images', { method: 'POST', body: fd });
      const uploadedPath = res?.imagePath || res?.image_path || null;
      if (!uploadedPath) {
        throw new Error('Server tidak mengembalikan alamat gambar soal.');
      }
      setImagePath(uploadedPath);
    } catch (err) {
      void showAlert.error('Gagal Unggah Gambar Soal', err.message || 'Pastikan format gambar JPG/PNG/WebP.');
    } finally {
      setUploading(false);
    }
  }

  // Validates text, remaining 100-point cap (0.001 float slack), and PG options before saving.
  function handleSubmit(e) {
    e.preventDefault();
    e.stopPropagation();
    const payload = buildValidatedQuestionPayload({
      questionType,
      text,
      imagePath,
      options,
      correctOption,
      answerKey,
      points,
      remainingPoints,
    });
    if (!payload) return;
    onSave(payload);
    onClose();
  }

  const resolvedImg = resolveImgUrl(imagePath);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={questionIndex !== null ? `Edit Soal #${questionIndex + 1}` : 'Tambah Soal Baru'}
      subtitle="Pilih tipe soal (Pilihan Ganda, Essay, atau Upload File) lalu lengkapi pertanyaan dan media pendukung."
      maxWidth="4xl"
    >
      <form onSubmit={handleSubmit} data-persist-form={questionIndex === null ? 'true' : undefined} className="space-y-5">
        {/* Step 1: question type */}
        <div>
          <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
            1. Pilih Tipe Soal <span className="text-red-600">*</span>
          </span>
          <div className="grid gap-3 sm:grid-cols-3">
            {QUESTION_TYPES.map((t) => {
              const active = questionType === t.id;
              const Icon = t.Icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setQuestionType(t.id)}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                    active
                      ? 'border-primary bg-primary/[0.06] shadow-xs ring-2 ring-primary/20 dark:bg-red-950/30'
                      : 'border-outline/70 bg-surface-lowest hover:border-primary/40 hover:bg-surface-low/60 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                  }`}
                >
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-lg ${
                      active ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-[#242424]'
                    }`}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-on-surface">{t.label}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted">{t.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: content and media/points workspace */}
        <div className="grid gap-5 lg:grid-cols-[1.25fr_0.85fr]">
          {/* Left column: prompt and answer options */}
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">
                2. {questionType === 'file_upload' ? 'Instruksi Tugas Upload File' : 'Pertanyaan Soal'} <span className="text-red-600">*</span>
              </label>
              <textarea
                rows={4}
                required
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  questionType === 'file_upload'
                    ? 'Contoh: Unggah foto/dokumen hasil inspeksi 5S di area kerja dalam format PDF atau JPG.'
                    : 'Tuliskan pertanyaan soal secara jelas di sini...'
                }
                className="w-full rounded-xl border border-outline bg-surface-lowest px-3.5 py-2.5 text-sm leading-relaxed text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
              />
            </div>

            {questionType === 'pg' ? (
              <PgOptionsEditor
                options={options}
                correctOption={correctOption}
                setOptions={setOptions}
                setCorrectOption={setCorrectOption}
              />
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">
                  3. {questionType === 'essay' ? 'Kunci Jawaban / Rubrik Penilaian (Opsional)' : 'Ketentuan Format & Batas File (Opsional)'}
                </label>
                <textarea
                  rows={4}
                  value={answerKey}
                  onChange={(e) => setAnswerKey(e.target.value)}
                  placeholder={
                    questionType === 'essay'
                      ? 'Tuliskan poin-poin kunci jawaban sebagai acuan penilaian instruktur...'
                      : 'Contoh: Format PDF/JPG/PNG, maksimal 5 MB.'
                  }
                  className="w-full rounded-xl border border-outline bg-surface-lowest px-3.5 py-2.5 text-sm text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                />
              </div>
            )}
          </div>

          {/* Right column: points and optional image */}
          <div className="space-y-4">
            <div className="rounded-xl border border-outline/70 bg-surface-low/50 p-4 dark:border-[#3f3f3f] dark:bg-[#242424]/40">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-muted">
                  Skor / Bobot Soal <span className="text-red-600">*</span>
                </span>
                <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-bold text-primary">
                  Sisa: {remainingPoints} / 100
                </span>
              </div>
              <input
                type="number"
                min="0"
                max={remainingPoints}
                step="0.5"
                required
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                placeholder="Contoh: 20"
                className="mt-2 h-10 w-full rounded-lg border border-outline bg-surface-lowest px-3 font-mono text-sm font-bold text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
              />
              <p className="mt-1.5 text-[11px] leading-snug text-muted">
                Total skor seluruh soal pada evaluasi ini maksimal <strong>100</strong> poin.
              </p>
            </div>

            <QuestionAttachmentPanel
              resolvedImg={resolvedImg}
              uploading={uploading}
              onUpload={handleUploadImage}
              onClear={() => setImagePath(null)}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-outline/50 pt-4 dark:border-[#2e2e2e]">
          <Button type="button" variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={uploading}>
            {questionIndex !== null ? 'Simpan Perubahan Soal' : 'Tambahkan Soal'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

QuestionFormModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  initialQuestion: PropTypes.shape({
    questionType: PropTypes.string,
    question_type: PropTypes.string,
    text: PropTypes.string,
    imagePath: PropTypes.string,
    image_path: PropTypes.string,
    options: PropTypes.array,
    correctOption: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    correct_option: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    answerKey: PropTypes.string,
    answer_key: PropTypes.string,
    points: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  }),
  questionIndex: PropTypes.number,
  usedOtherPoints: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
};
