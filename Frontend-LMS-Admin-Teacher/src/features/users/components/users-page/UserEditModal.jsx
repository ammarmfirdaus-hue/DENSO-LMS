import PropTypes from 'prop-types';
import { Camera, Trash2 } from 'lucide-react';
import Button from '../../../../components/Button';
import Modal from '../../../../components/Modal';
import SearchableSelect from '../../../../components/SearchableSelect';
import UserAvatar from '../../../../components/UserAvatar';
import { DISABLED_FIELD_CLASS, FIELD_CLASS } from '../../../../constants/form-classes';
import { ROLE_COLOR_STYLES } from '../../utils/usersUtils';

const MODAL_FIELD_CLASS = `mt-1 ${FIELD_CLASS}`;
const MODAL_DISABLED_CLASS = `mt-1 ${DISABLED_FIELD_CLASS}`;

// Edit account modal covering profile avatar upload, admin NPK rename, role switch, org info, and credentials.
export default function UserEditModal({
  editTarget,
  setEditTarget,
  editRole,
  setEditRole,
  editStatus,
  setEditStatus,
  editDept,
  setEditDept,
  currentUser,
  isAdmin,
  activeReviewers,
  departments,
  getPositionsForDepartment,
  plants,
  busy,
  uploadingTargetAvatar,
  onUploadAvatar,
  onRemoveAvatar,
  onSubmit,
}) {
  let avatarBtnLabel = 'Unggah Foto';
  if (uploadingTargetAvatar) avatarBtnLabel = 'Mengunggah…';
  else if (editTarget?.avatar_path) avatarBtnLabel = 'Ganti Foto';

  return (
    <Modal
      isOpen={Boolean(editTarget)}
      onClose={() => !busy && !uploadingTargetAvatar && setEditTarget(null)}
      title={editTarget?.role === 'reviewer' ? 'Edit Akun Reviewer' : 'Edit Akun Pengguna'}
      subtitle={
        editTarget
          ? `Perbarui foto profil, identitas, peran, organisasi, dan kredensial ${editTarget.fullname} (${editTarget.employee_npk}).`
          : ''
      }
      maxWidth="2xl"
      footer={
        editTarget ? (
          <div className="flex w-full items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={busy || uploadingTargetAvatar}
              onClick={() => setEditTarget(null)}
            >
              Batal
            </Button>
            <Button type="submit" form="edit-user-account-form" loading={busy} disabled={busy || uploadingTargetAvatar}>
              Perbarui Akun
            </Button>
          </div>
        ) : null
      }
    >
      {editTarget && (
        <form
          id="edit-user-account-form"
          key={editTarget.employee_npk}
          onSubmit={onSubmit}
          data-no-persist="true"
          className="space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline/70 bg-surface-low/60 p-4 dark:border-[#3f3f3f]/80 dark:bg-[#242424]/40">
            <div className="flex items-center gap-3.5">
              <UserAvatar
                name={editTarget.fullname}
                avatarPath={editTarget.avatar_path}
                sizeClass="size-14"
                roundedClass="rounded-xl"
                textClass="text-lg font-bold"
                fallbackClass={ROLE_COLOR_STYLES[editTarget.role]?.avatarBg || 'bg-primary/10 text-primary'}
              />
              <div>
                <p className="text-sm font-semibold text-on-surface">Foto Profil Pengguna</p>
                <p className="text-[11px] text-muted">
                  Rasio 1:1 (maks. 1024 px) · JPG, PNG, GIF, atau WebP · Maks. 5 MB
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-white px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
                <Camera className="size-3.5 text-primary dark:text-red-400" />
                <span>{avatarBtnLabel}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  disabled={uploadingTargetAvatar || busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void onUploadAvatar(file);
                  }}
                  className="sr-only"
                />
              </label>
              {editTarget.avatar_path && (
                <button
                  type="button"
                  disabled={uploadingTargetAvatar || busy}
                  onClick={onRemoveAvatar}
                  title="Hapus foto profil"
                  className="grid size-9 cursor-pointer place-items-center rounded-lg border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3.5 rounded-xl border border-outline/60 bg-white p-4 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
            <h4 className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">Identitas &amp; Hak Akses</h4>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
                  {isAdmin ? (
                    <>
                      NPK <span className="text-red-600">*</span>
                    </>
                  ) : (
                    'NPK (Tetap)'
                  )}
                </span>
                {isAdmin ? (
                  <>
                    <input
                      name="newNpk"
                      required
                      defaultValue={editTarget.employee_npk}
                      maxLength="50"
                      pattern={String.raw`[A-Za-z0-9._\-]+`}
                      title="Hanya huruf, angka, titik, garis bawah, atau tanda hubung."
                      className={MODAL_FIELD_CLASS}
                    />
                    <span className="mt-1 block text-[11px] text-muted">
                      Admin dapat mengubah NPK; riwayat &amp; data terkait otomatis tersinkron.
                    </span>
                  </>
                ) : (
                  <input disabled value={editTarget.employee_npk} className={MODAL_DISABLED_CLASS} />
                )}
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
                  className={MODAL_FIELD_CLASS}
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
                  Alamat Email <span className="text-red-600">*</span>
                </span>
                <input
                  type="email"
                  name="email"
                  required
                  defaultValue={editTarget.email}
                  maxLength="254"
                  className={MODAL_FIELD_CLASS}
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Status Akun</span>
                <select
                  name="status"
                  value={editStatus}
                  disabled={editTarget.employee_npk === currentUser?.npk}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className={editTarget.employee_npk === currentUser?.npk ? MODAL_DISABLED_CLASS : MODAL_FIELD_CLASS}
                >
                  <option value="active">Aktif</option>
                  <option value="inactive">Non-aktif</option>
                </select>
              </label>
            </div>

            {isAdmin && (
              <label className="block">
                <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Peran Akun</span>
                <select
                  name="role"
                  value={editRole}
                  disabled={editTarget.employee_npk === currentUser?.npk}
                  onChange={(e) => setEditRole(e.target.value)}
                  className={editTarget.employee_npk === currentUser?.npk ? MODAL_DISABLED_CLASS : MODAL_FIELD_CLASS}
                >
                  <option value="student">Student</option>
                  <option value="teacher" disabled={currentUser?.role === 'teacher'}>
                    Teacher
                  </option>
                  <option value="reviewer">Reviewer (HRD)</option>
                  <option value="admin" disabled={currentUser?.role === 'teacher'}>
                    Admin
                  </option>
                </select>
                {editTarget.employee_npk === currentUser?.npk && (
                  <span className="mt-1 block text-[11px] text-muted">
                    Peran dan status akun yang sedang digunakan tidak dapat diubah sendiri.
                  </span>
                )}
              </label>
            )}
          </div>

          {editTarget.role === 'reviewer' && editStatus === 'inactive' && Number(editTarget.active_reviews) > 0 && (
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
                className={MODAL_FIELD_CLASS}
                placeholder="Cari reviewer pengganti yang aktif..."
                options={activeReviewers
                  .filter((r) => r.employee_npk !== editTarget.employee_npk)
                  .map((r) => ({
                    value: r.employee_npk,
                    label: `${r.fullname} (${r.employee_npk}) — ${r.active_reviews || 0} tugas aktif`,
                  }))}
              />
            </div>
          )}

          <div className="space-y-3.5 rounded-xl border border-outline/60 bg-white p-4 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
            <h4 className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">
              Informasi Organisasi &amp; Kontak
            </h4>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Departemen / Divisi</span>
                <select
                  name="department"
                  defaultValue={editTarget.department || ''}
                  onChange={(e) => setEditDept(e.target.value)}
                  className={MODAL_FIELD_CLASS}
                >
                  <option value="">— Pilih Departemen —</option>
                  {editTarget.department && !departments.some((d) => d.name === editTarget.department) && (
                    <option value={editTarget.department}>{editTarget.department}</option>
                  )}
                  {departments.map((d) => (
                    <option key={d.department_id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Jabatan / Posisi</span>
                <select name="position" defaultValue={editTarget.position || ''} className={MODAL_FIELD_CLASS}>
                  <option value="">— Pilih Jabatan / Posisi —</option>
                  {editTarget.position &&
                    !getPositionsForDepartment(editDept || editTarget.department || '').some(
                      (p) => p.name === editTarget.position
                    ) && <option value={editTarget.position}>{editTarget.position}</option>}
                  {getPositionsForDepartment(editDept || editTarget.department || '').map((p) => (
                    <option key={p.position_id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Nomor Telepon / WhatsApp</span>
              <input
                name="phoneNumber"
                defaultValue={editTarget.phone_number || ''}
                maxLength="30"
                placeholder="Contoh: 0812-8400-0001"
                className={MODAL_FIELD_CLASS}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Tempat Lahir</span>
                <input
                  name="birthPlace"
                  defaultValue={editTarget.birth_place || ''}
                  maxLength="120"
                  placeholder="Contoh: Bekasi"
                  className={MODAL_FIELD_CLASS}
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Tanggal Lahir</span>
                <input
                  type="date"
                  name="birthDate"
                  defaultValue={editTarget.birth_date ? String(editTarget.birth_date).slice(0, 10) : ''}
                  className={MODAL_FIELD_CLASS}
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Penempatan Plant</span>
                <select name="plant" defaultValue={editTarget.plant || ''} className={MODAL_FIELD_CLASS}>
                  <option value="">— Pilih Plant —</option>
                  {editTarget.plant && !plants.some((pl) => pl.name === editTarget.plant) && (
                    <option value={editTarget.plant}>{editTarget.plant}</option>
                  )}
                  {plants.map((pl) => (
                    <option key={pl.plant_id} value={pl.name}>
                      {pl.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-outline/60 bg-surface-low/60 p-4 dark:border-[#3f3f3f]/70 dark:bg-[#242424]/40">
            <h4 className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">Keamanan &amp; Kredensial</h4>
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
                className={MODAL_FIELD_CLASS}
              />
            </label>
            <p className="text-[11px] text-muted">Minimal 12 karakter jika ingin mengganti kata sandi.</p>
            {isAdmin && (
              <label className="flex items-center gap-2 pt-1 text-xs font-medium text-on-surface">
                <input
                  type="checkbox"
                  name="sendEmail"
                  disabled={editStatus !== 'active'}
                  className="size-4 rounded border-outline text-primary focus:ring-primary"
                />
                <span>Kirim email pemberitahuan kredensial akun setelah disimpan</span>
              </label>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}

UserEditModal.propTypes = {
  editTarget: PropTypes.object,
  setEditTarget: PropTypes.func.isRequired,
  editRole: PropTypes.string.isRequired,
  setEditRole: PropTypes.func.isRequired,
  editStatus: PropTypes.string.isRequired,
  setEditStatus: PropTypes.func.isRequired,
  editDept: PropTypes.string,
  setEditDept: PropTypes.func.isRequired,
  currentUser: PropTypes.object,
  isAdmin: PropTypes.bool,
  activeReviewers: PropTypes.array.isRequired,
  departments: PropTypes.array.isRequired,
  getPositionsForDepartment: PropTypes.func.isRequired,
  plants: PropTypes.array.isRequired,
  busy: PropTypes.bool,
  uploadingTargetAvatar: PropTypes.bool,
  onUploadAvatar: PropTypes.func.isRequired,
  onRemoveAvatar: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};
