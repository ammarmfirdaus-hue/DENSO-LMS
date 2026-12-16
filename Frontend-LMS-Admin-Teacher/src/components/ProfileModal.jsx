import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  Pencil,
  Sun,
  Trash2,
  X
} from 'lucide-react';
import { api } from '../api/client';
import showAlert from '../utils/alert';
import { useOrgUnits } from '../utils/org-units';
import { getInitialTheme, toggleTheme } from '../utils/theme';
import { compressImageToWebP } from '../utils/compress-forum-image';
import ToggleSwitch from './ToggleSwitch';
import UserAvatar from './UserAvatar';

const COUNTRY_CODES = ['+62', '+65', '+81', '+60', '+1'];

const TABS = [
  { id: 'profile', label: 'Profil' },
  { id: 'work', label: 'Pekerjaan' },
  { id: 'security', label: 'Keamanan' },
  { id: 'display', label: 'Tampilan' }
];

function splitFullname(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { firstName: '', lastName: '' };
  const idx = trimmed.indexOf(' ');
  if (idx === -1) return { firstName: trimmed, lastName: '' };
  return {
    firstName: trimmed.slice(0, idx).trim(),
    lastName: trimmed.slice(idx + 1).trim()
  };
}

function parsePhoneNumber(raw) {
  const text = String(raw || '').trim();
  if (!text) return { code: '+62', local: '' };
  for (const code of COUNTRY_CODES) {
    if (text.startsWith(code)) {
      return { code, local: text.slice(code.length).trim() };
    }
  }
  if (/^62\d{7,}$/.test(text.replace(/[\s-]/g, ''))) {
    return { code: '+62', local: text.replace(/^62/, '').trim() };
  }
  if (text.startsWith('0')) {
    return { code: '+62', local: text.slice(1).trim() };
  }
  return { code: '+62', local: text };
}

function composePhoneNumber(code, local) {
  const cleanedLocal = String(local || '').trim().replace(/^0+/, '');
  if (!cleanedLocal) return '';
  return `${code} ${cleanedLocal}`.slice(0, 30);
}

function formatRoleLabel(role) {
  const r = String(role || '').toLowerCase();
  if (r === 'admin') return 'Administrator';
  if (r === 'teacher' || r === 'trainer') return 'Teacher';
  if (r === 'reviewer') return 'Reviewer';
  return role ? String(role) : 'Pengguna';
}

const LABEL_CLASS = 'mb-1.5 block text-[12px] font-medium text-[#8C939F] dark:text-slate-400';
const INPUT_CLASS =
  'h-[42px] w-full rounded-[7px] border border-[#E6E8EC] bg-white px-3.5 text-[13.5px] font-medium text-[#2B2F36] placeholder:font-normal placeholder:text-[#A0A7B4] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500';
const READONLY_CLASS =
  'h-[42px] w-full cursor-not-allowed rounded-[7px] border border-[#E6E8EC] bg-[#F8F9FB] px-3.5 text-[13.5px] font-medium text-[#6B7280] outline-none dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-400';

/**
 * Modal Popup Edit Profil (Admin, Teacher, Reviewer).
 * Mengikuti desain minimalis modern dengan navigasi tab atas, avatar melingkar
 * berbingkai dashed dengan tombol edit pensil melayang, input garis tipis, dan kontrol ringkas.
 */
export default function ProfileModal({ user, requiredMode = false, onClose, onUserUpdated }) {
  const initialName = useMemo(() => splitFullname(user?.name || ''), [user?.name]);
  const initialPhone = useMemo(() => parsePhoneNumber(user?.phone_number || ''), [user?.phone_number]);

  const [activeTab, setActiveTab] = useState('profile');
  const [firstName, setFirstName] = useState(initialName.firstName);
  const [lastName, setLastName] = useState(initialName.lastName);
  const [email, setEmail] = useState(user?.email || '');
  const [phoneCode, setPhoneCode] = useState(initialPhone.code);
  const [phoneLocal, setPhoneLocal] = useState(initialPhone.local);
  const [department, setDepartment] = useState(user?.department || '');
  const [position, setPosition] = useState(user?.position || '');
  const { departments, getPositionsForDepartment } = useOrgUnits();
  const [avatarPath, setAvatarPath] = useState(user?.avatar_path || null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [busy, setBusy] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [isDark, setIsDark] = useState(() => getInitialTheme() === 'dark');

  useEffect(() => {
    setAvatarPath(user?.avatar_path || null);
  }, [user?.avatar_path]);

  useEffect(() => {
    if (requiredMode) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose?.();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [requiredMode, onClose]);

  const fullname = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
  const composedPhone = composePhoneNumber(phoneCode, phoneLocal);
  const availablePositions = getPositionsForDepartment(department);

  const profileTabIncomplete = !fullname || !email.trim() || !composedPhone;
  const workTabIncomplete = !department.trim() || !position.trim();

  function handleToggleTheme(nextChecked) {
    const wantsDark = typeof nextChecked === 'boolean' ? nextChecked : !isDark;
    if (wantsDark !== isDark) {
      const next = toggleTheme();
      setIsDark(next === 'dark');
    }
  }

  async function handleAvatarUpload(file) {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const webpFile = await compressImageToWebP(file);
      const fd = new FormData();
      fd.append('image', webpFile, webpFile.name);
      const res = await api('/auth/profile/avatar', { method: 'POST', body: fd });
      setAvatarPath(res.avatarPath);
      onUserUpdated?.({ ...user, avatar_path: res.avatarPath });
      showAlert.success('Foto Profil Diperbarui', 'Foto profil berhasil diunggah.');
    } catch (err) {
      showAlert.error('Gagal Mengunggah Foto', err.message || 'Pastikan format JPG, PNG, atau WebP.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setUploadingAvatar(true);
    try {
      await api('/auth/profile/avatar', { method: 'DELETE' });
      setAvatarPath(null);
      onUserUpdated?.({ ...user, avatar_path: null });
    } catch (err) {
      showAlert.error('Gagal Menghapus Foto', err.message);
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSave(e) {
    e.preventDefault();

    // Pada mode lengkapi profil wajib, jika di tab Profil dan tab Pekerjaan masih kosong, arahkan ke tab Pekerjaan dulu
    if (requiredMode && activeTab === 'profile' && !profileTabIncomplete && workTabIncomplete) {
      setActiveTab('work');
      return;
    }

    if (!fullname || !email.trim() || !composedPhone) {
      setActiveTab('profile');
      showAlert.warning('Data Profil Belum Lengkap', 'Nama, Email, dan Nomor Telepon wajib diisi.');
      return;
    }

    if (!department.trim() || !position.trim()) {
      setActiveTab('work');
      showAlert.warning('Data Pekerjaan Belum Lengkap', 'Pilih Departemen dan Jabatan / Posisi Anda.');
      return;
    }

    if (newPassword || confirmPassword || currentPassword) {
      if (!newPassword) {
        setActiveTab('security');
        showAlert.warning('Kata Sandi Baru Kosong', 'Masukkan kata sandi baru atau kosongkan seluruh kolom kata sandi.');
        return;
      }
      if (newPassword.length < 8) {
        setActiveTab('security');
        showAlert.warning('Kata Sandi Terlalu Pendek', 'Kata sandi baru minimal harus 8 karakter.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setActiveTab('security');
        showAlert.warning('Kata Sandi Tidak Cocok', 'Konfirmasi kata sandi baru tidak cocok.');
        return;
      }
      if (!currentPassword) {
        setActiveTab('security');
        showAlert.warning(
          'Kata Sandi Saat Ini Diperlukan',
          'Masukkan kata sandi saat ini untuk memverifikasi penggantian kata sandi.'
        );
        return;
      }
    }

    setBusy(true);
    try {
      const payload = {
        fullname,
        email: email.trim(),
        department: department.trim(),
        position: position.trim(),
        phoneNumber: composedPhone
      };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }

      const res = await api('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(payload)
      });

      showAlert.success('Profil Berhasil Disimpan', res.message || 'Perubahan informasi profil Anda telah disimpan.');
      onUserUpdated?.(res.user);
      if (!requiredMode || res.user?.profileComplete) {
        onClose?.();
      }
    } catch (err) {
      showAlert.error('Gagal Memperbarui Profil', err.message);
    } finally {
      setBusy(false);
    }
  }

  const isStepForwardInRequired = requiredMode && activeTab === 'profile' && !profileTabIncomplete && workTabIncomplete;
  const activeTabIndex = TABS.findIndex((t) => t.id === activeTab);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit Profil Akun"
      data-no-persist="true"
      className="dls-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (!requiredMode && e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="dls-modal-panel relative flex max-h-[92dvh] w-full max-w-[460px] flex-col overflow-hidden !rounded-[12px]">
        {/* Top Tab Navigation Bar + Close Button */}
        <div className="flex items-center justify-between gap-2 border-b border-[#EBECEF] px-6 dark:border-slate-800 sm:px-7">
          <div className="flex items-center gap-5 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-6">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const hasWarning =
                requiredMode &&
                ((tab.id === 'profile' && profileTabIncomplete) || (tab.id === 'work' && workTabIncomplete));
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 py-3.5 text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors ${
                    isActive
                      ? 'text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-primary after:content-[""]'
                      : 'text-[#33373D] hover:text-primary/80 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  {hasWarning && <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {!requiredMode && (
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={onClose}
              aria-label="Tutup modal"
              className="-mr-1.5 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#6B7280] transition hover:bg-slate-100 hover:text-[#111827] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Modal Form Body */}
        <form onSubmit={handleSave} className="flex flex-1 flex-col overflow-y-auto px-6 pb-6 pt-5 sm:px-7 sm:pb-7">
          {requiredMode && (
            <div className="mb-4 flex items-start gap-2.5 rounded-[8px] border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-[12px] font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <p>Lengkapi seluruh data wajib pada tab Profil &amp; Pekerjaan sebelum melanjutkan.</p>
            </div>
          )}

          {/* TAB 1: PROFIL */}
          {activeTab === 'profile' && (
            <div className="flex-1">
              <h2 className="text-[21px] font-semibold tracking-[-0.015em] text-[#22262A] dark:text-white">
                {requiredMode ? 'Lengkapi Profil' : 'Profil'}
              </h2>

              {/* Centered Circular Avatar with Spaced Dashed Outer Ring & Floating Pencil Orb */}
              <div className="my-5 flex flex-col items-center">
                <div className="relative inline-flex rounded-full border border-dashed border-[#C8CDD5] p-[6px] dark:border-slate-600">
                  <UserAvatar
                    name={fullname || user?.name}
                    avatarPath={avatarPath}
                    sizeClass="size-[104px]"
                    roundedClass="rounded-full"
                    textClass="text-3xl font-semibold"
                  />

                  <label
                    title={uploadingAvatar ? 'Mengunggah foto…' : 'Ubah foto profil'}
                    className={`dls-keep-white absolute right-0.5 top-1 z-10 grid size-8 place-items-center rounded-full border border-[#E6E8EC] bg-white text-[#4B5563] shadow-[0_2px_8px_rgba(15,23,42,0.12)] transition hover:border-primary/40 hover:text-primary dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 ${
                      uploadingAvatar ? 'cursor-wait opacity-80' : 'cursor-pointer'
                    }`}
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden="true" />
                    ) : (
                      <Pencil className="size-3.5" strokeWidth={1.85} aria-hidden="true" />
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/gif,image/webp"
                      disabled={uploadingAvatar}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) handleAvatarUpload(file);
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>

                {avatarPath && (
                  <button
                    type="button"
                    data-dls-action-ignore="true"
                    disabled={uploadingAvatar}
                    onClick={handleRemoveAvatar}
                    className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#8C939F] transition hover:text-red-600 disabled:opacity-50 dark:text-slate-400 dark:hover:text-red-400"
                  >
                    <Trash2 className="size-3" aria-hidden="true" />
                    Hapus foto
                  </button>
                )}
              </div>

              {/* Form Fields: Vertical Label-on-Top, Whisper-Thin Borders, No Dividers */}
              <div className="space-y-3.5">
                {/* 2-Column 50/50 Grid: Nama Depan | Nama Belakang */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="profile-first-name" className={LABEL_CLASS}>
                      Nama Depan
                    </label>
                    <input
                      id="profile-first-name"
                      type="text"
                      required
                      maxLength="75"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Nama depan"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-last-name" className={LABEL_CLASS}>
                      Nama Belakang
                    </label>
                    <input
                      id="profile-last-name"
                      type="text"
                      maxLength="75"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Nama belakang"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* Full-Width: Email */}
                <div>
                  <label htmlFor="profile-email" className={LABEL_CLASS}>
                    Email
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    required
                    maxLength="254"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@denso.co.id"
                    className={INPUT_CLASS}
                  />
                </div>

                {/* Full-Width: Segmented Phone Number (+62 v | number) */}
                <div>
                  <label htmlFor="profile-phone" className={LABEL_CLASS}>
                    Nomor Telepon
                  </label>
                  <div className="flex h-[42px] w-full items-center overflow-hidden rounded-[7px] border border-[#E6E8EC] bg-white transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10 dark:border-slate-700 dark:bg-slate-900">
                    <div className="relative flex h-full shrink-0 items-center border-r border-[#E6E8EC] dark:border-slate-700">
                      <select
                        aria-label="Kode negara telepon"
                        value={phoneCode}
                        onChange={(e) => setPhoneCode(e.target.value)}
                        className="h-full cursor-pointer appearance-none bg-transparent pl-3 pr-7 text-[13px] font-medium text-[#2B2F36] outline-none dark:text-slate-100"
                      >
                        {COUNTRY_CODES.map((code) => (
                          <option key={code} value={code} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                            {code}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute right-2 size-3.5 text-[#8C939F]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </div>
                    <input
                      id="profile-phone"
                      type="tel"
                      required
                      maxLength="24"
                      value={phoneLocal}
                      onChange={(e) => setPhoneLocal(e.target.value)}
                      placeholder="812-3456-7890"
                      className="h-full flex-1 bg-transparent px-3.5 text-[13.5px] font-medium text-[#2B2F36] placeholder:font-normal placeholder:text-[#A0A7B4] outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                  </div>
                </div>

                {/* Full-Width: Status & Peran (Clean Minimalist Field Matching Reference Row 4) */}
                <div>
                  <label className={LABEL_CLASS}>Status</label>
                  <div className="flex h-[42px] w-full items-center justify-between rounded-[7px] border border-[#E6E8EC] bg-white px-3.5 text-[13.5px] font-medium text-[#2B2F36] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                    <span className="inline-flex items-center gap-2">
                      <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
                      <span>Aktif</span>
                    </span>
                    <span className="text-[12px] font-medium text-[#8C939F] dark:text-slate-400">
                      {formatRoleLabel(user?.role)} · NPK {user?.npk || '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PEKERJAAN */}
          {activeTab === 'work' && (
            <div className="flex-1">
              <h2 className="mb-5 text-[21px] font-semibold tracking-[-0.015em] text-[#22262A] dark:text-white">
                Pekerjaan
              </h2>

              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={LABEL_CLASS}>NPK Karyawan</label>
                    <input type="text" value={user?.npk || ''} disabled className={`${READONLY_CLASS} font-mono`} />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Peran Akun</label>
                    <input type="text" value={formatRoleLabel(user?.role)} disabled className={READONLY_CLASS} />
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
          )}

          {/* TAB 3: KEAMANAN */}
          {activeTab === 'security' && (
            <div className="flex-1">
              <h2 className="text-[21px] font-semibold tracking-[-0.015em] text-[#22262A] dark:text-white">
                Keamanan
              </h2>
              <p className="mb-5 mt-1 text-[12.5px] text-[#8C939F] dark:text-slate-400">
                Opsional — kosongkan seluruh kolom jika tidak ingin mengganti kata sandi.
              </p>

              <div className="space-y-4">
                <div>
                  <label htmlFor="profile-current-pw" className={LABEL_CLASS}>
                    Kata Sandi Saat Ini
                  </label>
                  <div className="relative">
                    <input
                      id="profile-current-pw"
                      type={showCurrentPw ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Masukkan kata sandi lama"
                      autoComplete="current-password"
                      className={`${INPUT_CLASS} pr-10`}
                    />
                    <button
                      type="button"
                      data-dls-action-ignore="true"
                      onClick={() => setShowCurrentPw((v) => !v)}
                      aria-label={showCurrentPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      className="absolute right-2.5 top-1/2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[#8C939F] transition hover:text-[#2B2F36] dark:hover:text-slate-200"
                    >
                      {showCurrentPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="profile-new-pw" className={LABEL_CLASS}>
                    Kata Sandi Baru
                  </label>
                  <div className="relative">
                    <input
                      id="profile-new-pw"
                      type={showNewPw ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      autoComplete="new-password"
                      className={`${INPUT_CLASS} pr-10`}
                    />
                    <button
                      type="button"
                      data-dls-action-ignore="true"
                      onClick={() => setShowNewPw((v) => !v)}
                      aria-label={showNewPw ? 'Sembunyikan kata sandi baru' : 'Tampilkan kata sandi baru'}
                      className="absolute right-2.5 top-1/2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[#8C939F] transition hover:text-[#2B2F36] dark:hover:text-slate-200"
                    >
                      {showNewPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="profile-confirm-pw" className={LABEL_CLASS}>
                    Konfirmasi Kata Sandi Baru
                  </label>
                  <div className="relative">
                    <input
                      id="profile-confirm-pw"
                      type={showConfirmPw ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi baru"
                      autoComplete="new-password"
                      className={`${INPUT_CLASS} pr-10`}
                    />
                    <button
                      type="button"
                      data-dls-action-ignore="true"
                      onClick={() => setShowConfirmPw((v) => !v)}
                      aria-label={showConfirmPw ? 'Sembunyikan konfirmasi kata sandi' : 'Tampilkan konfirmasi kata sandi'}
                      className="absolute right-2.5 top-1/2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[#8C939F] transition hover:text-[#2B2F36] dark:hover:text-slate-200"
                    >
                      {showConfirmPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: TAMPILAN & RINGKASAN */}
          {activeTab === 'display' && (
            <div className="flex-1">
              <h2 className="mb-5 text-[21px] font-semibold tracking-[-0.015em] text-[#22262A] dark:text-white">
                Tampilan
              </h2>

              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-[8px] border border-[#E6E8EC] bg-white px-4 py-3.5 dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#F5F6F8] text-[#33373D] dark:bg-slate-800 dark:text-amber-300">
                      {isDark ? <Moon className="size-4" /> : <Sun className="size-4 text-primary" />}
                    </span>
                    <div>
                      <p className="text-[13.5px] font-semibold text-[#22262A] dark:text-white">Mode Gelap</p>
                      <p className="text-[12px] text-[#8C939F] dark:text-slate-400">
                        {isDark ? 'Tampilan gelap aktif untuk kenyamanan malam' : 'Mode terang aktif (Default)'}
                      </p>
                    </div>
                  </div>
                  <ToggleSwitch
                    data-dls-action-ignore="true"
                    compact
                    checked={isDark}
                    onChange={handleToggleTheme}
                    ariaLabel="Ganti tema tampilan"
                    title={isDark ? 'Gunakan mode terang' : 'Gunakan mode gelap'}
                  />
                </div>

                {/* Ringkasan Singkat Profil */}
                <div className="rounded-[8px] border border-[#E6E8EC] bg-[#FAFBFD] px-4 py-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                  <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8C939F] dark:text-slate-400">
                    Ringkasan Akun
                  </p>
                  <dl className="space-y-2 text-[12.5px]">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-[#8C939F] dark:text-slate-400">Nama</dt>
                      <dd className="truncate font-medium text-[#2B2F36] dark:text-slate-100">{fullname || '—'}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-[#8C939F] dark:text-slate-400">Email</dt>
                      <dd className="truncate font-medium text-[#2B2F36] dark:text-slate-100">{email || '—'}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-[#8C939F] dark:text-slate-400">Departemen</dt>
                      <dd className="truncate font-medium text-[#2B2F36] dark:text-slate-100">{department || '—'}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-[#8C939F] dark:text-slate-400">Jabatan</dt>
                      <dd className="truncate font-medium text-[#2B2F36] dark:text-slate-100">{position || '—'}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          )}

          {/* Clean Footer Action Row (No Heavy Divider Band — Matches Reference Restraint) */}
          <div className="mt-6 flex items-center justify-between gap-3">
            <div>
              {activeTabIndex > 0 && (
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => setActiveTab(TABS[activeTabIndex - 1].id)}
                  className="cursor-pointer text-[13px] font-medium text-[#8C939F] transition hover:text-[#22262A] dark:text-slate-400 dark:hover:text-white"
                >
                  Kembali
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {!requiredMode && activeTabIndex === 0 && (
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={onClose}
                  className="h-[40px] cursor-pointer rounded-[6px] px-3.5 text-[13px] font-medium text-[#6B7280] transition hover:bg-slate-100 hover:text-[#22262A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                data-dls-action-ignore="true"
                disabled={busy || uploadingAvatar}
                className="inline-flex h-[40px] cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-primary px-5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(215,25,32,0.22)] transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-55"
              >
                {busy ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Menyimpan...
                  </>
                ) : isStepForwardInRequired ? (
                  'Langkah Berikutnya'
                ) : requiredMode ? (
                  'Simpan & Lanjutkan'
                ) : (
                  'Simpan Perubahan'
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
