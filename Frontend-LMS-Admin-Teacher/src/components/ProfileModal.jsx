import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { registerModalLayer } from '../utils/modalStack';
import useSheetSwipeDismiss from '../hooks/useSheetSwipeDismiss';
import { api } from '../api/client';
import showAlert from '../utils/alert';
import { compressImageToWebP } from '../utils/compress-forum-image';
import { useOrgUnits } from '../utils/org-units';
import { getInitialTheme, toggleTheme } from '../utils/theme';
import ProfileIdentityTab from './profile-modal/ProfileIdentityTab';
import { ProfileDisplayTab, ProfileSecurityTab, ProfileWorkTab } from './profile-modal/ProfileWorkSecurityDisplayTabs';
import { TABS, composePhoneNumber, parsePhoneNumber, splitFullname } from './profile-modal/utils/profileModalUtils';

// Tabbed profile modal (Profile, Work, Security, Display) with avatar WebP upload and required onboarding mode.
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
  const [avatarState, setAvatarState] = useState(() => ({
    base: user?.avatar_path || null,
    value: user?.avatar_path || null,
  }));
  const incomingAvatar = user?.avatar_path || null;
  if (avatarState.base !== incomingAvatar) {
    setAvatarState({ base: incomingAvatar, value: incomingAvatar });
  }
  const avatarPath = avatarState.value;
  const setAvatarPath = (next) => setAvatarState({ base: incomingAvatar, value: next });

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [busy, setBusy] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [isDark, setIsDark] = useState(() => getInitialTheme() === 'dark');

  const modalId = useId();
  const backdropRef = useRef(null);
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const [zIndex, setZIndex] = useState(50);

  useSheetSwipeDismiss({
    enabled: !requiredMode && Boolean(onClose),
    panelRef: dialogRef,
    backdropRef,
    onClose,
  });

  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  useLayoutEffect(() => {
    const layer = registerModalLayer(
      modalId,
      () => {
        if (!requiredMode) onCloseRef.current?.();
      },
      50,
      backdropRef.current
    );
    setZIndex(layer.zIndex);
    layer.setContainer(backdropRef.current);
    return () => layer.cleanup();
  }, [modalId, requiredMode]);

  const fullname = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
  const composedPhone = composePhoneNumber(phoneCode, phoneLocal);
  const availablePositions = getPositionsForDepartment(department);
  const profileTabIncomplete = !fullname || !email.trim() || !composedPhone;
  const workTabIncomplete = !department.trim() || !position.trim();

  function handleToggleTheme(nextChecked) {
    const wantsDark = typeof nextChecked === 'boolean' ? nextChecked : !isDark;
    if (wantsDark !== isDark) setIsDark(toggleTheme() === 'dark');
  }

  async function handleAvatarUpload(file) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      void showAlert.warning('Format Tidak Didukung', 'Pilih file gambar JPG, PNG, GIF, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      void showAlert.warning('Ukuran Terlalu Besar', 'Ukuran foto profil maksimal 5 MB.');
      return;
    }
    setUploadingAvatar(true);
    try {
      const webpFile = await compressImageToWebP(file);
      const fd = new FormData();
      fd.append('image', webpFile, webpFile.name);
      const res = await api('/auth/profile/avatar', { method: 'POST', body: fd });
      setAvatarPath(res.avatarPath);
      onUserUpdated?.({ ...user, avatar_path: res.avatarPath });
      void showAlert.success('Foto Profil Diperbarui', 'Foto profil berhasil diunggah.');
    } catch (err) {
      void showAlert.error('Gagal Mengunggah Foto', err.message || 'Pastikan format JPG, PNG, atau WebP.');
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
      void showAlert.error('Gagal Menghapus Foto', err.message);
    } finally {
      setUploadingAvatar(false);
    }
  }

  function validatePasswordFields() {
    if (!newPassword && !confirmPassword && !currentPassword) return true;
    if (!newPassword) {
      setActiveTab('security');
      void showAlert.warning(
        'Kata Sandi Baru Kosong',
        'Masukkan kata sandi baru atau kosongkan seluruh kolom kata sandi.'
      );
      return false;
    }
    if (newPassword.length < 8) {
      setActiveTab('security');
      void showAlert.warning('Kata Sandi Terlalu Pendek', 'Kata sandi baru minimal harus 8 karakter.');
      return false;
    }
    if (newPassword !== confirmPassword) {
      setActiveTab('security');
      void showAlert.warning('Kata Sandi Tidak Cocok', 'Konfirmasi kata sandi baru tidak cocok.');
      return false;
    }
    if (!currentPassword) {
      setActiveTab('security');
      void showAlert.warning(
        'Kata Sandi Saat Ini Diperlukan',
        'Masukkan kata sandi saat ini untuk memverifikasi penggantian kata sandi.'
      );
      return false;
    }
    return true;
  }

  async function handleSave(e) {
    e.preventDefault();
    if (requiredMode && activeTab === 'profile' && !profileTabIncomplete && workTabIncomplete) {
      setActiveTab('work');
      return;
    }
    if (!fullname || !email.trim() || !composedPhone) {
      setActiveTab('profile');
      void showAlert.warning('Data Profil Belum Lengkap', 'Nama, Email, dan Nomor Telepon wajib diisi.');
      return;
    }
    if (!department.trim() || !position.trim()) {
      setActiveTab('work');
      void showAlert.warning('Data Pekerjaan Belum Lengkap', 'Pilih Departemen dan Jabatan / Posisi Anda.');
      return;
    }
    if (!validatePasswordFields()) return;

    setBusy(true);
    try {
      const payload = {
        fullname,
        email: email.trim(),
        department: department.trim(),
        position: position.trim(),
        phoneNumber: composedPhone,
      };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }
      const res = await api('/auth/profile', { method: 'PUT', body: JSON.stringify(payload) });
      void showAlert.success(
        'Profil Berhasil Disimpan',
        res.message || 'Perubahan informasi profil Anda telah disimpan.'
      );
      onUserUpdated?.(res.user);
      if (!requiredMode || res.user?.profileComplete) onClose?.();
    } catch (err) {
      void showAlert.error('Gagal Memperbarui Profil', err.message);
    } finally {
      setBusy(false);
    }
  }

  const isStepForwardInRequired = requiredMode && activeTab === 'profile' && !profileTabIncomplete && workTabIncomplete;
  const activeTabIndex = TABS.findIndex((t) => t.id === activeTab);
  let submitLabel = 'Simpan Perubahan';
  if (isStepForwardInRequired) submitLabel = 'Langkah Berikutnya';
  else if (requiredMode) submitLabel = 'Simpan & Lanjutkan';

  return (
    <div
      ref={backdropRef}
      data-modal-layer="true"
      data-no-persist="true"
      style={{ zIndex }}
      className="dls-modal-backdrop fixed inset-0 flex items-end justify-center p-0 sm:items-center sm:p-6 md:p-10"
    >
      {!requiredMode && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Area luar profil"
          data-dls-action-ignore="true"
          className="absolute inset-0 cursor-default border-0 bg-transparent"
          onClick={() => onClose?.()}
        />
      )}
      <dialog
        open
        ref={dialogRef}
        tabIndex={-1}
        aria-modal="true"
        aria-label="Edit Profil Akun"
        className="dls-modal-panel relative z-10 m-0 my-0 flex max-h-[90dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[16px] rounded-b-none border-0 p-0 text-inherit focus:outline-none sm:max-h-[86dvh] sm:rounded-[12px]"
      >
        <div
          data-sheet-handle="true"
          className="dls-sheet-handle flex shrink-0 items-center justify-center pb-1 pt-2.5 sm:hidden"
          aria-hidden="true"
        >
          <span className="h-1 w-10 rounded-full bg-slate-300/90 dark:bg-white/25" />
        </div>
        <div
          data-sheet-header="true"
          className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-5 dark:border-white/[0.08] sm:px-6"
        >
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
                      : 'text-[#33373D] hover:text-primary/80 dark:text-[#8f8f8f] dark:hover:text-slate-200'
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
              className="-mr-1.5 inline-flex size-10 sm:size-7 shrink-0 cursor-pointer items-center justify-center rounded-xl sm:rounded-md text-[#6B7280] transition hover:bg-slate-100 hover:text-[#111827] dark:text-[#8f8f8f] dark:hover:bg-[#242424] dark:hover:text-white"
            >
              <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        <form
          onSubmit={handleSave}
          className="dls-modal-body flex flex-1 flex-col overflow-y-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-7 sm:pb-7 sm:pt-5"
        >
          {requiredMode && (
            <div className="mb-4 flex items-start gap-2.5 rounded-[8px] border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-[12px] font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <p>Lengkapi seluruh data wajib pada tab Profil &amp; Pekerjaan sebelum melanjutkan.</p>
            </div>
          )}

          {activeTab === 'profile' && (
            <ProfileIdentityTab
              user={user}
              requiredMode={requiredMode}
              fullname={fullname}
              avatarPath={avatarPath}
              uploadingAvatar={uploadingAvatar}
              onAvatarUpload={handleAvatarUpload}
              onRemoveAvatar={handleRemoveAvatar}
              firstName={firstName}
              setFirstName={setFirstName}
              lastName={lastName}
              setLastName={setLastName}
              email={email}
              setEmail={setEmail}
              phoneCode={phoneCode}
              setPhoneCode={setPhoneCode}
              phoneLocal={phoneLocal}
              setPhoneLocal={setPhoneLocal}
            />
          )}

          {activeTab === 'work' && (
            <ProfileWorkTab
              user={user}
              department={department}
              setDepartment={setDepartment}
              position={position}
              setPosition={setPosition}
              departments={departments}
              availablePositions={availablePositions}
            />
          )}

          {activeTab === 'security' && (
            <ProfileSecurityTab
              currentPassword={currentPassword}
              setCurrentPassword={setCurrentPassword}
              newPassword={newPassword}
              setNewPassword={setNewPassword}
              confirmPassword={confirmPassword}
              setConfirmPassword={setConfirmPassword}
              showCurrentPw={showCurrentPw}
              setShowCurrentPw={setShowCurrentPw}
              showNewPw={showNewPw}
              setShowNewPw={setShowNewPw}
              showConfirmPw={showConfirmPw}
              setShowConfirmPw={setShowConfirmPw}
            />
          )}

          {activeTab === 'display' && (
            <ProfileDisplayTab
              isDark={isDark}
              onToggleTheme={handleToggleTheme}
              fullname={fullname}
              email={email}
              department={department}
              position={position}
            />
          )}

          <div className="mt-6 flex items-center justify-between gap-3">
            <div>
              {activeTabIndex > 0 && (
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => setActiveTab(TABS[activeTabIndex - 1].id)}
                  className="cursor-pointer text-[13px] font-medium text-[#8C939F] transition hover:text-[#22262A] dark:text-[#8f8f8f] dark:hover:text-white"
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
                  className="h-[40px] cursor-pointer rounded-[6px] px-3.5 text-[13px] font-medium text-[#6B7280] transition hover:bg-slate-100 hover:text-[#22262A] dark:text-[#8f8f8f] dark:hover:bg-[#242424] dark:hover:text-white"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                data-dls-action-ignore="true"
                data-dls-spin-managed="true"
                disabled={busy || uploadingAvatar}
                aria-busy={busy || undefined}
                className="relative inline-flex h-[40px] cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-primary px-5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(215,25,32,0.22)] transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-55"
              >
                <span className={busy ? 'opacity-0 invisible' : ''}>{submitLabel}</span>
                {busy && (
                  <span className="dls-btn-spinner-wrap" aria-hidden="true">
                    <Loader2 className="size-4 animate-spin" />
                  </span>
                )}
              </button>
            </div>
          </div>
        </form>
      </dialog>
    </div>
  );
}

ProfileModal.propTypes = {
  user: PropTypes.object,
  requiredMode: PropTypes.bool,
  onClose: PropTypes.func,
  onUserUpdated: PropTypes.func,
};
