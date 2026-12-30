import PropTypes from 'prop-types';
import { Pencil } from 'lucide-react';
import Button from '../../../components/Button';
import Modal from '../../../components/Modal';
import ReviewerTransferModalBase from '../../../components/ReviewerTransferModalBase';
import StatusBadge from '../../../components/StatusBadge';

// Modal for reassigning active review tasks before deactivation, deletion, or manual transfer.
export function ReviewerTransferModal({ transferTarget, reviewers, busy, onClose, onSubmit }) {
  return (
    <ReviewerTransferModalBase
      transferTarget={transferTarget}
      reviewers={reviewers.filter((reviewer) => reviewer.status === 'active')}
      busy={busy}
      onClose={onClose}
      onSubmit={onSubmit}
      hintText="Seluruh tugas yang masih menunggu review akan dipindahkan. Tautan reviewer lama dicabut, lalu tautan review baru dikirim ke reviewer tujuan."
    />
  );
}

ReviewerTransferModal.propTypes = {
  transferTarget: PropTypes.object,
  reviewers: PropTypes.array.isRequired,
  busy: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};

// Read-only detail modal displaying reviewer profile info and review workload summary.
export function ReviewerDetailModal({ viewingReviewer, onClose, onEdit }) {
  return (
    <Modal
      isOpen={Boolean(viewingReviewer)}
      onClose={onClose}
      title="Detail Reviewer"
      subtitle="Informasi akun dan riwayat peninjauan materi reviewer."
      maxWidth="2xl"
    >
      {viewingReviewer && (
        <div className="space-y-5">
          <div className="flex items-center gap-4 rounded-xl border border-outline/60 bg-surface-low/40 p-4 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
            <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-[#173e67]/10 text-xl font-bold text-[#173e67] dark:bg-sky-900/40 dark:text-sky-300">
              {viewingReviewer.fullname?.charAt(0)?.toUpperCase() || 'R'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-base font-bold text-on-surface">{viewingReviewer.fullname}</h3>
                <StatusBadge status={viewingReviewer.status} />
              </div>
              <p className="mt-1 font-mono text-xs text-muted">NPK: {viewingReviewer.employee_npk}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-surface-low px-2 py-0.5 text-xs font-medium text-on-surface dark:bg-[#242424]">
                  {viewingReviewer.position || 'Reviewer'}
                </span>
                <span className="rounded-md bg-surface-low px-2 py-0.5 text-xs font-medium text-muted dark:bg-[#242424] dark:text-[#b8b8b8]">
                  {viewingReviewer.department || 'Manajemen'}
                </span>
              </div>
            </div>
          </div>

          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="block text-muted">Alamat Email</span>
              <span className="mt-0.5 block break-words font-semibold text-on-surface">
                {viewingReviewer.email || '—'}
              </span>
            </div>
            <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="block text-muted">Nomor Telepon</span>
              <span className="mt-0.5 block font-semibold text-on-surface">{viewingReviewer.phone_number || '—'}</span>
            </div>
            <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="block text-muted">Tugas Review Aktif</span>
              <span className="mt-0.5 block text-sm font-bold text-primary">
                {Number(viewingReviewer.active_reviews || 0)} tugas
              </span>
            </div>
            <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="block text-muted">Total Materi Ditinjau</span>
              <span className="mt-0.5 block text-sm font-bold text-on-surface">
                {Number(viewingReviewer.total_reviews || 0)} materi
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-[#2e2e2e]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Pencil className="size-3.5" />}
              onClick={() => onEdit(viewingReviewer)}
            >
              Edit Akun
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Tutup
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

ReviewerDetailModal.propTypes = {
  viewingReviewer: PropTypes.shape({
    fullname: PropTypes.string,
    status: PropTypes.string,
    employee_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    position: PropTypes.string,
    department: PropTypes.string,
    email: PropTypes.string,
    phone_number: PropTypes.string,
    active_reviews: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    total_reviews: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  }),
  onClose: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
};
