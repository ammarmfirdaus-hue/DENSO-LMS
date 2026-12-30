import PropTypes from 'prop-types';
import { Save, Send } from 'lucide-react';
import Button from '../../../../components/Button';
import StatusBadge from '../../../../components/StatusBadge';

// Attempt overview header, violation log alert, and score/feedback draft & publish form.
export default function AttemptSummaryForm({
  activeAttempt,
  canEditGrades,
  computedStats,
  feedbackInput,
  onFeedbackChange,
  saving,
  releasing,
  onSaveDraft,
  onRelease,
}) {
  const isPostTest =
    activeAttempt.quiz_type !== 'module_quiz' &&
    activeAttempt.exam_label !== 'Pretest' &&
    activeAttempt.exam_label !== 'Quiz Modul';
  const scorePassed = Number(activeAttempt.score) >= Number(activeAttempt.passing_score ?? 75);
  const autoPassed = Number(computedStats.totalScore) >= Number(activeAttempt.passing_score ?? 75);
  return (
    <div className="grid gap-4 rounded-2xl border border-outline/60 bg-surface-low/50 p-4 lg:grid-cols-[1fr_360px] dark:border-[#2e2e2e] dark:bg-[#242424]/40">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-bold text-on-surface">{activeAttempt.quiz_title}</h3>
          <StatusBadge
            status={activeAttempt.score_released ? 'published' : 'pending_review'}
            label={activeAttempt.score_released ? 'Nilai Dipublikasikan' : 'Menunggu Publikasi Nilai'}
          />
          {isPostTest && (
            <StatusBadge
              status={scorePassed ? 'completed' : 'draft'}
              label={scorePassed ? 'Lulus KKM' : 'Belum Lulus / Perlu Koreksi'}
            />
          )}
          <StatusBadge
            status={activeAttempt.is_auto_submit ? 'rejected' : 'completed'}
            label={
              activeAttempt.is_auto_submit
                ? `Auto-Submit (${activeAttempt.violation_count || 0} Pelanggaran)`
                : 'Submit Normal'
            }
          />
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
          <span>
            Skor saat ini: <strong className="font-mono text-sm text-on-surface">{activeAttempt.score}</strong> / 100
          </span>
          {isPostTest && (
            <span>
              KKM: <strong className="font-mono text-on-surface">{activeAttempt.passing_score}</strong>
            </span>
          )}
          <span>
            PG Benar: <strong className="font-mono text-on-surface">{activeAttempt.correct_count}</strong> /{' '}
            {activeAttempt.total_questions} soal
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
                  minute: '2-digit',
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
                {activeAttempt.violation_logs
                  .map((log, lIdx) => ({
                    log,
                    seq: log.count ?? lIdx + 1,
                    entryKey: `violation-${log.at || lIdx}-${log.count ?? lIdx}-${log.type || 'log'}`,
                  }))
                  .map(({ log, seq, entryKey }) => (
                    <li key={entryKey} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        #{seq}: {log.reason || log.type}
                      </span>
                      {log.at && (
                        <span className="font-mono text-[10.5px] opacity-80">
                          {new Date(log.at).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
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
        <form
          onSubmit={onSaveDraft}
          className="space-y-2.5 rounded-xl border border-outline/60 bg-surface-lowest p-3.5 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
        >
          <div className="flex items-center justify-between rounded-lg bg-surface-low/80 px-3 py-2 dark:bg-[#242424]/70">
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
            {(() => {
              const passColor = autoPassed ? 'text-emerald-600' : 'text-primary';
              const scoreColor = isPostTest ? passColor : 'text-on-surface';
              return (
                <span className={`font-mono text-xl font-extrabold ${scoreColor}`}>
                  {computedStats.totalScore}
                  <span className="text-xs font-semibold text-muted"> / 100</span>
                </span>
              );
            })()}
          </div>
          <label className="block text-[11px] font-bold text-muted">
            <span>Catatan / Umpan Balik</span>
            <input
              type="text"
              maxLength="1000"
              data-persist-managed="true"
              value={feedbackInput}
              onChange={(e) => onFeedbackChange(e.target.value)}
              placeholder="Catatan penilaian untuk student (opsional)..."
              className="mt-1 h-9 w-full rounded-lg border border-outline bg-surface-lowest px-2.5 text-xs text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#121212]"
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
              onClick={onRelease}
              className="w-full justify-center"
            >
              {activeAttempt.score_released ? 'Perbarui & Kirim' : 'Publikasikan'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

AttemptSummaryForm.propTypes = {
  activeAttempt: PropTypes.shape({
    quiz_title: PropTypes.string,
    quiz_type: PropTypes.string,
    exam_label: PropTypes.string,
    score_released: PropTypes.oneOfType([PropTypes.bool, PropTypes.number]),
    score: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    passing_score: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    is_auto_submit: PropTypes.oneOfType([PropTypes.bool, PropTypes.number]),
    violation_count: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    max_tab_violations: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    correct_count: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    total_questions: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    submitted_at: PropTypes.string,
    has_manual_questions: PropTypes.oneOfType([PropTypes.bool, PropTypes.number]),
    violation_logs: PropTypes.array,
  }).isRequired,
  canEditGrades: PropTypes.bool,
  computedStats: PropTypes.shape({
    correctCount: PropTypes.number,
    totalQuestions: PropTypes.number,
    ungradedIndices: PropTypes.array,
    totalScore: PropTypes.number,
  }).isRequired,
  feedbackInput: PropTypes.string.isRequired,
  onFeedbackChange: PropTypes.func.isRequired,
  saving: PropTypes.bool,
  releasing: PropTypes.bool,
  onSaveDraft: PropTypes.func.isRequired,
  onRelease: PropTypes.func.isRequired,
};
