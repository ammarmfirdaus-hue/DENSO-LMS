import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';
import { LangSwitcher } from '../../utils/i18n';

// Validates credentials client-side before hitting the API; shows the first error inline.
function validateCredentials(npkValue, passwordValue) {
  const npk = npkValue.trim();
  if (!npk) return 'NPK atau email wajib diisi.';
  if (npk.length > 100) return 'NPK atau email maksimal 100 karakter.';
  if (!/^[a-zA-Z0-9._@+-]+$/.test(npk)) return 'NPK atau email hanya boleh berisi huruf, angka, dan karakter . _ @ + -';
  if (!passwordValue) return 'Kata sandi wajib diisi.';
  if (passwordValue.length > 128) return 'Kata sandi maksimal 128 karakter.';
  return '';
}

function handleContactAdmin(e) {
  e.preventDefault();
  void import('../../utils/alert').then((m) => m.default.info(
    'Bantuan Akses LMS',
    'Pembuatan akun dan hak akses dikelola terpusat oleh Admin LMS DENSO. Hubungi tim LMS untuk bantuan aktivasi.'
  ));
}

// Portal login screen with remembered NPK persistence and password visibility toggle.
export default function LoginPage({ onLogin }) {
  const [npk, setNpk] = useState(() => {
    try { return localStorage.getItem('dls_admin_remember_npk') || ''; } catch { return ''; }
  });
  const [rememberMe, setRememberMe] = useState(() => {
    try { return Boolean(localStorage.getItem('dls_admin_remember_npk')); } catch { return false; }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'Login - Learning Management System';
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute('href', `${window.location.origin}/login`);
    }
  }, []);

  // Persists NPK in localStorage when "remember me" is checked before delegating auth to parent.
  async function submit(event) {
    event.preventDefault();
    const validationError = validateCredentials(npk, password);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    setBusy(true);
    try {
      try {
        if (rememberMe && npk.trim()) {
          localStorage.setItem('dls_admin_remember_npk', npk.trim());
        } else {
          localStorage.removeItem('dls_admin_remember_npk');
        }
      } catch {}
      await onLogin(npk, password, rememberMe);
    } catch (loginError) {
      const msg = loginError.message || 'NPK/email atau kata sandi salah. Silakan periksa kembali kredensial Anda.';
      setError(msg);
      void import('../../utils/alert').then((m) => m.default.error('Gagal Masuk', msg));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="dls-login-shell min-h-[100dvh] flex flex-col lg:flex-row bg-white dark:bg-[#121212] text-slate-800 dark:text-[#ededed] font-sans antialiased w-full relative">
      <div className="fixed top-4 right-4 z-50">
        <LangSwitcher />
      </div>
      {/* Left desktop branding panel */}
      <div className="hidden lg:flex flex-col w-full lg:flex-1 bg-[#0b0e14] relative overflow-hidden min-h-[600px] lg:min-h-[100dvh]">
        {/* Background Image (Desktop only; WebP + lazy on mobile so mobile saves 86KB) */}
        <img
          src={`${import.meta.env.BASE_URL}assets/img/login/DX_LMS_M_Login.webp`}
          alt=""
          aria-hidden="true"
          width="1280"
          height="960"
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-left z-0 opacity-100"
        />
        {/* Premium Dark Overlay */}
        <div className="absolute inset-0 bg-linear-to-t from-[#0b0e14]/95 from-[20%] via-[#0b0e14]/70 to-[#0b0e14]/10 z-10" />

        {/* Content */}
        <div className="relative z-20 flex flex-col justify-end h-full p-8 md:p-12 lg:p-16 lg:px-20 w-full max-w-2xl mx-auto lg:mx-0 lg:ml-auto xl:ml-0 pb-10 lg:pb-12">
          <div className="mt-auto mb-6">
            {/* Title & Logo (Side by side) */}
            <div className="flex items-center gap-4 mb-6">
              {/* Logo */}
              <img
                src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo-dark.png`}
                alt="Logo DENSO"
                width="64"
                height="64"
                className="size-16 shrink-0 object-contain"
              />
              {/* Title */}
              <p className="font-sans text-2xl lg:text-[28px] font-bold text-white tracking-tight leading-tight">
                Learning Management System
              </p>
            </div>

            {/* Description (Justified) */}
            <p className="text-[14px] lg:text-[15px] text-gray-200 leading-relaxed max-w-[460px] text-justify mb-10">
              Platform pembelajaran digital terintegrasi untuk meningkatkan kompetensi, produktivitas, dan standar kualitas operasional secara berkelanjutan.
            </p>

            {/* Highlights Grid with Dividers */}
            <div className="flex flex-row items-stretch max-w-[460px] gap-0 divide-x divide-white/20">
              <div className="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left pr-4">
                <span className="material-symbol text-[#DC2626] text-[28px] mb-2 drop-shadow-md" aria-hidden="true">
                  menu_book
                </span>
                <span className="text-[11px] lg:text-[12px] font-semibold text-white/90">
                  Learning<br />Path
                </span>
              </div>
              <div className="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left px-4">
                <span className="material-symbol text-[#DC2626] text-[28px] mb-2 drop-shadow-md" aria-hidden="true">
                  assignment_turned_in
                </span>
                <span className="text-[11px] lg:text-[12px] font-semibold text-white/90">
                  Assessment
                </span>
              </div>
              <div className="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left px-4">
                <span className="material-symbol text-[#DC2626] text-[28px] mb-2 drop-shadow-md" aria-hidden="true">
                  insights
                </span>
                <span className="text-[11px] lg:text-[12px] font-semibold text-white/90">
                  Progress<br />Tracking
                </span>
              </div>
              <div className="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left pl-4">
                <span className="material-symbol text-[#DC2626] text-[28px] mb-2 drop-shadow-md" aria-hidden="true">
                  workspace_premium
                </span>
                <span className="text-[11px] lg:text-[12px] font-semibold text-white/90">
                  Certification
                </span>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div>
            <div className="w-12 h-[1px] bg-white/30 mb-4" />
            <p className="text-[11px] lg:text-xs text-gray-300 font-medium">© Learning Management System</p>
          </div>
        </div>
      </div>

      {/* Right login form panel */}
      <div className="dls-login-right-panel relative overflow-hidden flex-1 w-full flex flex-col justify-center items-center px-4 py-10 sm:px-8 lg:p-8 bg-[#0b0e14] lg:bg-white lg:dark:bg-[#121212] transition-colors">
        {/* Mobile Background Image (22KB WebP) + Dark Overlay */}
        <img
          src={`${import.meta.env.BASE_URL}assets/img/login/DX_LMS_M_Login_Mobile.webp`}
          alt=""
          aria-hidden="true"
          width="540"
          height="405"
          fetchPriority="high"
          decoding="async"
          className="lg:hidden absolute inset-0 h-full w-full object-cover object-center z-0"
        />
        <div className="lg:hidden absolute inset-0 bg-linear-to-b from-[#0b0e14]/75 via-[#0b0e14]/80 to-[#0b0e14]/90 z-10" />

        {/* Login card (elevated glass card on mobile, flat on desktop) */}
        <div className="dls-login-card relative z-20 w-full max-w-md flex flex-col items-center rounded-2xl bg-white/80 dark:bg-[#121212]/78 backdrop-blur-md shadow-2xl border border-white/40 dark:border-[#3f3f3f]/60 px-6 py-8 sm:px-8 sm:py-9 lg:max-w-none lg:rounded-none lg:bg-transparent lg:dark:bg-transparent lg:backdrop-blur-none lg:shadow-none lg:border-0 lg:p-0">
          {/* Logo */}
        <div className="text-center mb-8">
          <img
            src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo.png`}
            alt="Logo DENSO"
            width="80"
            height="80"
            className="mx-auto mb-3 size-20 object-contain dark:hidden"
          />
          <img
            src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo-dark.png`}
            alt="Logo DENSO"
            width="80"
            height="80"
            className="mx-auto mb-3 hidden size-20 object-contain dark:block"
          />
          <div className="font-sans text-[11px] font-medium text-slate-500 dark:text-[#8f8f8f] tracking-[0.15em] mt-1">
            LEARNING MANAGEMENT SYSTEM
          </div>
        </div>

        {/* Heading */}
        <div className="text-center mb-8 w-full max-w-md">
          <h1 className="font-sans text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Selamat datang!
          </h1>
          <p className="text-[14px] text-slate-600 dark:text-[#8f8f8f] mt-1">
            Gunakan NPK atau email dan kata sandi akun DENSO Anda
          </p>
        </div>

        {/* Login Form */}
        <form className="w-full max-w-sm space-y-4" onSubmit={submit}>
          {error && (
            <div role="alert" className="flex items-center gap-[12px] rounded-[12px] bg-[#FEE2E2] dark:bg-red-950/40 p-[12px] text-[#EF4444] dark:text-red-400 border border-red-200 dark:border-red-900/50">
              <span className="material-symbol shrink-0 text-[20px]">error</span>
              <span className="text-[13px] font-medium leading-[18px]">{error}</span>
            </div>
          )}

          {/* NPK / Email Input */}
          <div className="w-full">
            <label htmlFor="login-npk" className="block text-[13px] font-semibold text-slate-700 dark:text-[#b8b8b8] mb-1.5">
              NPK atau Email
            </label>
            <div className="relative w-full">
              <span className="material-symbol absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 text-[20px] pointer-events-none">
                person
              </span>
              <input
                id="login-npk"
                type="text"
                required
                maxLength="100"
                autoComplete="username"
                value={npk}
                onChange={event => setNpk(event.target.value)}
                placeholder="Contoh: 123456 atau nama@denso.co.id"
                className="w-full h-[46px] pl-11 pr-4 rounded-[12px] border border-slate-300 dark:border-[#3f3f3f] bg-white dark:bg-[#1a1a1a] text-[14px] text-slate-900 dark:text-[#ededed] placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-[0_1px_3px_rgba(0,0,0,0.08)] outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20 transition"
              />
            </div>
          </div>

          {/* Password Input */}
          <div className="w-full">
            <label htmlFor="login-password" className="block text-[13px] font-semibold text-slate-700 dark:text-[#b8b8b8] mb-1.5">
              Kata Sandi
            </label>
            <div className="relative w-full">
              <span className="material-symbol absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 text-[20px] pointer-events-none">
                lock
              </span>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                maxLength="128"
                autoComplete="current-password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder="Masukkan kata sandi"
                className="w-full h-[46px] pl-11 pr-12 rounded-[12px] border border-slate-300 dark:border-[#3f3f3f] bg-white dark:bg-[#1a1a1a] text-[14px] text-slate-900 dark:text-[#ededed] placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-[0_1px_3px_rgba(0,0,0,0.08)] outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20 transition"
              />
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={() => setShowPassword(val => !val)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex size-8 items-center justify-center text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#242424] rounded-full transition-colors cursor-pointer"
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                aria-pressed={showPassword}
              >
                <span className="material-symbol text-[20px] leading-none">
                  {showPassword ? 'visibility' : 'visibility_off'}
                </span>
              </button>
            </div>
          </div>

          {/* Remember Me */}
          <div className="flex items-center">
            <label
              htmlFor="login-remember"
              className="inline-flex items-center gap-2 cursor-pointer select-none text-[13px] font-medium text-slate-700 dark:text-[#b8b8b8]"
            >
              <input
                id="login-remember"
                type="checkbox"
                checked={rememberMe}
                onChange={event => setRememberMe(event.target.checked)}
                className="size-4 accent-[#DC2626] cursor-pointer rounded"
              />
              <span>Ingat saya</span>
            </label>
          </div>

          {/* Submit Button (FoodDash Pill LG CTA) */}
          <button
            type="submit"
            data-dls-action-ignore="true"
            disabled={busy}
            className="w-full h-[50px] rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-[16px] font-semibold text-white shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.99] disabled:opacity-60 disabled:cursor-wait"
          >
            {busy ? (
              <>
                <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                <span>Memproses...</span>
              </>
            ) : (
              <span>Masuk ke Portal</span>
            )}
          </button>
        </form>

          {/* Footer */}
          <div className="mt-[24px] text-center">
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={handleContactAdmin}
              className="text-[13px] leading-[18px] text-slate-600 dark:text-[#8f8f8f] hover:text-[#DC2626] dark:hover:text-red-400 transition cursor-pointer"
            >
              Belum punya akun? Hubungi Admin LMS untuk pembuatan akses.
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

LoginPage.propTypes = {
  onLogin: PropTypes.func,
};

