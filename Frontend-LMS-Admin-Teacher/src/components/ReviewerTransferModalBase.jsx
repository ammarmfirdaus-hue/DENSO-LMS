import PropTypes from 'prop-types';
import { ArrowRightLeft } from 'lucide-react';
import Button from './Button';
import Modal from './Modal';
import SearchableSelect from './SearchableSelect';
import { FIELD_CLASS } from '../constants/form-classes';

function getTransferModalTitle(pendingAction) {
  if (pendingAction === 'deactivate') return 'Alihkan Tugas & Nonaktifkan Reviewer';
  if (pendingAction === 'delete') return 'Alihkan Tugas & Hapus Reviewer';
  return 'Alihkan Tugas Review';
}

function getTransferSubmitLabel(pendingAction) {
  if (pendingAction === 'deactivate') return 'Alihkan & Nonaktifkan';
  if (pendingAction === 'delete') return 'Alihkan & Hapus';
  return 'Alihkan Tugas';
}

// Shared modal for reassigning active review tasks before deactivation, deletion, or manual transfer.
export default function ReviewerTransferModalBase({
  transferTarget,
  reviewers,
  busy,
  onClose,
  onSubmit,
  hintText = 'Seluruh tugas review akan dialihkan kepada reviewer pengganti yang dipilih di bawah ini.',
  selectClassName = FIELD_CLASS,
}) {
  const modalTitle = getTransferModalTitle(transferTarget?.pendingAction);
  const actionOutcomeLabel = transferTarget?.pendingAction === 'delete' ? 'dihapus / dinonaktifkan' : 'dinonaktifkan';
  const infoText = transferTarget?.pendingAction
    ? `Reviewer ini memiliki ${transferTarget.active_reviews || 0} tugas review aktif. Seluruh tugas review aktif akan dialihkan ke reviewer pengganti sebelum akun ${actionOutcomeLabel}.`
    : hintText;

  return (
    <Modal
      isOpen={Boolean(transferTarget)}
      onClose={() => !busy && onClose()}
      title={modalTitle}
      subtitle={
        transferTarget
          ? `${transferTarget.fullname} memiliki ${transferTarget.active_reviews || 0} tugas review aktif.`
          : ''
      }
      maxWidth="md"
    >
      {transferTarget && (
        <form key={transferTarget.employee_npk} onSubmit={onSubmit} className="space-y-4">
          <p className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm leading-6 text-amber-900 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-200">
            {infoText}
          </p>
          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
              Reviewer Tujuan / Pengganti <span className="text-red-600">*</span>
            </span>
            <SearchableSelect
              name="targetReviewerNpk"
              title="Pilih Reviewer Tujuan"
              required
              className={selectClassName}
              placeholder="Cari nama atau NPK reviewer..."
              options={reviewers
                .filter((r) => r.employee_npk !== transferTarget.employee_npk)
                .map((r) => ({
                  value: r.employee_npk,
                  label: `${r.fullname} (${r.employee_npk}) — ${r.active_reviews || 0} tugas aktif`,
                }))}
            />
          </label>
          <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-[#3f3f3f]/70">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" loading={busy} disabled={busy} icon={<ArrowRightLeft className="size-4" />}>
              {getTransferSubmitLabel(transferTarget.pendingAction)}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

ReviewerTransferModalBase.propTypes = {
  transferTarget: PropTypes.object,
  reviewers: PropTypes.array,
  busy: PropTypes.bool,
  onClose: PropTypes.func,
  onSubmit: PropTypes.func,
  hintText: PropTypes.string,
  selectClassName: PropTypes.string,
};
