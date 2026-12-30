import PropTypes from 'prop-types';
import { CheckCircle2, Clock } from 'lucide-react';
import Button from '../../../../components/Button';
import Modal from '../../../../components/Modal';
import StatusBadge from '../../../../components/StatusBadge';
import { FIELD_CLASS } from '../../../../constants/form-classes';
import { formatDateTimeId, formatReadingSeconds } from '../../utils/gradesUtils';

const MODAL_FIELD_CLASS = `mt-1.5 font-medium ${FIELD_CLASS}`;

const MATERIAL_PROGRESS_BADGES = {
  completed: { status: 'completed', label: 'Selesai' },
  in_progress: { status: 'pending_review', label: 'Belum Selesai' },
  not_started: { status: 'inactive', label: 'Belum Dibuka' },
};

function renderCourseMaterialDetailBody({
  materialDetailCourse,
  materialDetailLoading,
  materialDetailError,
  materialDetailData,
  onClose,
}) {
  if (materialDetailLoading) {
    return (
      <div className="grid min-h-48 place-items-center text-sm text-muted">
        Memuat rincian waktu buka dan penyelesaian materi...
      </div>
    );
  }
  if (materialDetailError) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
        {materialDetailError}
      </div>
    );
  }
  if (!materialDetailData) return null;

  const enroll = materialDetailData.enrollment || {};
  const mats = materialDetailData.materials || [];
  const sum = materialDetailData.summary || {};
  const pVal = Math.min(100, Math.max(0, Number(enroll.progress ?? materialDetailCourse?.progress ?? 0)));
  const isCompleted = enroll.enrollment_status === 'completed' || pVal >= 100;
  const courseOpenedLabel = formatDateTimeId(enroll.course_opened_at || materialDetailCourse?.course_opened_at);
  const courseCompletedLabel = formatDateTimeId(enroll.completed_at || materialDetailCourse?.completed_at);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-outline/50 bg-surface-low/50 p-3.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">
            Status &amp; Progres
          </span>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-lg font-bold tabular-nums text-on-surface">{pVal}%</span>
            <StatusBadge
              status={isCompleted ? 'completed' : 'pending_review'}
              label={isCompleted ? 'Selesai' : 'Belum Selesai'}
            />
          </div>
        </div>
        <div className="rounded-xl border border-outline/50 bg-surface-low/50 p-3.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Course Dibuka</span>
          <span className="mt-1.5 block text-xs font-bold text-on-surface">{courseOpenedLabel || 'Belum dibuka'}</span>
          {courseCompletedLabel && (
            <span className="mt-0.5 block text-[11px] text-emerald-600 dark:text-emerald-400">
              Selesai: {courseCompletedLabel}
            </span>
          )}
        </div>
        <div className="rounded-xl border border-outline/50 bg-surface-low/50 p-3.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Materi Selesai</span>
          <span className="mt-1.5 block text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {sum.completedMaterials ?? 0} / {sum.totalMaterials ?? mats.length}
          </span>
        </div>
        <div className="rounded-xl border border-outline/50 bg-surface-low/50 p-3.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">
            Sedang / Belum Dibuka
          </span>
          <span className="mt-1.5 block text-xs font-semibold text-on-surface">
            {sum.inProgressMaterials ?? 0} sedang dibaca · {sum.notStartedMaterials ?? 0} belum dibuka
          </span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-outline/60 dark:border-[#2e2e2e]">
        <table className="w-full min-w-[740px] border-collapse text-center text-xs">
          <thead>
            <tr className="border-b border-outline bg-[#f3f1ee] text-[11px] font-bold uppercase tracking-wider text-[#25292e] dark:border-[#2e2e2e] dark:bg-[#202020] dark:text-[#ededed]">
              <th className="px-3.5 py-3 text-center">Sesi / Modul &amp; Materi</th>
              <th className="px-3 py-3 text-center">Status</th>
              <th className="px-3 py-3 text-center">Waktu Materi Dibuka</th>
              <th className="px-3 py-3 text-center">Waktu Disubmit / Selesai</th>
              <th className="px-3 py-3 text-center">Durasi Baca</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline/40 bg-surface-lowest dark:divide-[#2e2e2e] dark:bg-[#1a1a1a]">
            {mats.map((m) => {
              const badge = MATERIAL_PROGRESS_BADGES[m.progress_status] || MATERIAL_PROGRESS_BADGES.not_started;
              const matOpened = formatDateTimeId(m.opened_at);
              const matCompleted = formatDateTimeId(m.completed_at);
              return (
                <tr key={m.material_id} className="transition hover:bg-surface-low/50 dark:hover:bg-[#242424]/40">
                  <td className="px-3.5 py-3">
                    <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                      {m.session_title}
                    </span>
                    <span className="mt-0.5 block font-semibold text-on-surface">{m.material_title}</span>
                    <span className="mt-0.5 block text-[10.5px] text-muted">
                      Tipe: {String(m.material_type || 'text').toUpperCase()} · Min. baca {m.min_read_minutes ?? 1} mnt
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-center">
                    <StatusBadge status={badge.status} label={badge.label} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {matOpened ? (
                      <span className="inline-flex items-center gap-1.5 font-medium tabular-nums text-on-surface">
                        <Clock className="size-3.5 text-muted" />
                        {matOpened}
                      </span>
                    ) : (
                      <span className="text-muted">Belum dibuka</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {matCompleted ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="size-3.5" />
                        {matCompleted}
                      </span>
                    ) : (
                      <span className="text-muted">Belum selesai</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-center font-mono text-muted">
                    {formatReadingSeconds(m.reading_seconds)}
                  </td>
                </tr>
              );
            })}
            {!mats.length && (
              <tr className="dls-empty-row">
                <td colSpan={5} className="dls-empty-cell px-4 py-10 text-center text-muted">
                  <div className="dls-empty-state flex w-full flex-col items-center justify-center text-center">
                    <p className="text-sm font-medium text-muted">Belum ada materi aktif pada course ini.</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>
          Tutup
        </Button>
      </div>
    </div>
  );
}

// Modal displaying per-material opening times, completion times, and reading durations for a course enrollment.
export function CourseMaterialDetailModal({
  materialDetailCourse,
  materialDetailLoading,
  materialDetailError,
  materialDetailData,
  onClose,
}) {
  return (
    <Modal
      isOpen={Boolean(materialDetailCourse)}
      onClose={onClose}
      title="Detail Materi & Waktu Pengerjaan Course"
      subtitle={
        materialDetailCourse
          ? `${materialDetailCourse.student_name || materialDetailCourse.student_npk} (${materialDetailCourse.student_npk}) · ${materialDetailCourse.course_title || materialDetailCourse.course_code} (${materialDetailCourse.course_code})`
          : ''
      }
      maxWidth="4xl"
    >
      {renderCourseMaterialDetailBody({
        materialDetailCourse,
        materialDetailLoading,
        materialDetailError,
        materialDetailData,
        onClose,
      })}
    </Modal>
  );
}

CourseMaterialDetailModal.propTypes = {
  materialDetailCourse: PropTypes.shape({
    student_name: PropTypes.string,
    student_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    course_title: PropTypes.string,
    course_code: PropTypes.string,
    progress: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    course_opened_at: PropTypes.string,
    completed_at: PropTypes.string,
  }),
  materialDetailLoading: PropTypes.bool,
  materialDetailError: PropTypes.string,
  materialDetailData: PropTypes.shape({
    enrollment: PropTypes.object,
    materials: PropTypes.array,
    summary: PropTypes.object,
  }),
  onClose: PropTypes.func.isRequired,
};

// Modal for sending direct in-app or email reminders about a course grade.
export function GradesNotifyModal({ notifying, sendEmail, setSendEmail, busy, onClose, onSubmit }) {
  return (
    <Modal
      isOpen={Boolean(notifying)}
      onClose={onClose}
      title="Kirim Pesan ke Student"
      subtitle={
        notifying
          ? `Penerima: ${notifying.student_name || notifying.student_npk} (${notifying.student_npk}) · ${notifying.course_title || notifying.course_code}`
          : ''
      }
      maxWidth="xl"
    >
      {notifying && (
        <form onSubmit={onSubmit} data-persist-form="true" className="space-y-4">
          <label className="block text-xs font-bold text-on-surface-variant">
            Judul <span className="text-red-600">*</span>
            <input
              name="title"
              required
              minLength="3"
              maxLength="180"
              defaultValue={
                notifying.score == null
                  ? `Pengingat course ${notifying.course_title || notifying.course_code}`
                  : `Nilai course ${notifying.course_title || notifying.course_code}`
              }
              className={MODAL_FIELD_CLASS}
            />
          </label>

          <label className="block text-xs font-bold text-on-surface-variant">
            Pesan <span className="text-red-600">*</span>
            <textarea
              name="message"
              required
              maxLength="2000"
              rows="4"
              defaultValue={
                notifying.score == null
                  ? `Mohon selesaikan tugas pada course ${notifying.course_title || notifying.course_code}.`
                  : `Nilai Anda untuk course ${notifying.course_title || notifying.course_code} adalah ${notifying.score}. ${notifying.grade_feedback || ''}`
              }
              className="mt-1.5 w-full rounded-md border border-outline bg-surface-lowest p-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
            />
          </label>

          <div className="flex items-start gap-3 rounded-lg border border-outline/50 bg-surface-low/50 p-3 text-xs dark:border-[#2e2e2e] dark:bg-[#242424]/40">
            <input
              id="grades-send-email"
              type="checkbox"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              className="mt-0.5 size-4 cursor-pointer rounded accent-primary"
            />
            <label htmlFor="grades-send-email" className="cursor-pointer">
              <strong className="text-on-surface">Kirim juga melalui email</strong>
              <span className="mt-0.5 block text-muted">
                Email masuk antrean jika SMTP aktif dan Student memiliki alamat email.
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" variant="primary" disabled={busy} loading={busy}>
              Kirim Pesan
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

GradesNotifyModal.propTypes = {
  notifying: PropTypes.shape({
    student_name: PropTypes.string,
    student_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    course_title: PropTypes.string,
    course_code: PropTypes.string,
    score: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    grade_feedback: PropTypes.string,
  }),
  sendEmail: PropTypes.bool,
  setSendEmail: PropTypes.func.isRequired,
  busy: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};
