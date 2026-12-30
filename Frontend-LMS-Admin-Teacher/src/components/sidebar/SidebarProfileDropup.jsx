import PropTypes from 'prop-types';
import { ChevronUp, Globe, LogOut, Moon, Sun, UserCog } from 'lucide-react';
import { resolveRoleLabel } from '../../utils/access-control';
import { LangSwitcher } from '../../context/i18n';
import UserAvatar from '../UserAvatar';

// Bottom profile trigger and dropup menu for theme toggle, profile editing, and logout.
export default function SidebarProfileDropup({
  user,
  isExpanded,
  isDark,
  showDropup,
  setShowDropup,
  onThemeSwitch,
  onOpenProfile,
  onConfirmLogout,
}) {
  return (
    <div className="relative shrink-0 border-t border-white/10 p-3">
      {showDropup && (
        <div
          className={`absolute bottom-full mb-2 rounded-xl border border-outline bg-white p-3 text-on-surface shadow-[0_20px_25px_rgba(0,0,0,0.20)] dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed] ${
            isExpanded ? 'left-3 right-3' : 'left-2 w-64'
          }`}
        >
          <div className="flex items-center gap-3 border-b border-outline pb-3 dark:border-[#3f3f3f]/70">
            <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-sm font-bold text-white">
              {user?.name?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-on-surface">{user?.name}</p>
              <p className="truncate font-mono text-[11px] text-muted">NPK: {user?.npk}</p>
              <span className="mt-1 inline-block rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.05em] text-primary">
                {resolveRoleLabel(user?.role)}
              </span>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between rounded-lg p-2 transition hover:bg-surface-low">
            <div className="flex items-center gap-2 text-xs font-medium text-on-surface">
              {isDark ? <Moon className="size-4 text-amber-500" /> : <Sun className="size-4 text-muted" />}
              <span>{isDark ? 'Mode Gelap' : 'Mode Terang'}</span>
            </div>
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={onThemeSwitch}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                isDark ? 'bg-primary' : 'bg-slate-300'
              }`}
              aria-label="Ganti Tema"
            >
              <span
                className={`pointer-events-none inline-block size-4 transform rounded-full bg-white shadow transition ${
                  isDark ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="mt-1 flex items-center justify-between gap-2 rounded-lg p-2 transition hover:bg-surface-low">
            <div className="flex items-center gap-2 text-xs font-medium text-on-surface">
              <Globe className="size-4 text-primary" aria-hidden="true" />
              <span>Bahasa</span>
            </div>
            <LangSwitcher />
          </div>

          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => {
              setShowDropup(false);
              onOpenProfile();
            }}
            className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg p-2 text-xs font-medium text-on-surface transition hover:bg-surface-low"
          >
            <UserCog className="size-4 text-primary" aria-hidden="true" />
            Edit Profil &amp; Password
          </button>

          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onConfirmLogout}
            className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg border-t border-outline p-2 pt-2.5 text-xs font-semibold text-primary transition hover:bg-red-50 dark:border-[#3f3f3f]/70 dark:hover:bg-red-950/30"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Keluar dari Akun
          </button>
        </div>
      )}

      <button
        type="button"
        data-dls-action-ignore="true"
        data-no-preview="true"
        onClick={() => setShowDropup((prev) => !prev)}
        aria-expanded={showDropup}
        aria-label={!isExpanded ? `Menu ${user?.name || 'Pengguna'}` : undefined}
        title={!isExpanded ? `${user?.name} (${user?.role})` : undefined}
        className={`flex w-full cursor-pointer items-center rounded-lg text-white transition hover:bg-white/10 ${
          isExpanded ? 'gap-2.5 p-2 text-left' : 'justify-center p-2'
        }`}
      >
        <UserAvatar
          name={user?.name}
          avatarPath={user?.avatar_path}
          sizeClass="size-8"
          roundedClass="rounded-md"
          textClass="text-xs font-bold"
          fallbackClass="bg-primary text-white"
        />
        {isExpanded && (
          <>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{user?.name}</p>
              <p className="truncate text-[11px] text-white/60">
                {resolveRoleLabel(user?.role)} · {user?.npk}
              </p>
            </div>
            <ChevronUp
              className={`size-4 text-white/60 transition-transform ${showDropup ? 'rotate-180 text-white' : ''}`}
              aria-hidden="true"
            />
          </>
        )}
      </button>
    </div>
  );
}

SidebarProfileDropup.propTypes = {
  user: PropTypes.object,
  isExpanded: PropTypes.bool,
  isDark: PropTypes.bool,
  showDropup: PropTypes.bool,
  setShowDropup: PropTypes.func,
  onThemeSwitch: PropTypes.func,
  onOpenProfile: PropTypes.func,
  onConfirmLogout: PropTypes.func,
};
