import PropTypes from 'prop-types';
import { ChevronDown, Loader2, Pencil, Trash2 } from 'lucide-react';
import UserAvatar from '../UserAvatar';
import { COUNTRY_CODES, INPUT_CLASS, LABEL_CLASS, formatRoleLabel } from './utils/profileModalUtils';

// Profile tab panel: avatar uploader/remover, first/last name, email, phone number, and status display.
export default function ProfileIdentityTab({
  user,
  requiredMode,
  fullname,
  avatarPath,
  uploadingAvatar,
  onAvatarUpload,
  onRemoveAvatar,
  firstName,
  setFirstName,
  lastName,
  setLastName,
  email,
  setEmail,
  phoneCode,
  setPhoneCode,
  phoneLocal,
  setPhoneLocal,
}) {
  return (
    <div className="flex-1">
      <h2 className="text-[21px] font-semibold tracking-[-0.015em] text-[#22262A] dark:text-white">
        {requiredMode ? 'Lengkapi Profil' : 'Profil'}
      </h2>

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
            className={`dls-keep-white absolute right-0.5 top-1 z-10 grid size-8 place-items-center rounded-full border border-[#E6E8EC] bg-white text-[#4B5563] shadow-[0_2px_8px_rgba(15,23,42,0.12)] transition hover:border-primary/40 hover:text-primary dark:border-slate-600 dark:bg-[#242424] dark:text-[#dedede] ${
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
                if (file) void onAvatarUpload(file);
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
            onClick={onRemoveAvatar}
            className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#8C939F] transition hover:text-red-600 disabled:opacity-50 dark:text-[#8f8f8f] dark:hover:text-red-400"
          >
            <Trash2 className="size-3" aria-hidden="true" />
            Hapus foto
          </button>
        )}

        <p className="mt-1.5 text-center text-[11px] text-[#8C939F] dark:text-[#8f8f8f]">
          Rasio 1:1 (maks. 1024 px) · JPG, PNG, GIF, atau WebP · Maks. 5 MB
        </p>
      </div>

      <div className="space-y-3.5">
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

        <div>
          <label htmlFor="profile-phone" className={LABEL_CLASS}>
            Nomor Telepon
          </label>
          <div className="flex h-[42px] w-full items-center overflow-hidden rounded-[7px] border border-[#E6E8EC] bg-white transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
            <div className="relative flex h-full shrink-0 items-center border-r border-[#E6E8EC] dark:border-[#3f3f3f]">
              <select
                aria-label="Kode negara telepon"
                value={phoneCode}
                onChange={(e) => setPhoneCode(e.target.value)}
                className="h-full cursor-pointer appearance-none bg-transparent pl-3 pr-7 text-[13px] font-medium text-[#2B2F36] outline-none dark:text-[#ededed]"
              >
                {COUNTRY_CODES.map((code) => (
                  <option
                    key={code}
                    value={code}
                    className="bg-white text-slate-900 dark:bg-[#1a1a1a] dark:text-[#ededed]"
                  >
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
              className="h-full flex-1 bg-transparent px-3.5 text-[13.5px] font-medium text-[#2B2F36] placeholder:font-normal placeholder:text-[#A0A7B4] outline-none dark:text-[#ededed] dark:placeholder:text-slate-500"
            />
          </div>
        </div>

        <div>
          <span className={LABEL_CLASS}>Status</span>
          <div className="flex h-[42px] w-full items-center justify-between rounded-[7px] border border-[#E6E8EC] bg-white px-3.5 text-[13.5px] font-medium text-[#2B2F36] dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]">
            <span className="inline-flex items-center font-semibold text-emerald-700 dark:text-emerald-400">
              <span>Aktif</span>
            </span>
            <span className="text-[12px] font-medium text-[#8C939F] dark:text-[#8f8f8f]">
              {formatRoleLabel(user?.role)} · NPK {user?.npk || '—'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

ProfileIdentityTab.propTypes = {
  user: PropTypes.object,
  requiredMode: PropTypes.bool,
  fullname: PropTypes.string,
  avatarPath: PropTypes.string,
  uploadingAvatar: PropTypes.bool,
  onAvatarUpload: PropTypes.func,
  onRemoveAvatar: PropTypes.func,
  firstName: PropTypes.string,
  setFirstName: PropTypes.func,
  lastName: PropTypes.string,
  setLastName: PropTypes.func,
  email: PropTypes.string,
  setEmail: PropTypes.func,
  phoneCode: PropTypes.string,
  setPhoneCode: PropTypes.func,
  phoneLocal: PropTypes.string,
  setPhoneLocal: PropTypes.func,
};
