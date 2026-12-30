import PropTypes from 'prop-types';
import { Check, X } from 'lucide-react';
import Button from '../../../components/Button';
import Modal from '../../../components/Modal';
import StatusBadge from '../../../components/StatusBadge';

export function formatEnrollmentDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

// Modal displaying full metadata and decision controls for a single course enrollment request.
export default function EnrollmentDetailModal({ viewingRequest, canDecide, busy, onClose, onDecide }) {
  return (
    <Modal
      isOpen={Boolean(viewingRequest)}
      onClose={onClose}
      title="Detail Permintaan Akses Course"
      subtitle="Informasi lengkap pengajuan akses course pembelajaran."
      maxWidth="2xl"
    >
      {viewingRequest && (
        <div className="space-y-5">
          <div className="flex items-center gap-4 rounded-xl border border-outline/60 bg-surface-low/40 p-4 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
            <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-lg font-bold text-primary dark:bg-red-950/40 dark:text-red-300">
              {viewingRequest.student_name?.charAt(0)?.toUpperCase() || 'S'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-on-surface truncate">{viewingRequest.student_name}</h3>
                <StatusBadge status={viewingRequest.status} />
              </div>
              <p className="mt-0.5 font-mono text-xs text-muted">NPK: {viewingRequest.student_npk}</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a] sm:col-span-2">
              <span className="text-muted block">Course Dituju</span>
              <span className="font-semibold text-on-surface text-sm mt-0.5 block">{viewingRequest.course_title}</span>
              <span className="font-mono text-muted text-[11px] block mt-0.5">Kode: {viewingRequest.course_code}</span>
            </div>

            <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="text-muted block">Sumber Pengajuan</span>
              <span className="font-semibold text-on-surface mt-0.5 block">
                {viewingRequest.request_type === 'teacher_recommendation'
                  ? 'Rekomendasi Teacher'
                  : 'Permintaan Mandiri Student'}
              </span>
              <span className="font-mono text-muted text-[11px] block mt-0.5">
                Oleh NPK: {viewingRequest.requested_by_npk || '—'}
              </span>
            </div>

            <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="text-muted block">Waktu Pengajuan</span>
              <span className="font-semibold text-on-surface mt-0.5 block">
                {formatEnrollmentDate(viewingRequest.requested_at)}
              </span>
            </div>

            {viewingRequest.request_note && (
              <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a] sm:col-span-2">
                <span className="text-muted block">Catatan Pengajuan</span>
                <p className="mt-1 whitespace-pre-wrap font-medium text-on-surface leading-5">
                  {viewingRequest.request_note}
                </p>
              </div>
            )}

            {viewingRequest.decision_note && (
              <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 dark:border-red-900/60 dark:bg-red-950/30 sm:col-span-2">
                <span className="text-red-700 dark:text-red-300 font-semibold block">Catatan Keputusan</span>
                <p className="mt-1 whitespace-pre-wrap text-red-900 dark:text-red-200 leading-5">
                  {viewingRequest.decision_note}
                </p>
                {viewingRequest.decision_by_npk && (
                  <span className="text-muted text-[11px] block mt-1">
                    Diputus oleh NPK: {viewingRequest.decision_by_npk}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline/40 pt-4 dark:border-[#2e2e2e]">
            <div className="flex gap-2">
              {canDecide && viewingRequest.status === 'pending' && (
                <>
                  <Button
                    size="sm"
                    variant="success"
                    disabled={busy}
                    icon={<Check className="size-3.5" />}
                    onClick={() => {
                      const req = viewingRequest;
                      onClose();
                      void onDecide(req, 'approved');
                    }}
                  >
                    Setujui
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={busy}
                    icon={<X className="size-3.5" />}
                    onClick={() => {
                      const req = viewingRequest;
                      onClose();
                      void onDecide(req, 'rejected');
                    }}
                  >
                    Tolak
                  </Button>
                </>
              )}
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Tutup
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

EnrollmentDetailModal.propTypes = {
  viewingRequest: PropTypes.shape({
    request_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    student_name: PropTypes.string,
    student_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    course_title: PropTypes.string,
    course_code: PropTypes.string,
    status: PropTypes.string,
    request_type: PropTypes.string,
    requested_by_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    requested_at: PropTypes.string,
    request_note: PropTypes.string,
    decision_note: PropTypes.string,
    decision_by_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    notes: PropTypes.string,
    created_at: PropTypes.string,
    reviewed_at: PropTypes.string,
    reviewer_name: PropTypes.string,
  }),
  canDecide: PropTypes.bool,
  busy: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onDecide: PropTypes.func.isRequired,
};
