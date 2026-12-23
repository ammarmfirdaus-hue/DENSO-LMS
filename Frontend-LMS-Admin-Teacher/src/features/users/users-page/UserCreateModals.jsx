import { GraduationCap, Presentation, ShieldCheck } from 'lucide-react';
import Button from '../../../components/Button';
import Modal from '../../../components/Modal';
import UserOrgContactFields from '../UserOrgContactFields';
import { FIELD_CLASS } from '../../../utils/form-classes';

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
  busy,
  onCreateUser,
  onCreateReviewer
}) {
  return (
    <>
      <Modal
        isOpen={showCreateUserModal}
        onClose={() => !busy && setShowCreateUserModal(false)}
        title="Tambah Pengguna Baru"
        subtitle="Daftarkan akun pengguna baru untuk Student, Teacher, atau Admin."
        maxWidth="lg"
      >
        <form onSubmit={onCreateUser} data-persist-form="true" className="space-y-4">
          <div>
            <span className="mb-2 block text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Pilih Peran Pengguna *</span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'student', label: 'Student', desc: 'Peserta Belajar', Icon: GraduationCap },
                { id: 'teacher', label: 'Teacher', desc: 'Instruktur / Guru', Icon: Presentation },
                { id: 'admin', label: 'Admin', desc: 'Pengelola Sistem', Icon: ShieldCheck }
              ].map((r) => {
                const active = createUserRole === r.id;
                const Icon = r.Icon;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setCreateUserRole(r.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition ${
                      active
                        ? 'border-primary bg-primary/10 text-primary dark:border-red-500 dark:bg-red-950/40 dark:text-red-300'
                        : 'border-outline/50 bg-surface-lowest text-secondary hover:border-outline dark:border-[#2e2e2e] dark:bg-[#1a1a1a] dark:text-[#b8b8b8]'
                    }`}
                  >
                    <Icon className="size-5" />
                    <span className="text-xs font-bold">{r.label}</span>
                    <span className="text-[10px] text-muted">{r.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">NPK *</span>
              <input name="npk" required maxLength="50" placeholder={createUserRole === 'student' ? 'Contoh: 2024001' : 'Contoh: T-202401'} className={MODAL_FIELD_CLASS} />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Nama Lengkap *</span>
              <input name="fullname" required maxLength="150" placeholder="Contoh: Dimas Pratama" className={MODAL_FIELD_CLASS} />
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Alamat Email *</span>
              <input type="email" name="email" required maxLength="254" placeholder="user@denso.co.id" className={MODAL_FIELD_CLASS} />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Kata Sandi Awal *</span>
              <input type="password" name="password" required minLength="12" maxLength="200" placeholder="Minimal 12 karakter" className={MODAL_FIELD_CLASS} />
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
              {busy ? 'Menyimpan...' : 'Simpan Pengguna'}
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
            <strong>Kewenangan Reviewer:</strong> Akun ini akan memiliki wewenang khusus untuk meninjau, menyetujui, atau meminta revisi materi pembelajaran sebelum diterbitkan ke seluruh student.
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">NPK Reviewer *</span>
              <input name="npk" required maxLength="50" placeholder="Contoh: DLS-REV-01" className={MODAL_FIELD_CLASS} />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Nama Lengkap *</span>
              <input name="fullname" required maxLength="150" placeholder="Contoh: Budi Hartono, S.Psi" className={MODAL_FIELD_CLASS} />
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Email Kerja (Perusahaan) *</span>
              <input type="email" name="email" required maxLength="254" placeholder="reviewer@denso.co.id" className={MODAL_FIELD_CLASS} />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">Kata Sandi Awal *</span>
              <input type="password" name="password" required minLength="12" maxLength="200" placeholder="Minimal 12 karakter" className={MODAL_FIELD_CLASS} />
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
              {busy ? 'Menyimpan...' : 'Simpan Akun Reviewer'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

