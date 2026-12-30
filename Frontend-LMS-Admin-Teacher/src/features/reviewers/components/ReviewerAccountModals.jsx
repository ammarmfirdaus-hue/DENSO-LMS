import PropTypes from 'prop-types';
import Button from '../../../components/Button';
import Modal from '../../../components/Modal';
import SearchableSelect from '../../../components/SearchableSelect';
import { DISABLED_FIELD_CLASS, FIELD_CLASS } from '../../../constants/form-classes';

// Modal for registering a new HRD/Management reviewer account.
export function CreateReviewerModal({ isOpen, busy, onClose, onSubmit }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !busy && onClose()}
      title="Tambah Reviewer Baru"
      subtitle="Daftarkan akun reviewer (HRD / Pimpinan perusahaan)."
      maxWidth="lg"
    >
      <form onSubmit={onSubmit} data-persist-form="true" className="space-y-4">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
              NPK <span className="text-red-600">*</span>
            </span>
            <input name="npk" required maxLength="50" placeholder="Contoh: DLS-REV-01" className={FIELD_CLASS} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
              Nama Lengkap <span className="text-red-600">*</span>
            </span>
            <input
              name="fullname"
              required
              maxLength="150"
              placeholder="Contoh: Budi Hartono, S.Psi"
              className={FIELD_CLASS}
            />
          </label>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
              Email Kerja <span className="text-red-600">*</span>
            </span>
            <input
              type="email"
              name="email"
              required
              maxLength="254"
              placeholder="reviewer@denso.co.id"
              className={FIELD_CLASS}
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
              Kata Sandi Awal <span className="text-red-600">*</span>
            </span>
            <input
              type="password"
              name="password"
              required
              minLength="12"
              maxLength="200"
              placeholder="Minimal 12 karakter"
              className={FIELD_CLASS}
            />
          </label>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Jabatan / Posisi</span>
            <input
              name="position"
              maxLength="100"
              placeholder="Contoh: HRD Manager / Section Head"
              className={FIELD_CLASS}
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Departemen / Divisi</span>
            <input
              name="department"
              maxLength="100"
              placeholder="Contoh: Human Resource & GA"
              className={FIELD_CLASS}
            />
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Nomor Telepon / WhatsApp</span>
          <input name="phoneNumber" maxLength="30" placeholder="Contoh: 081234567890" className={FIELD_CLASS} />
        </label>

        <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-[#3f3f3f]/70">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" loading={busy} disabled={busy}>
            Simpan Akun Reviewer
          </Button>
        </div>
      </form>
    </Modal>
  );
}

CreateReviewerModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  busy: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};

// Modal for editing an existing reviewer's profile, status, optional task reassignment, and password.
export function EditReviewerModal({ editTarget, editStatus, setEditStatus, reviewers, busy, onClose, onSubmit }) {
  return (
    <Modal
      isOpen={Boolean(editTarget)}
      onClose={() => !busy && onClose()}
      title="Edit Akun Reviewer"
      subtitle={editTarget ? `Perbarui data profil HRD / status reviewer (${editTarget.employee_npk}).` : ''}
      maxWidth="lg"
    >
      {editTarget && (
        <form key={editTarget.employee_npk} onSubmit={onSubmit} data-no-persist="true" className="space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">NPK (Tetap)</span>
              <input disabled value={editTarget.employee_npk} className={DISABLED_FIELD_CLASS} />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
                Nama Lengkap <span className="text-red-600">*</span>
              </span>
              <input
                name="fullname"
                required
                defaultValue={editTarget.fullname}
                maxLength="150"
                className={FIELD_CLASS}
              />
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
                Email Kerja <span className="text-red-600">*</span>
              </span>
              <input
                type="email"
                name="email"
                required
                defaultValue={editTarget.email}
                maxLength="254"
                className={FIELD_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Status Akun</span>
              <select
                name="status"
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="active">Aktif (Dapat Ditugaskan)</option>
                <option value="inactive">Non-aktif</option>
              </select>
            </label>
          </div>

          {editStatus === 'inactive' && Number(editTarget.active_reviews) > 0 && (
            <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-800 dark:bg-amber-950/35">
              <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                Perhatian: Reviewer ini memiliki {editTarget.active_reviews} tugas review aktif. Pilih reviewer
                pengganti untuk mentransfer seluruh tugas aktif sebelum dinonaktifkan:{' '}
                <span className="text-red-600">*</span>
              </p>
              <SearchableSelect
                name="targetReviewerNpk"
                title="Pilih Reviewer Pengganti"
                required
                className={FIELD_CLASS}
                placeholder="Cari reviewer pengganti yang aktif..."
                options={reviewers
                  .filter((r) => r.status === 'active' && r.employee_npk !== editTarget.employee_npk)
                  .map((r) => ({
                    value: r.employee_npk,
                    label: `${r.fullname} (${r.employee_npk}) — ${r.active_reviews || 0} tugas aktif`,
                  }))}
              />
            </div>
          )}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Jabatan / Posisi</span>
              <input
                name="position"
                defaultValue={editTarget.position || ''}
                maxLength="100"
                placeholder="Contoh: HRD Manager"
                className={FIELD_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Departemen / Divisi</span>
              <input
                name="department"
                defaultValue={editTarget.department || ''}
                maxLength="100"
                placeholder="Contoh: HRD"
                className={FIELD_CLASS}
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Nomor Telepon / WhatsApp</span>
            <input
              name="phoneNumber"
              defaultValue={editTarget.phone_number || ''}
              maxLength="30"
              placeholder="Contoh: 081234567890"
              className={FIELD_CLASS}
            />
          </label>

          <div className="rounded-xl border border-outline/60 bg-surface-low/60 p-3.5 dark:border-[#3f3f3f]/70 dark:bg-[#242424]/40">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
                Ganti Kata Sandi (Opsional)
              </span>
              <input
                type="password"
                name="password"
                minLength="12"
                maxLength="200"
                placeholder="Kosongkan jika tidak ingin mengubah kata sandi"
                className={FIELD_CLASS}
              />
            </label>
            <p className="mt-1.5 text-[11px] text-muted">Minimal 12 karakter jika ingin mengganti kata sandi.</p>
          </div>

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-[#3f3f3f]/70">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" loading={busy} disabled={busy}>
              Perbarui Akun
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

EditReviewerModal.propTypes = {
  editTarget: PropTypes.shape({
    employee_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    fullname: PropTypes.string,
    email: PropTypes.string,
    active_reviews: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    position: PropTypes.string,
    department: PropTypes.string,
    phone_number: PropTypes.string,
  }),
  editStatus: PropTypes.string.isRequired,
  setEditStatus: PropTypes.func.isRequired,
  reviewers: PropTypes.array.isRequired,
  busy: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};

// Modal for queueing a fresh credential email with a new password.
export function EmailReviewerModal({ emailTarget, busy, onClose, onSubmit }) {
  return (
    <Modal
      isOpen={Boolean(emailTarget)}
      onClose={() => !busy && onClose()}
      title="Kirim Data Akun Reviewer"
      subtitle={emailTarget ? `${emailTarget.fullname} · NPK: ${emailTarget.employee_npk}` : ''}
      maxWidth="md"
    >
      {emailTarget && (
        <form key={emailTarget.employee_npk} onSubmit={onSubmit} className="space-y-4">
          <p className="rounded-xl border border-outline/60 bg-surface-low/70 p-4 text-sm leading-6 text-secondary dark:border-[#3f3f3f] dark:bg-[#242424]/50 dark:text-[#b8b8b8]">
            Email dikirim ke <strong className="text-on-surface">{emailTarget.email}</strong> beserta NPK dan kata sandi
            yang dapat langsung digunakan. Kata sandi lama tersimpan sebagai hash, jadi kata sandi baru di bawah ini
            akan menggantikannya.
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
              className={FIELD_CLASS}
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

EmailReviewerModal.propTypes = {
  emailTarget: PropTypes.shape({
    fullname: PropTypes.string,
    employee_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    email: PropTypes.string,
  }),
  busy: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};
