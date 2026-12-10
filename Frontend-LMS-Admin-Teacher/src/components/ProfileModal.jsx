import { useEffect, useState } from 'react';
import { AlertTriangle, Camera, Loader2, Moon, Sun, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import showAlert from '../utils/alert';
import { useOrgUnits } from '../utils/org-units';
import { getInitialTheme, toggleTheme } from '../utils/theme';
import { compressImageToWebP } from '../utils/compress-forum-image';
import ToggleSwitch from './ToggleSwitch';
import UserAvatar from './UserAvatar';

/**
 * Modal Pengaturan & Kelengkapan Profil (Admin, Teacher, Reviewer).
 * Jika requiredMode=true, pengguna wajib melengkapi kolom yang masih kosong sebelum melanjutkan.
 */
export default function ProfileModal({ user, requiredMode = false, onClose, onUserUpdated }) {
  const [fullname, setFullname] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [position, setPosition] = useState(user?.position || '');
  const { departments, getPositionsForDepartment } = useOrgUnits();
  const [phoneNumber, setPhoneNumber] = useState(user?.phone_number || '');
  const [avatarPath, setAvatarPath] = useState(user?.avatar_path || null);

  useEffect(() => {
    setAvatarPath(user?.avatar_path || null);
  }, [user?.avatar_path]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [isDark, setIsDark] = useState(() => getInitialTheme() === 'dark');

  function handleToggleTheme() {
    const next = toggleTheme();
    setIsDark(next === 'dark');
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

    if (!fullname.trim() || !email.trim() || !department.trim() || !position.trim() || !phoneNumber.trim()) {
      showAlert.warning('Profil Belum Lengkap', 'Nama Lengkap, Email, Departemen, Jabatan, dan Nomor HP wajib diisi.');
      return;
    }

    if (newPassword) {
      if (newPassword.length < 8) {
        showAlert.warning('Kata Sandi Terlalu Pendek', 'Kata sandi baru minimal harus 8 karakter.');
        return;
      }
      if (newPassword !== confirmPassword) {
        showAlert.warning('Kata Sandi Tidak Cocok', 'Konfirmasi kata sandi baru tidak cocok.');
        return;
      }
      if (!currentPassword) {
        showAlert.warning('Kata Sandi Saat Ini Diperlukan', 'Masukkan kata sandi saat ini untuk memverifikasi penggantian kata sandi.');
        return;
      }
    }

    setBusy(true);
    try {
      const payload = {
        fullname: fullname.trim(),
        email: email.trim(),
        department: department.trim(),
        position: position.trim(),
        phoneNumber: phoneNumber.trim()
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (!requiredMode && e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-outline bg-white shadow-[0_20px_25px_rgba(0,0,0,0.16)] dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-outline px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <UserAvatar name={fullname || user?.name} avatarPath={avatarPath} sizeClass="size-12" />
            <div>
              <h2 className="text-lg font-bold text-on-surface">
                {requiredMode ? 'Lengkapi Profil Akun (Wajib)' : 'Pengaturan Profil Akun'}
              </h2>
              <p className="text-xs text-muted">
                NPK: <span className="font-mono font-semibold text-on-surface">{user?.npk}</span> · Peran:{' '}
                <span className="font-semibold capitalize text-primary">{user?.role}</span>
              </p>
            </div>
          </div>
          {!requiredMode && (
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={onClose}
              aria-label="Tutup modal"
              className="grid size-9 cursor-pointer place-items-center rounded-lg border border-outline text-muted transition hover:bg-surface-low hover:text-on-surface dark:border-slate-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <form onSubmit={handleSave} className="flex-1 space-y-5 overflow-y-auto p-6">
          {requiredMode && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <p>
                Data profil Anda belum lengkap. Silakan lengkapi seluruh kolom wajib di bawah ini sebelum mengakses fitur LMS.
              </p>
            </div>
          )}

          {/* Foto Profil */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-outline bg-surface-low/60 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center gap-3">
              <UserAvatar name={fullname || user?.name} avatarPath={avatarPath} sizeClass="size-14" />
              <div>
                <p className="text-sm font-semibold text-on-surface">Foto Profil</p>
                <p className="text-xs text-muted">Format JPG, PNG, atau WebP (otomatis dioptimasi).</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-slate-700 dark:bg-slate-900">
                <Camera className="size-3.5 text-primary" />
                <span>{uploadingAvatar ? 'Mengunggah…' : avatarPath ? 'Ganti Foto' : 'Unggah Foto'}</span>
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
              {avatarPath && (
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={handleRemoveAvatar}
                  title="Hapus foto profil"
                  className="grid size-9 cursor-pointer place-items-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-outline bg-surface-low/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center gap-3">
              {isDark ? (
                <Moon className="h-6 w-6 shrink-0 text-amber-400" />
              ) : (
                <Sun className="h-6 w-6 shrink-0 text-primary" />
              )}
              <div>
                <p className="text-sm font-semibold text-on-surface">Tema Tampilan Workspace</p>
                <p className="text-xs text-muted">
                  {isDark ? 'Mode Gelap aktif untuk kenyamanan malam' : 'Mode Terang hangat aktif (Default)'}
                </p>
              </div>
            </div>
            <ToggleSwitch
              data-dls-action-ignore="true"
              checked={isDark}
              onChange={handleToggleTheme}
              ariaLabel="Ganti tema tampilan"
              title={isDark ? 'Gunakan mode terang' : 'Gunakan mode gelap'}
            />
          </div>

          <div className="space-y-3.5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">Informasi Akun (Wajib)</h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-on-surface">NPK Karyawan</label>
                <input
                  type="text"
                  value={user?.npk || ''}
                  disabled
                  className="mt-1 h-10 w-full cursor-not-allowed rounded-md border border-outline bg-surface-low px-3 font-mono text-sm font-medium text-muted outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  maxLength="150"
                  value={fullname}
                  onChange={(e) => setFullname(e.target.value)}
                  placeholder="Masukkan nama lengkap"
                  className="mt-1 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface">Alamat Email *</label>
                <input
                  type="email"
                  required
                  maxLength="254"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@denso.co.id"
                  className="mt-1 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface">Nomor HP / Telepon *</label>
                <input
                  type="tel"
                  required
                  maxLength="30"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="mt-1 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface">Departemen *</label>
                <select
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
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
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface">Jabatan / Posisi *</label>
                <select
                  required
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="">— Pilih Jabatan / Posisi —</option>
                  {position && !getPositionsForDepartment(department).some((p) => p.name === position) && (
                    <option value={position}>{position}</option>
                  )}
                  {getPositionsForDepartment(department).map((p) => (
                    <option key={p.position_id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-outline pt-4 dark:border-slate-800">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">Ganti Kata Sandi (Opsional)</h3>
              <p className="text-xs text-muted">Kosongkan jika tidak ingin mengubah kata sandi saat ini.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface">Kata Sandi Saat Ini</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Masukkan kata sandi lama"
                className="mt-1 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-on-surface">Kata Sandi Baru</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="mt-1 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-on-surface">Ulangi Kata Sandi Baru</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  className="mt-1 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-outline pt-4 dark:border-slate-800">
            {!requiredMode && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={onClose}
                className="h-10 cursor-pointer rounded-lg border border-slate-300 bg-slate-200 px-4 text-sm font-medium text-slate-800 transition hover:bg-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
              >
                Batal
              </button>
            )}
            <button
              type="submit"
              data-dls-action-ignore="true"
              disabled={busy || uploadingAvatar}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition hover:bg-primary-container disabled:opacity-50"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Menyimpan...
                </>
              ) : requiredMode ? (
                'Simpan & Lanjutkan'
              ) : (
                'Simpan Perubahan'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
