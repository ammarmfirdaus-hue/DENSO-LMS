import { useEffect, useLayoutEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';
import { api } from '../../api/client';
import { applyTheme, getInitialTheme } from '../../utils/theme';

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
  void import('../../utils/alert').then((m) =>
    m.default.info(
      'Bantuan Akses LMS',
      'Pembuatan akun dan hak akses dikelola terpusat oleh Admin LMS DENSO. Hubungi tim LMS untuk bantuan aktivasi.'
    )
  );
}

// Portal login screen with remembered NPK persistence and password visibility toggle.
export default function LoginPage({ onLogin, onMfaVerified }) {
  const [npk, setNpk] = useState(() => {
    try {
      return localStorage.getItem('dls_admin_remember_npk') || '';
    } catch {
      return '';
    }
  });
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(localStorage.getItem('dls_admin_remember_npk'));
    } catch {
      return false;
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mfaChallenge, setMfaChallenge] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const t = window.setTimeout(() => setResendCooldown((v) => Math.max(0, v - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark');
    root.classList.add('light');
    root.dataset.theme = 'light';
    root.style.colorScheme = 'light';
    root.dataset.noI18n = 'true';
    root.setAttribute('lang', 'id');
    return () => {
      delete root.dataset.noI18n;
      let savedLang = 'id';
      try {
        if (String(localStorage.getItem('dls_lang') || '').toLowerCase() === 'en') savedLang = 'en';
      } catch {
        /* ignore */
      }
      root.setAttribute('lang', savedLang);
      // Restore saved theme preference when leaving the login screen into the portal.
      window.setTimeout(() => applyTheme(getInitialTheme(), false), 0);
    };
  }, []);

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
      const res = await onLogin(npk, password, rememberMe);
      if (res?.requiresTwoFactor) {
        setMfaChallenge(res);
        setOtpCode('');
        setResendCooldown(Number(res.cooldownSeconds || 60));
      }
    } catch (loginError) {
      const msg = loginError.message || 'NPK/email atau kata sandi salah. Silakan periksa kembali kredensial Anda.';
      setError(msg);
      void import('../../utils/alert').then((m) => m.default.error('Gagal Masuk', msg));
    } finally {
      setBusy(false);
    }
  }

  async function submitOtpVerify(event) {
    event.preventDefault();
    const clean = otpCode.replaceAll(/\D+/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(clean)) {
      setError('Masukkan 6 digit angka kode OTP.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await api('/auth/2fa/verify', {
        method: 'POST',
        body: JSON.stringify({ pendingToken: mfaChallenge.pendingToken, code: clean }),
      });
      await onMfaVerified?.(res.user);
    } catch (otpError) {
      setError(otpError.message || 'Kode OTP tidak valid.');
    } finally {
      setBusy(false);
    }
  }

  async function resendOtp() {
    if (!mfaChallenge?.pendingToken || resendCooldown > 0) return;
    setError('');
    setBusy(true);
    try {
      const res = await api('/auth/2fa/resend', {
        method: 'POST',
        body: JSON.stringify({ pendingToken: mfaChallenge.pendingToken }),
      });
      setResendCooldown(Number(res.cooldownSeconds || 60));
    } catch (err) {
      setError(err.message || 'Gagal mengirim ulang OTP.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      data-no-i18n="true"
      className="dls-login-shell min-h-[100dvh] flex flex-col lg:flex-row bg-white text-slate-800 font-sans antialiased w-full relative"
    >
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
              Platform pembelajaran digital terintegrasi untuk meningkatkan kompetensi, produktivitas, dan standar
              kualitas operasional secara berkelanjutan.
            </p>

            {/* Highlights Grid with Dividers */}
            <div className="flex flex-row items-stretch max-w-[460px] gap-0 divide-x divide-white/20">
              <div className="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left pr-4">
                <span className="material-symbol text-[#DC2626] text-[28px] mb-2 drop-shadow-md" aria-hidden="true">
                  menu_book
                </span>
                <span className="text-[11px] lg:text-[12px] font-semibold text-white/90">
                  Learning
                  <br />
                  Path
                </span>
              </div>
              <div className="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left px-4">
                <span className="material-symbol text-[#DC2626] text-[28px] mb-2 drop-shadow-md" aria-hidden="true">
                  assignment_turned_in
                </span>
                <span className="text-[11px] lg:text-[12px] font-semibold text-white/90">Assessment</span>
              </div>
              <div className="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left px-4">
                <span className="material-symbol text-[#DC2626] text-[28px] mb-2 drop-shadow-md" aria-hidden="true">
                  insights
                </span>
                <span className="text-[11px] lg:text-[12px] font-semibold text-white/90">
                  Progress
                  <br />
                  Tracking
                </span>
              </div>
              <div className="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left pl-4">
                <span className="material-symbol text-[#DC2626] text-[28px] mb-2 drop-shadow-md" aria-hidden="true">
                  workspace_premium
                </span>
                <span className="text-[11px] lg:text-[12px] font-semibold text-white/90">Certification</span>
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
      <div className="dls-login-right-panel relative overflow-hidden flex-1 w-full flex flex-col justify-center items-center px-4 py-10 sm:px-8 lg:p-8 bg-[#0b0e14] lg:bg-white transition-colors">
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
        <div className="dls-login-card relative z-20 w-full max-w-md flex flex-col items-center rounded-2xl bg-white/85 backdrop-blur-md shadow-2xl border border-white/50 px-6 py-8 sm:px-8 sm:py-9 lg:max-w-none lg:rounded-none lg:bg-transparent lg:backdrop-blur-none lg:shadow-none lg:border-0 lg:p-0">
          {/* Logo */}
          <div className="text-center mb-8">
            <img
              src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo.png`}
              alt="Logo DENSO"
              width="80"
              height="80"
              className="mx-auto mb-3 size-20 object-contain"
            />
            <div className="font-sans text-[11px] font-medium text-slate-500 tracking-[0.15em] mt-1">
              LEARNING MANAGEMENT SYSTEM
            </div>
          </div>

          {/* Heading */}
          <div className="text-center mb-8 w-full max-w-md">
            <h1 className="font-sans text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Selamat datang!</h1>
            <p className="text-[14px] text-slate-600 mt-1">Gunakan NPK atau email dan kata sandi akun DENSO Anda</p>
          </div>

          {/* Login or 2FA OTP Form */}
          {mfaChallenge ? (
            <form className="w-full max-w-sm space-y-4" onSubmit={submitOtpVerify}>
              {error && (
                <div
                  role="alert"
                  className="flex items-center gap-[12px] rounded-[12px] bg-[#FEE2E2] p-[12px] text-[#EF4444] border border-red-200"
                >
                  <span className="material-symbol shrink-0 text-[20px]">error</span>
                  <span className="text-[13px] font-medium leading-[18px]">{error}</span>
                </div>
              )}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center text-xs text-slate-600">
                Kode OTP 6 digit dikirim ke <strong>{mfaChallenge.maskedEmail}</strong>
              </div>
              <div>
                <label htmlFor="login-mfa-otp" className="block text-[13px] font-semibold text-slate-700 mb-1.5">
                  Kode Verifikasi OTP Email
                </label>
                <input
                  id="login-mfa-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength="6"
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replaceAll(/\D+/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full h-[48px] rounded-[12px] border border-slate-300 bg-white text-center text-2xl font-bold tracking-[0.35em] text-slate-900 outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20"
                />
              </div>
              <button
                type="submit"
                data-dls-action-ignore="true"
                data-dls-spin-managed="true"
                disabled={busy}
                aria-busy={busy || undefined}
                className="relative w-full h-[50px] rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-[15px] font-semibold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <span className={busy ? 'opacity-0 invisible' : ''}>Verifikasi &amp; Masuk</span>
                {busy && (
                  <span className="dls-btn-spinner-wrap" aria-hidden="true">
                    <Loader2 className="size-5 animate-spin" />
                  </span>
                )}
              </button>
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={busy || resendCooldown > 0}
                  onClick={resendOtp}
                  className="text-xs font-semibold text-[#DC2626] disabled:text-slate-400 cursor-pointer"
                >
                  {resendCooldown > 0 ? `Kirim Ulang (${resendCooldown}s)` : 'Kirim Ulang OTP'}
                </button>
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => {
                    setMfaChallenge(null);
                    setError('');
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Kembali ke Login
                </button>
              </div>
            </form>
          ) : (
            <form className="w-full max-w-sm space-y-4" onSubmit={submit}>
              {error && (
                <div
                  role="alert"
                  className="flex items-center gap-[12px] rounded-[12px] bg-[#FEE2E2] p-[12px] text-[#EF4444] border border-red-200"
                >
                  <span className="material-symbol shrink-0 text-[20px]">error</span>
                  <span className="text-[13px] font-medium leading-[18px]">{error}</span>
                </div>
              )}

              {/* NPK / Email Input */}
              <div className="w-full">
                <label htmlFor="login-npk" className="block text-[13px] font-semibold text-slate-700 mb-1.5">
                  NPK atau Email
                </label>
                <div className="relative w-full">
                  <span className="material-symbol absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[20px] pointer-events-none">
                    person
                  </span>
                  <input
                    id="login-npk"
                    type="text"
                    required
                    maxLength="100"
                    autoComplete="username"
                    value={npk}
                    onChange={(event) => setNpk(event.target.value)}
                    placeholder="Contoh: 123456 atau nama@denso.co.id"
                    className="w-full h-[46px] pl-11 pr-4 rounded-[12px] border border-slate-300 bg-white text-[14px] text-slate-900 placeholder:text-slate-400 shadow-[0_1px_3px_rgba(0,0,0,0.08)] outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20 transition"
                  />
                </div>
              </div>

              {/* Password Input */}
              <div className="w-full">
                <label htmlFor="login-password" className="block text-[13px] font-semibold text-slate-700 mb-1.5">
                  Kata Sandi
                </label>
                <div className="relative w-full">
                  <span className="material-symbol absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[20px] pointer-events-none">
                    lock
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    maxLength="128"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full h-[46px] pl-11 pr-12 rounded-[12px] border border-slate-300 bg-white text-[14px] text-slate-900 placeholder:text-slate-400 shadow-[0_1px_3px_rgba(0,0,0,0.08)] outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20 transition"
                  />
                  <button
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setShowPassword((val) => !val)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex size-8 items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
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
                  className="inline-flex items-center gap-2 cursor-pointer select-none text-[13px] font-medium text-slate-700"
                >
                  <input
                    id="login-remember"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                    className="size-4 accent-[#DC2626] cursor-pointer rounded"
                  />
                  <span>Ingat saya</span>
                </label>
              </div>

              {/* Submit Button (FoodDash Pill LG CTA) */}
              <button
                type="submit"
                data-dls-action-ignore="true"
                data-dls-spin-managed="true"
                disabled={busy}
                aria-busy={busy || undefined}
                className="relative w-full h-[50px] rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-[16px] font-semibold text-white shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.99] disabled:opacity-60 disabled:cursor-wait"
              >
                <span className={busy ? 'opacity-0 invisible' : ''}>Masuk ke Portal</span>
                {busy && (
                  <span className="dls-btn-spinner-wrap" aria-hidden="true">
                    <Loader2 className="size-5 animate-spin" />
                  </span>
                )}
              </button>
            </form>
          )}

          {/* Footer */}
          <div className="mt-[24px] text-center">
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={handleContactAdmin}
              className="text-[13px] leading-[18px] text-slate-600 hover:text-[#DC2626] transition cursor-pointer"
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
  onMfaVerified: PropTypes.func,
};
