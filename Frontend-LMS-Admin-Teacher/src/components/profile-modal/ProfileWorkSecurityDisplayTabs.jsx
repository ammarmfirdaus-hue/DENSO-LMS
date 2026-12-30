// Work info, security controls, and display theme tabs inside the profile modal.
import PropTypes from 'prop-types';
import { ChevronDown, Eye, EyeOff, Moon, Sun } from 'lucide-react';
import ToggleSwitch from '../ToggleSwitch';
import SecurityControlsCard from './SecurityControlsCard';
import { INPUT_CLASS, LABEL_CLASS, READONLY_CLASS, formatRoleLabel } from './utils/profileModalUtils';

export function ProfileWorkTab({
  user,
  department,
  setDepartment,
  position,
  setPosition,
  departments,
  availablePositions,
}) {
  return (
    <div className="flex-1">
      <h2 className="mb-5 text-[21px] font-semibold tracking-[-0.015em] text-[#22262A] dark:text-white">Pekerjaan</h2>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profilemodal-f482" className={LABEL_CLASS}>
              NPK Karyawan
            </label>
            <input
              id="profilemodal-f482"
              type="text"
              value={user?.npk || ''}
              disabled
              className={`${READONLY_CLASS} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="profilemodal-f486" className={LABEL_CLASS}>
              Peran Akun
            </label>
            <input
              id="profilemodal-f486"
              type="text"
              value={formatRoleLabel(user?.role)}
              disabled
              className={READONLY_CLASS}
            />
          </div>
        </div>

        <div>
          <label htmlFor="profile-department" className={LABEL_CLASS}>
            Departemen
          </label>
          <div className="relative">
            <select
              id="profile-department"
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className={`${INPUT_CLASS} cursor-pointer appearance-none pr-9`}
            >
              <option value="">— Pilih Departemen —</option>
              {department && !departments.some((d) => d.name === department) && (
                <option value={department}>{department}</option>
              )}
              {departments.map((d) => (
                <option key={d.department_id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#8C939F]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
        </div>

        <div>
          <label htmlFor="profile-position" className={LABEL_CLASS}>
            Jabatan / Posisi
          </label>
          <div className="relative">
            <select
              id="profile-position"
              required
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className={`${INPUT_CLASS} cursor-pointer appearance-none pr-9`}
            >
              <option value="">— Pilih Jabatan / Posisi —</option>
              {position && !availablePositions.some((p) => p.name === position) && (
                <option value={position}>{position}</option>
              )}
              {availablePositions.map((p) => (
                <option key={p.position_id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#8C939F]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProfileSecurityTab({
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  confirmPassword,
  setConfirmPassword,
  showCurrentPw,
  setShowCurrentPw,
  showNewPw,
  setShowNewPw,
  showConfirmPw,
  setShowConfirmPw,
}) {
  const fields = [
    {
      id: 'profile-current-pw',
      label: 'Kata Sandi Saat Ini',
      value: currentPassword,
      setter: setCurrentPassword,
      show: showCurrentPw,
      toggle: () => setShowCurrentPw((v) => !v),
      placeholder: 'Masukkan kata sandi lama',
      autoComplete: 'current-password',
      ariaShow: 'Tampilkan kata sandi',
      ariaHide: 'Sembunyikan kata sandi',
    },
    {
      id: 'profile-new-pw',
      label: 'Kata Sandi Baru',
      value: newPassword,
      setter: setNewPassword,
      show: showNewPw,
      toggle: () => setShowNewPw((v) => !v),
      placeholder: 'Minimal 8 karakter',
      autoComplete: 'new-password',
      ariaShow: 'Tampilkan kata sandi baru',
      ariaHide: 'Sembunyikan kata sandi baru',
    },
    {
      id: 'profile-confirm-pw',
      label: 'Konfirmasi Kata Sandi Baru',
      value: confirmPassword,
      setter: setConfirmPassword,
      show: showConfirmPw,
      toggle: () => setShowConfirmPw((v) => !v),
      placeholder: 'Ulangi kata sandi baru',
      autoComplete: 'new-password',
      ariaShow: 'Tampilkan konfirmasi kata sandi',
      ariaHide: 'Sembunyikan konfirmasi kata sandi',
    },
  ];

  return (
    <div className="flex-1">
      <h2 className="text-[21px] font-semibold tracking-[-0.015em] text-[#22262A] dark:text-white">Keamanan</h2>
      <p className="mb-5 mt-1 text-[12.5px] text-[#8C939F] dark:text-[#8f8f8f]">
        Opsional — kosongkan seluruh kolom jika tidak ingin mengganti kata sandi.
      </p>
      <div className="space-y-4">
        {fields.map((f) => (
          <div key={f.id}>
            <label htmlFor={f.id} className={LABEL_CLASS}>
              {f.label}
            </label>
            <div className="relative">
              <input
                id={f.id}
                type={f.show ? 'text' : 'password'}
                value={f.value}
                onChange={(e) => f.setter(e.target.value)}
                placeholder={f.placeholder}
                autoComplete={f.autoComplete}
                className={`${INPUT_CLASS} pr-10`}
              />
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={f.toggle}
                aria-label={f.show ? f.ariaHide : f.ariaShow}
                className="absolute right-2.5 top-1/2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[#8C939F] transition hover:text-[#2B2F36] dark:hover:text-slate-200"
              >
                {f.show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>
        ))}
      </div>
      <SecurityControlsCard currentPassword={currentPassword} />
    </div>
  );
}

export function ProfileDisplayTab({ isDark, onToggleTheme, fullname, email, department, position }) {
  return (
    <div className="flex-1">
      <h2 className="mb-5 text-[21px] font-semibold tracking-[-0.015em] text-[#22262A] dark:text-white">Tampilan</h2>
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-[8px] border border-[#E6E8EC] bg-white px-4 py-3.5 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#F5F6F8] text-[#33373D] dark:bg-[#242424] dark:text-amber-300">
              {isDark ? <Moon className="size-4" /> : <Sun className="size-4 text-primary" />}
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-[#22262A] dark:text-white">Mode Gelap</p>
              <p className="text-[12px] text-[#8C939F] dark:text-[#8f8f8f]">
                {isDark ? 'Tampilan gelap aktif untuk kenyamanan malam' : 'Mode terang aktif (Default)'}
              </p>
            </div>
          </div>
          <ToggleSwitch
            data-dls-action-ignore="true"
            compact
            checked={isDark}
            onChange={onToggleTheme}
            ariaLabel="Ganti tema tampilan"
            title={isDark ? 'Gunakan mode terang' : 'Gunakan mode gelap'}
          />
        </div>

        <div className="rounded-[8px] border border-[#E6E8EC] bg-[#FAFBFD] px-4 py-3.5 dark:border-[#2e2e2e] dark:bg-[#242424]/50">
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8C939F] dark:text-[#8f8f8f]">
            Ringkasan Akun
          </p>
          <dl className="space-y-2 text-[12.5px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[#8C939F] dark:text-[#8f8f8f]">Nama</dt>
              <dd className="truncate font-medium text-[#2B2F36] dark:text-[#ededed]">{fullname || '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[#8C939F] dark:text-[#8f8f8f]">Email</dt>
              <dd className="truncate font-medium text-[#2B2F36] dark:text-[#ededed]">{email || '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[#8C939F] dark:text-[#8f8f8f]">Departemen</dt>
              <dd className="truncate font-medium text-[#2B2F36] dark:text-[#ededed]">{department || '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[#8C939F] dark:text-[#8f8f8f]">Jabatan</dt>
              <dd className="truncate font-medium text-[#2B2F36] dark:text-[#ededed]">{position || '—'}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

ProfileWorkTab.propTypes = {
  user: PropTypes.object,
  department: PropTypes.string,
  setDepartment: PropTypes.func,
  position: PropTypes.string,
  setPosition: PropTypes.func,
  departments: PropTypes.array,
  availablePositions: PropTypes.array,
};

ProfileSecurityTab.propTypes = {
  currentPassword: PropTypes.string,
  setCurrentPassword: PropTypes.func,
  newPassword: PropTypes.string,
  setNewPassword: PropTypes.func,
  confirmPassword: PropTypes.string,
  setConfirmPassword: PropTypes.func,
  showCurrentPw: PropTypes.bool,
  setShowCurrentPw: PropTypes.func,
  showNewPw: PropTypes.bool,
  setShowNewPw: PropTypes.func,
  showConfirmPw: PropTypes.bool,
  setShowConfirmPw: PropTypes.func,
};

ProfileDisplayTab.propTypes = {
  isDark: PropTypes.bool,
  onToggleTheme: PropTypes.func,
  fullname: PropTypes.string,
  email: PropTypes.string,
  department: PropTypes.string,
  position: PropTypes.string,
};
