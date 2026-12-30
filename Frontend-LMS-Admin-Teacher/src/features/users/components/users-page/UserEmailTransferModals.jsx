import PropTypes from 'prop-types';
import Button from '../../../../components/Button';
import Modal from '../../../../components/Modal';
import ReviewerTransferModalBase from '../../../../components/ReviewerTransferModalBase';
import { FIELD_CLASS } from '../../../../constants/form-classes';

const MODAL_FIELD_CLASS = `mt-1 ${FIELD_CLASS}`;

// Credential email dispatch modal for UsersPage.
export function SendUserEmailModal({ emailTarget, busy, onClose, onSubmit }) {
  return (
    <Modal
      isOpen={Boolean(emailTarget)}
      onClose={() => !busy && onClose()}
      title="Kirim Data Akun & Kredensial"
      subtitle={emailTarget ? `${emailTarget.fullname} · NPK: ${emailTarget.employee_npk}` : ''}
      maxWidth="md"
    >
      {emailTarget && (
        <form key={emailTarget.employee_npk} onSubmit={onSubmit} className="space-y-4">
          <p className="rounded-xl border border-outline/60 bg-surface-low/70 p-4 text-sm leading-6 text-secondary dark:border-[#3f3f3f] dark:bg-[#242424]/50 dark:text-[#b8b8b8]">
            Email dikirim ke <strong className="text-on-surface">{emailTarget.email}</strong> beserta NPK dan kata sandi
            baru yang dapat langsung digunakan untuk login.
          </p>
          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
              Kata sandi baru <span className="text-red-600">*</span>
            </span>
            <input
              required
              type="password"
              name="password"
              minLength="12"
              maxLength="200"
              autoComplete="new-password"
              placeholder="Minimal 12 karakter"
              className={MODAL_FIELD_CLASS}
            />
          </label>
          <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-[#3f3f3f]/70">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" loading={busy} disabled={busy}>
              Ganti &amp; Kirim Email
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// Reassigns active reviewer tasks before deactivating or deleting a reviewer account.
export function TransferUserTasksModal({ transferTarget, activeReviewers, busy, onClose, onSubmit }) {
  return (
    <ReviewerTransferModalBase
      transferTarget={transferTarget}
      reviewers={activeReviewers}
      busy={busy}
      onClose={onClose}
      onSubmit={onSubmit}
      selectClassName={MODAL_FIELD_CLASS}
      hintText="Seluruh materi yang masih menunggu peninjauan akan dipindahkan ke reviewer tujuan yang dipilih di bawah ini."
    />
  );
}

SendUserEmailModal.propTypes = {
  emailTarget: PropTypes.object,
  busy: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};

TransferUserTasksModal.propTypes = {
  transferTarget: PropTypes.object,
  activeReviewers: PropTypes.array.isRequired,
  busy: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};
