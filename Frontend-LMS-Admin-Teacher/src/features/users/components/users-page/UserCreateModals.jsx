import { useState } from 'react';
import PropTypes from 'prop-types';
import { Download, GraduationCap, Presentation, ShieldCheck, Upload } from 'lucide-react';
import Button from '../../../../components/Button';
import Modal from '../../../../components/Modal';
import UserOrgContactFields from '../UserOrgContactFields';
import { FIELD_CLASS } from '../../../../constants/form-classes';
import { downloadUserImportTemplate, parseUserImportFile } from '../../utils/user-import-template';

const MODAL_FIELD_CLASS = `mt-1 ${FIELD_CLASS}`;
// Modals for creating standard users (Student/Teacher/Admin) and HRD/Management reviewers.
export function UserCreateModals({
  showCreateUserModal,
  setShowCreateUserModal,
  createUserRole,
  setCreateUserRole,
  createUserDept,
  setCreateUserDept,
  showCreateReviewerModal,
  setShowCreateReviewerModal,
  createReviewerDept,
  setCreateReviewerDept,
  departments,
  getPositionsForDepartment,
  plants,
  positions: positionOptions,
  busy,
  onCreateUser,
  onImportUsers,
  onCreateReviewer,
}) {
  const [importRows, setImportRows] = useState([]);
  const [importFileName, setImportFileName] = useState('');
  const [importError, setImportError] = useState('');

  async function loadImportFile(file) {
    setImportFileName(file?.name || '');
    setImportRows([]);
    setImportError('');
    if (!file) return;
    try {
      const parsed = await parseUserImportFile(file, {
        departments,
        positions: positionOptions,
        plants,
        allowedRoles: ['student', 'teacher', 'admin'],
      });
      setImportRows(parsed);
    } catch (error) {
      setImportError(error.message || 'File CSV tidak dapat dibaca.');
    }
  }
  return (
    <>
      <Modal
        isOpen={showCreateUserModal}
        onClose={() => !busy && setShowCreateUserModal(false)}
        title="Tambah Pengguna Baru"
        subtitle="Daftarkan akun pengguna baru untuk Student, Teacher, atau Admin."
        maxWidth="lg"
      >
        <section
          className="mb-4 rounded-xl border border-outline/60 bg-surface-low p-3.5 dark:border-[#3f3f3f] dark:bg-[#242424]/50"
          aria-label="Impor banyak pengguna"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-on-surface">Impor banyak pengguna</h3>
              <p className="mt-0.5 text-xs text-muted">Template Excel berisi dropdown dari data master saat ini.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={() =>
                  downloadUserImportTemplate({
                    departments: departments.map((item) => item.name),
                    positions: positionOptions.map((item) => item.name),
                    plants: plants.map((item) => item.name),
                  })
                }
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
              >
                <Download className="size-4" />
                Unduh template Excel
              </button>
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white transition hover:bg-primary/90">
                <Upload className="size-4" />
                Pilih file
                <input
                  type="file"
                  accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  className="sr-only"
                  onChange={(event) => loadImportFile(event.target.files?.[0])}
                />
              </label>
            </div>
          </div>
          {importFileName && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>
                {importFileName} · {importRows.length} baris
              </span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300">
                {importRows.filter((row) => !row.issue).length} valid
              </span>
              {importRows.some((row) => row.issue) && (
                <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10.5px] font-bold text-red-700 ring-1 ring-red-200 dark:bg-red-950/50 dark:text-red-300">
                  {importRows.filter((row) => row.issue).length} perlu diperbaiki
                </span>
              )}
            </div>
          )}
          {importError && (
            <p role="alert" className="mt-2 text-xs font-medium text-red-600">
              {importError}
            </p>
          )}
          {importRows.length > 0 && (
            <div className="mt-3 max-h-40 overflow-auto rounded-lg border border-outline">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-surface-low">
                  <tr>
                    <th className="p-2">Baris</th>
                    <th className="p-2">NPK</th>
                    <th className="p-2">Nama</th>
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {importRows.map((row) => (
                    <tr key={row.line} className="border-t border-outline/50">
                      <td className="p-2">{row.line}</td>
                      <td className="p-2">{row.npk}</td>
                      <td className="p-2">{row.fullname}</td>
                      <td className={`p-2 ${row.issue ? 'text-red-600' : 'text-emerald-600'}`}>
                        {row.issue || 'Siap diimpor'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {importRows.some((row) => !row.issue) && (
            <div className="mt-3 flex justify-end">
              <Button
                type="button"
                disabled={busy}
                loading={busy}
                onClick={() =>
                  onImportUsers(
                    importRows.filter((row) => !row.issue).map(({ line: _line, issue: _issue, ...values }) => values)
                  )
                }
              >
                <Upload className="mr-1.5 size-4" />
                Impor {importRows.filter((row) => !row.issue).length} Pengguna
              </Button>
            </div>
          )}
        </section>
        <form onSubmit={onCreateUser} data-persist-form="true" className="space-y-4">
          <div>
            <span className="mb-2 block text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
              Pilih Peran Pengguna <span className="text-red-600">*</span>
            </span>
            <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
              {[
                { id: 'student', label: 'Student', desc: 'Peserta Belajar', Icon: GraduationCap },
                { id: 'teacher', label: 'Teacher', desc: 'Instruktur / Guru', Icon: Presentation },
                { id: 'admin', label: 'Admin', desc: 'Pengelola Sistem', Icon: ShieldCheck },
              ].map((r) => {
                const active = createUserRole === r.id;
                const Icon = r.Icon;
                return (
                  <label
                    key={r.id}
                    className={`relative flex min-h-24 w-full cursor-pointer touch-manipulation flex-col items-center justify-center gap-1.5 rounded-xl border p-3 text-center transition ${
                      active
                        ? 'border-primary bg-primary/10 text-primary dark:border-red-500 dark:bg-red-950/40 dark:text-red-300'
                        : 'border-outline/50 bg-surface-lowest text-secondary hover:border-outline dark:border-[#2e2e2e] dark:bg-[#1a1a1a] dark:text-[#b8b8b8]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="create-user-role"
                      value={r.id}
                      checked={active}
                      onChange={() => setCreateUserRole(r.id)}
                      className="absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0"
                      aria-label={`${r.label} — ${r.desc}`}
                    />
                    <Icon className="pointer-events-none size-5" />
                    <span className="pointer-events-none text-xs font-bold">{r.label}</span>
                    <span className="pointer-events-none text-[10px] text-muted">{r.desc}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
                NPK <span className="text-red-600">*</span>
              </span>
              <input
                name="npk"
                required
                maxLength="50"
                placeholder={createUserRole === 'student' ? 'Contoh: 2024001' : 'Contoh: T-202401'}
                className={MODAL_FIELD_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
                Nama Lengkap <span className="text-red-600">*</span>
              </span>
              <input
                name="fullname"
                required
                maxLength="150"
                placeholder="Contoh: Dimas Pratama"
                className={MODAL_FIELD_CLASS}
              />
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
                Alamat Email <span className="text-red-600">*</span>
              </span>
              <input
                type="email"
                name="email"
                required
                maxLength="254"
                placeholder="user@denso.co.id"
                className={MODAL_FIELD_CLASS}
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
                className={MODAL_FIELD_CLASS}
              />
            </label>
          </div>

          <UserOrgContactFields
            departmentValue={createUserDept}
            onDepartmentChange={setCreateUserDept}
            departments={departments}
            positions={getPositionsForDepartment(createUserDept)}
            plants={plants}
            fieldClass={MODAL_FIELD_CLASS}
            sendEmailLabel="Kirim data akun & kredensial ke email pengguna"
          />

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-[#3f3f3f]/70">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setShowCreateUserModal(false)}>
              Batal
            </Button>
            <Button type="submit" loading={busy} disabled={busy}>
              Simpan Pengguna
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={showCreateReviewerModal}
        onClose={() => !busy && setShowCreateReviewerModal(false)}
        title="Tambah Reviewer Baru"
        subtitle="Daftarkan akun reviewer (HRD / Pimpinan perusahaan yang meninjau materi)."
        maxWidth="lg"
      >
        <form onSubmit={onCreateReviewer} data-persist-form="true" className="space-y-4">
          <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3.5 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-200">
            <strong>Kewenangan Reviewer:</strong> Akun ini akan memiliki wewenang khusus untuk meninjau, menyetujui,
            atau meminta revisi materi pembelajaran sebelum diterbitkan ke seluruh student.
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
                NPK Reviewer <span className="text-red-600">*</span>
              </span>
              <input
                name="npk"
                required
                maxLength="50"
                placeholder="Contoh: DLS-REV-01"
                className={MODAL_FIELD_CLASS}
              />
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
                className={MODAL_FIELD_CLASS}
              />
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
                Email Kerja (Perusahaan) <span className="text-red-600">*</span>
              </span>
              <input
                type="email"
                name="email"
                required
                maxLength="254"
                placeholder="reviewer@denso.co.id"
                className={MODAL_FIELD_CLASS}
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
                className={MODAL_FIELD_CLASS}
              />
            </label>
          </div>

          <UserOrgContactFields
            departmentValue={createReviewerDept}
            onDepartmentChange={setCreateReviewerDept}
            departments={departments}
            positions={getPositionsForDepartment(createReviewerDept)}
            plants={plants}
            fieldClass={MODAL_FIELD_CLASS}
            sendEmailLabel="Kirim data akun & kredensial ke email reviewer"
          />

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-[#3f3f3f]/70">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setShowCreateReviewerModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={busy} disabled={busy}>
              Simpan Akun Reviewer
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

UserCreateModals.propTypes = {
  showCreateUserModal: PropTypes.bool,
  setShowCreateUserModal: PropTypes.func.isRequired,
  createUserRole: PropTypes.string.isRequired,
  setCreateUserRole: PropTypes.func.isRequired,
  createUserDept: PropTypes.string,
  setCreateUserDept: PropTypes.func.isRequired,
  showCreateReviewerModal: PropTypes.bool,
  setShowCreateReviewerModal: PropTypes.func.isRequired,
  createReviewerDept: PropTypes.string,
  setCreateReviewerDept: PropTypes.func.isRequired,
  departments: PropTypes.array.isRequired,
  getPositionsForDepartment: PropTypes.func.isRequired,
  plants: PropTypes.array.isRequired,
  positions: PropTypes.array.isRequired,
  busy: PropTypes.bool,
  onCreateUser: PropTypes.func.isRequired,
  onImportUsers: PropTypes.func.isRequired,
  onCreateReviewer: PropTypes.func.isRequired,
};
