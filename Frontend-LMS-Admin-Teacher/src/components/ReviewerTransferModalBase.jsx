import { ArrowRightLeft } from 'lucide-react';
import Button from './Button';
import Modal from './Modal';
import SearchableSelect from './SearchableSelect';
import { FIELD_CLASS } from '../utils/form-classes';

// Shared modal for reassigning active review tasks before deactivation, deletion, or manual transfer.
export default function ReviewerTransferModalBase({
  transferTarget,
  reviewers,
  busy,
  onClose,
  onSubmit,
  hintText = 'Seluruh tugas review akan dialihkan kepada reviewer pengganti yang dipilih di bawah ini.',
  selectClassName = FIELD_CLASS
}) {
  return (
    <Modal
      isOpen={Boolean(transferTarget)}
      onClose={() => !busy && onClose()}
      title={
        transferTarget?.pendingAction === 'deactivate'
          ? 'Alihkan Tugas & Nonaktifkan Reviewer'
          : transferTarget?.pendingAction === 'delete'
            ? 'Alihkan Tugas & Hapus Reviewer'
            : 'Alihkan Tugas Review'
      }
      subtitle={transferTarget ? `${transferTarget.fullname} memiliki ${transferTarget.active_reviews || 0} tugas review aktif.` : ''}
      maxWidth="md"
    >
      {transferTarget && (
        <form key={transferTarget.employee_npk} onSubmit={onSubmit} className="space-y-4">
          <p className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm leading-6 text-amber-900 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-200">
            {transferTarget.pendingAction
              ? `Reviewer ini memiliki ${transferTarget.active_reviews || 0} tugas review aktif. Seluruh tugas review aktif akan dialihkan ke reviewer pengganti sebelum akun ${transferTarget.pendingAction === 'delete' ? 'dihapus / dinonaktifkan' : 'dinonaktifkan'}.`
              : hintText}
          </p>
          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Reviewer Tujuan / Pengganti <span className="text-red-600">*</span></span>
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
                  label: `${r.fullname} (${r.employee_npk}) — ${r.active_reviews || 0} tugas aktif`
                }))}
            />
          </label>
          <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-[#3f3f3f]/70">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" loading={busy} disabled={busy} icon={<ArrowRightLeft className="size-4" />}>
              {busy
                ? 'Memproses...'
                : transferTarget.pendingAction === 'deactivate'
                  ? 'Alihkan & Nonaktifkan'
                  : transferTarget.pendingAction === 'delete'
                    ? 'Alihkan & Hapus'
                    : 'Alihkan Tugas'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

