import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  Save,
  Send,
  XCircle
} from 'lucide-react';
import { API_BASE, api, fetchApi } from '../../api/client';
import Modal from '../../components/Modal';
import Button from '../../components/Button';
import StatusBadge from '../../components/StatusBadge';
import showAlert from '../../utils/alert';

const PdfCanvasViewer = lazy(() => import('../materials/PdfCanvasViewer'));

function resolveQuestionImageUrl(imagePath) {
  if (!imagePath) return '';
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  const base = String(API_BASE || '').replace(/\/+$/, '');
  return `${base}${imagePath.startsWith('/') ? imagePath : `/${imagePath}`}`;
}

/**
 * Merender file gambar ke elemen <canvas> secara responsif (mendukung zoom & anti-taint via Blob URL).
 */
function ImageCanvasPreview({ blobUrl, alt }) {
  const canvasRef = useRef(null);
  const [dimensions, setDimensions] = useState(null);

  useEffect(() => {
    if (!blobUrl) return undefined;
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (!active || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      setDimensions({ w: canvas.width, h: canvas.height });
    };
    img.src = blobUrl;
    return () => {
      active = false;
    };
  }, [blobUrl]);

  return (
    <div className="space-y-2">
      <div className="overflow-auto rounded-xl border border-outline/60 bg-slate-950/5 p-3 dark:border-slate-700 dark:bg-slate-950/60">
        <canvas
          ref={canvasRef}
          aria-label={alt}
          title="Klik untuk memperbesar gambar jawaban"
          onClick={() => {
            if (!blobUrl) return;
            window.dispatchEvent(
              new CustomEvent('dls:open-image-preview', {
                detail: {
                  src: blobUrl,
                  alt: alt || 'Gambar jawaban student',
                  width: dimensions?.w || 0,
                  height: dimensions?.h || 0
                }
              })
            );
          }}
          className="mx-auto block max-h-[60vh] max-w-full cursor-zoom-in rounded-lg shadow-xs"
          style={{ height: 'auto' }}
        />
      </div>
      {dimensions && (
        <p className="text-right font-mono text-[11px] text-muted">
          Canvas Preview · {dimensions.w} × {dimensions.h} px
        </p>
      )}
    </div>
  );
}

function StudentAnswerFilePreview({ answer }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [blobUrl, setBlobUrl] = useState('');
  const [mime, setMime] = useState(answer?.mimeType || '');
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  async function loadBlob() {
    if (!answer?.fileUrl) return;
    if (blobUrl) {
      setOpen((prev) => !prev);
      return;
    }
    setOpen(true);
    setLoading(true);
    setError('');
    try {
      const res = await fetchApi(answer.fileUrl);
      if (!res.ok) throw new Error('Gagal memuat file jawaban student.');
      const ct = res.headers.get('content-type') || answer.mimeType || '';
      const blob = await res.blob();
      setMime(ct || blob.type || '');
      setBlobUrl(URL.createObjectURL(blob));
    } catch (e) {
      setError(e.message || 'Gagal membuka pratinjau file.');
    } finally {
      setLoading(false);
    }
  }

  async function downloadFile() {
    if (!answer?.fileUrl) return;
    try {
      let url = blobUrl;
      let temp = false;
      if (!url) {
        const res = await fetchApi(answer.fileUrl);
        if (!res.ok) throw new Error('Gagal mengunduh file.');
        url = URL.createObjectURL(await res.blob());
        temp = true;
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = answer.originalName || 'jawaban-student';
      a.click();
      if (temp) setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      showAlert.error('Gagal Mengunduh File', e.message);
    }
  }

  const ext = String(answer?.originalName || answer?.filePath || '').split('.').pop().toLowerCase();
  const isPdf = mime.includes('pdf') || ext === 'pdf';
  const isImage = mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext);
  const sizeKb = answer?.size ? `${(Number(answer.size) / 1024).toFixed(1)} KB` : '';

  if (!answer?.fileUrl) {
    return <p className="text-xs italic text-muted">Student belum mengunggah file jawaban.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline/60 bg-surface-low/60 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800/50">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileText className="size-4 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-on-surface">{answer.originalName}</p>
            <p className="text-[11px] text-muted">
              {ext.toUpperCase()} {sizeKb ? `· ${sizeKb}` : ''}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {(isPdf || isImage) && (
            <Button
              type="button"
              size="xs"
              variant="outline"
              icon={<Eye className="size-3.5" />}
              onClick={loadBlob}
              loading={loading}
            >
              {open ? 'Tutup Pratinjau' : 'Pratinjau Canvas'}
            </Button>
          )}
          <Button
            type="button"
            size="xs"
            variant="secondary"
            icon={<Download className="size-3.5" />}
            onClick={downloadFile}
          >
            Unduh
          </Button>
        </div>
      </div>

      {open && (
        <div>
          {loading ? (
            <div className="grid min-h-32 place-items-center rounded-xl border border-outline/50 bg-surface-low/40 text-xs text-muted">
              Memuat pratinjau canvas...
            </div>
          ) : error ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </p>
          ) : blobUrl ? (
            isPdf ? (
              <Suspense fallback={<div className="h-[360px] rounded-xl border border-outline/50 bg-surface-low/40 p-4 text-center text-xs text-muted">Memuat penampil PDF...</div>}>
                <PdfCanvasViewer url={blobUrl} title={answer.originalName || 'Dokumen PDF'} />
              </Suspense>
            ) : isImage ? (
              <ImageCanvasPreview blobUrl={blobUrl} alt={answer.originalName || 'Gambar jawaban'} />
            ) : (
              <p className="text-xs text-muted">
                Format dokumen ini tidak mendukung pratinjau langsung. Gunakan tombol Unduh di atas.
              </p>
            )
          ) : null}
        </div>
      )}
    </div>
  );
}

function readGradeDraft(attemptId) {
  if (!attemptId) return null;
  try {
    const raw = localStorage.getItem(`dls_draft_grade_attempt_${attemptId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeGradeDraft(attemptId, payload) {
  if (!attemptId) return;
  try {
    localStorage.setItem(`dls_draft_grade_attempt_${attemptId}`, JSON.stringify(payload));
  } catch {}
}

function removeGradeDraft(attemptId) {
  if (!attemptId) return;
  try {
    localStorage.removeItem(`dls_draft_grade_attempt_${attemptId}`);
  } catch {}
}

export default function StudentQuizAnswersModal({
  courseRow,
  canEditGrades,
  initialAttemptId = null,
  onClose,
  onScoreSaved
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [selectedAttemptId, setSelectedAttemptId] = useState(null);
  const [feedbackInput, setFeedbackInput] = useState('');
  const [questionResults, setQuestionResults] = useState({}); // { [questionId]: true | false | null }
  const [saving, setSaving] = useState(false);
  const [releasing, setReleasing] = useState(false);

  async function loadAttempts() {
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
          (initialAttemptId && list.find((a) => Number(a.attempt_id) === Number(initialAttemptId))) ||
          list[0];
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
  }

  useEffect(() => {
    if (courseRow) loadAttempts();
  }, [courseRow?.student_npk, courseRow?.course_code, initialAttemptId]);

  const attempts = data?.attempts || [];
  const activeAttempt =
    attempts.find((a) => a.attempt_id === selectedAttemptId) || attempts[0] || null;

  useEffect(() => {
    if (activeAttempt) {
      const saved = readGradeDraft(activeAttempt.attempt_id);
      setFeedbackInput(
        saved && typeof saved.feedback === 'string'
          ? saved.feedback
          : (activeAttempt.grader_feedback || courseRow?.grade_feedback || '')
      );
      const initialMap = {};
      (activeAttempt.questions || []).forEach((q) => {
        if (q.question_type === 'pg') {
          initialMap[String(q.question_id)] = Boolean(q.is_correct);
        } else if (q.is_correct === true || q.is_correct === false) {
          initialMap[String(q.question_id)] = q.is_correct;
        } else {
          initialMap[String(q.question_id)] = null;
        }
      });
      if (saved && saved.results && typeof saved.results === 'object') {
        Object.entries(saved.results).forEach(([k, v]) => {
          if (v === true || v === false) initialMap[k] = v;
        });
      }
      setQuestionResults(initialMap);
    }
  }, [activeAttempt?.attempt_id, activeAttempt?.score, activeAttempt?.score_released]);

  const computedStats = (() => {
    const qs = activeAttempt?.questions || [];
    let totalScore = 0;
    let correctCount = 0;
    let ungradedIndices = [];
    qs.forEach((q, idx) => {
      const verdict = questionResults[String(q.question_id)];
      if (verdict === true) {
        totalScore += Number(q.points ?? 0);
        correctCount += 1;
      } else if (verdict !== false) {
        ungradedIndices.push(idx + 1);
      }
    });
    return {
      totalScore: Math.min(100, Number(totalScore.toFixed(2))),
      correctCount,
      totalQuestions: qs.length,
      ungradedIndices
    };
  })();

  function setQuestionVerdict(questionId, isCorrect) {
    setQuestionResults((prev) => {
      const next = { ...prev, [String(questionId)]: Boolean(isCorrect) };
      if (activeAttempt?.attempt_id) {
        writeGradeDraft(activeAttempt.attempt_id, { feedback: feedbackInput, results: next });
      }
      return next;
    });
  }

  async function saveScoreAction(releaseScore = false) {
    if (!activeAttempt || !courseRow) return;
    if (releaseScore && computedStats.ungradedIndices.length > 0) {
      showAlert.warning(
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
            releaseScore
          })
        }
      );
      removeGradeDraft(activeAttempt.attempt_id);
      showAlert.success(
        releaseScore ? 'Nilai Dipublikasikan ke Student' : 'Koreksi Nilai Disimpan',
        releaseScore
          ? `Skor akhir ${computedStats.totalScore} / 100 untuk ${activeAttempt.quiz_title} telah dipublikasikan beserta modal & notifikasi real-time ke student.`
          : `Hasil koreksi (skor sementara ${computedStats.totalScore} / 100) berhasil disimpan sebagai draft.`
      );
      await loadAttempts();
      onScoreSaved?.();
    } catch (err) {
      showAlert.error('Gagal Menyimpan Nilai', err.message);
    } finally {
      setSaving(false);
      setReleasing(false);
    }
  }

  async function saveManualScore(e) {
    e.preventDefault();
    await saveScoreAction(false);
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
      {loading ? (
        <div className="grid min-h-48 place-items-center text-sm text-muted">
          Memuat jawaban ujian student...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      ) : !attempts.length ? (
        <div className="rounded-xl border border-dashed border-outline/70 p-10 text-center">
          <ClipboardCheck className="mx-auto size-10 text-muted opacity-50" />
          <p className="mt-3 text-sm font-bold text-on-surface">Belum Ada Jawaban Ujian / Quiz</p>
          <p className="mt-1 text-xs text-muted">
            Student ini belum mengerjakan Pretest, Quiz Modul, atau Post Test pada course ini.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Tab Pilihan Attempt (Pretest / Quiz Modul / Post Test) */}
          {attempts.length > 1 && (
            <div className="flex flex-wrap gap-2 border-b border-outline/40 pb-3 dark:border-slate-800">
              {attempts.map((att) => {
                const active = att.attempt_id === activeAttempt?.attempt_id;
                const typeTag =
                  att.session_category === 'pretest'
                    ? 'Pretest'
                    : att.quiz_type === 'module_quiz'
                      ? 'Quiz Modul'
                      : 'Post Test';
                return (
                  <button
                    key={att.attempt_id}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setSelectedAttemptId(att.attempt_id)}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-primary text-white shadow-xs'
                        : 'border border-outline/60 bg-surface-lowest text-on-surface hover:border-primary/50 dark:border-slate-700 dark:bg-slate-900'
                    }`}
                  >
                    <span>{typeTag}: {att.quiz_title}</span>
                    <span className="font-mono opacity-85">({att.score})</span>
                    {att.is_auto_submit && (
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'}`}>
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
              {/* Ringkasan & Form Penilaian Manual */}
              <div className="grid gap-4 rounded-2xl border border-outline/60 bg-surface-low/50 p-4 lg:grid-cols-[1fr_360px] dark:border-slate-800 dark:bg-slate-800/40">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-on-surface">{activeAttempt.quiz_title}</h3>
                    <StatusBadge
                      status={activeAttempt.score_released ? 'published' : 'pending_review'}
                      label={activeAttempt.score_released ? 'Nilai Dipublikasikan' : 'Menunggu Publikasi Nilai'}
                      dot
                    />
                    <StatusBadge
                      status={activeAttempt.score >= activeAttempt.passing_score ? 'completed' : 'draft'}
                      label={activeAttempt.score >= activeAttempt.passing_score ? 'Lulus KKM' : 'Belum Lulus / Perlu Koreksi'}
                    />
                    <StatusBadge
                      status={activeAttempt.is_auto_submit ? 'rejected' : 'completed'}
                      label={
                        activeAttempt.is_auto_submit
                          ? `Auto-Submit (${activeAttempt.violation_count || 0} Pelanggaran)`
                          : 'Submit Normal'
                      }
                      dot
                    />
                  </div>
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                    <span>
                      Skor saat ini:{' '}
                      <strong className="font-mono text-sm text-on-surface">{activeAttempt.score}</strong> / 100
                    </span>
                    <span>
                      KKM: <strong className="font-mono text-on-surface">{activeAttempt.passing_score}</strong>
                    </span>
                    <span>
                      PG Benar: <strong className="font-mono text-on-surface">{activeAttempt.correct_count}</strong> / {activeAttempt.total_questions} soal
                    </span>
                    {activeAttempt.submitted_at && (
                      <span>
                        Dikirim:{' '}
                        <strong className="text-on-surface">
                          {new Date(activeAttempt.submitted_at).toLocaleString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </strong>
                      </span>
                    )}
                  </div>
                  {activeAttempt.has_manual_questions && (
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                      Ujian ini memuat soal Essay / Upload File. Periksa jawaban di bawah lalu simpan skor akhir.
                    </p>
                  )}
                  {(activeAttempt.is_auto_submit || (activeAttempt.violation_logs || []).length > 0) && (
                    <div className="mt-2 rounded-xl border border-red-200 bg-red-50/70 p-3 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
                      <p className="font-bold">
                        {activeAttempt.is_auto_submit
                          ? `Dikirim Otomatis (Auto-Submit) · ${activeAttempt.violation_count || 0} Pelanggaran (Batas maks. ${activeAttempt.max_tab_violations ?? 3}×)`
                          : `Tercatat ${activeAttempt.violation_count || 0} Peringatan Pelanggaran Fokus`}
                      </p>
                      {(activeAttempt.violation_logs || []).length > 0 && (
                        <ul className="mt-1.5 space-y-1 text-[11px] opacity-90">
                          {activeAttempt.violation_logs.map((log, lIdx) => (
                            <li key={lIdx} className="flex flex-wrap items-center justify-between gap-2">
                              <span>
                                #{log.count ?? lIdx + 1}: {log.reason || log.type}
                              </span>
                              {log.at && (
                                <span className="font-mono text-[10.5px] opacity-80">
                                  {new Date(log.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                {canEditGrades && (
                  <form onSubmit={saveManualScore} className="space-y-2.5 rounded-xl border border-outline/60 bg-surface-lowest p-3.5 dark:border-slate-700 dark:bg-slate-900">
                    <div className="flex items-center justify-between rounded-lg bg-surface-low/80 px-3 py-2 dark:bg-slate-800/70">
                      <div>
                        <span className="block text-[10.5px] font-bold uppercase tracking-wider text-muted">
                          Skor Otomatis (Bobot Soal Benar)
                        </span>
                        <span className="text-[11px] text-muted">
                          {computedStats.correctCount} / {computedStats.totalQuestions} benar
                          {computedStats.ungradedIndices.length > 0
                            ? ` · ${computedStats.ungradedIndices.length} belum dikoreksi`
                            : ' · Semua soal terkoreksi'}
                        </span>
                      </div>
                      <span className={`font-mono text-xl font-extrabold ${computedStats.totalScore >= activeAttempt.passing_score ? 'text-emerald-600' : 'text-primary'}`}>
                        {computedStats.totalScore}
                        <span className="text-xs font-semibold text-muted"> / 100</span>
                      </span>
                    </div>
                    <label className="block text-[11px] font-bold text-muted">
                      Catatan / Umpan Balik
                      <input
                        type="text"
                        maxLength="1000"
                        data-persist-managed="true"
                        value={feedbackInput}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setFeedbackInput(nextVal);
                          if (activeAttempt?.attempt_id) {
                            writeGradeDraft(activeAttempt.attempt_id, {
                              feedback: nextVal,
                              results: questionResults
                            });
                          }
                        }}
                        placeholder="Catatan penilaian untuk student (opsional)..."
                        className="mt-1 h-9 w-full rounded-lg border border-outline bg-surface-lowest px-2.5 text-xs text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-950"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="submit"
                        size="xs"
                        variant="outline"
                        disabled={saving || releasing}
                        loading={saving}
                        icon={<Save className="size-3.5" />}
                        className="w-full justify-center"
                      >
                        Simpan Koreksi
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="primary"
                        disabled={saving || releasing}
                        loading={releasing}
                        icon={<Send className="size-3.5" />}
                        onClick={() => saveScoreAction(true)}
                        className="w-full justify-center"
                      >
                        {activeAttempt.score_released ? 'Perbarui & Kirim' : 'Publikasikan'}
                      </Button>
                    </div>
                  </form>
                )}
              </div>

              {/* Daftar Soal & Jawaban Student */}
              <div className="space-y-4">
                {(activeAttempt.questions || []).map((q, idx) => {
                  const ans = q.student_answer || {};
                  const typeLabel =
                    q.question_type === 'essay'
                      ? 'Essay'
                      : q.question_type === 'file_upload'
                        ? 'Upload File'
                        : 'Pilihan Ganda';
                  return (
                    <div
                      key={q.question_id}
                      className="rounded-xl border border-outline/60 bg-surface-lowest p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-3">
                          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 font-mono text-xs font-bold text-primary">
                            {idx + 1}
                          </span>
                          <div>
                            <span className="inline-block rounded-full border border-outline/60 bg-surface-low px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted dark:border-slate-700 dark:bg-slate-800">
                              {typeLabel}
                            </span>
                            <p className="mt-1 text-sm font-semibold leading-relaxed text-on-surface">
                              {q.question_text}
                            </p>
                            {q.image_path && (
                              <div className="mt-2.5 overflow-hidden rounded-lg border border-outline/60 bg-white p-1.5 dark:border-slate-700 dark:bg-slate-950">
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
                          <span className="rounded-full border border-outline/60 bg-surface-low px-2.5 py-1 font-mono text-[11px] font-bold text-on-surface-variant dark:border-slate-700 dark:bg-slate-800">
                            Bobot: {Number(q.points ?? 10)} poin
                          </span>
                          {q.question_type === 'pg' ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                                q.is_correct
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                  : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                              }`}
                            >
                              {q.is_correct ? (
                                <>
                                  <CheckCircle2 className="size-3.5" /> Benar (+{Number(q.points ?? 10)})
                                </>
                              ) : (
                                <>
                                  <XCircle className="size-3.5" /> Salah (0)
                                </>
                              )}
                            </span>
                          ) : canEditGrades ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                data-dls-action-ignore="true"
                                onClick={() => setQuestionVerdict(q.question_id, true)}
                                className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition ${
                                  questionResults[String(q.question_id)] === true
                                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs'
                                    : 'border-emerald-300 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100'
                                }`}
                              >
                                <CheckCircle2 className="size-3.5" />
                                <span>Benar (+{Number(q.points ?? 10)})</span>
                              </button>
                              <button
                                type="button"
                                data-dls-action-ignore="true"
                                onClick={() => setQuestionVerdict(q.question_id, false)}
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
                          ) : (
                            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                              {questionResults[String(q.question_id)] === true
                                ? `Benar (+${Number(q.points ?? 10)})`
                                : questionResults[String(q.question_id)] === false
                                  ? 'Salah (0)'
                                  : 'Belum Dikoreksi'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3.5 pl-0 sm:pl-10">
                        {q.question_type === 'pg' && (
                          <div className="space-y-2">
                            {ans.selectedIndex == null && (
                              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                Student belum memilih jawaban untuk soal ini{activeAttempt.is_auto_submit ? ' (terhenti karena Auto-Submit)' : ''}.
                              </p>
                            )}
                            <div className="grid gap-2 sm:grid-cols-2">
                            {(q.options || []).map((opt, oIdx) => {
                              const isSelected = ans.selectedIndex === oIdx;
                              const isCorrectOpt = Number(q.correct_option) === oIdx;
                              return (
                                <div
                                  key={oIdx}
                                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                                    isSelected && isCorrectOpt
                                      ? 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200'
                                      : isSelected && !isCorrectOpt
                                        ? 'border-red-400 bg-red-50 font-semibold text-red-900 dark:border-red-700 dark:bg-red-950/40 dark:text-red-200'
                                        : isCorrectOpt
                                          ? 'border-emerald-300 bg-emerald-50/50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300'
                                          : 'border-outline/50 bg-surface-low/40 text-muted dark:border-slate-800 dark:bg-slate-800/40'
                                  }`}
                                >
                                  <span>
                                    <strong>{String.fromCharCode(65 + oIdx)}.</strong> {opt}
                                  </span>
                                  <span className="shrink-0 text-[10px] font-bold uppercase">
                                    {isSelected && isCorrectOpt
                                      ? 'Dipilih · Benar'
                                      : isSelected
                                        ? 'Dipilih Student'
                                        : isCorrectOpt
                                          ? 'Kunci Benar'
                                          : ''}
                                  </span>
                                </div>
                              );
                            })}
                            </div>
                          </div>
                        )}

                        {q.question_type === 'essay' && (
                          <div className="space-y-2.5">
                            <div className="rounded-xl border border-outline/60 bg-surface-low/50 p-3.5 dark:border-slate-700 dark:bg-slate-800/40">
                              <span className="block text-[10.5px] font-bold uppercase tracking-wider text-muted">
                                Jawaban Student
                              </span>
                              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-on-surface">
                                {ans.text || (
                                  <em className="text-muted">
                                    {activeAttempt.is_auto_submit
                                      ? '(Tidak dijawab — Auto-Submit)'
                                      : '(Tidak ada jawaban)'}
                                  </em>
                                )}
                              </p>
                            </div>
                            {q.answer_key && (
                              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                                <strong>Kunci / Pedoman Jawaban:</strong> {q.answer_key}
                              </div>
                            )}
                          </div>
                        )}

                        {q.question_type === 'file_upload' && (
                          <div className="space-y-2.5">
                            <StudentAnswerFilePreview answer={ans} />
                            {q.answer_key && (
                              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                                <strong>Catatan / Pedoman Penilaian:</strong> {q.answer_key}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

