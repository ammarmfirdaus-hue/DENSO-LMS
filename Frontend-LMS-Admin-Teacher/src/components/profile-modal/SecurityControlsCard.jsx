import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Loader2, LogOut, MailCheck, ShieldCheck } from 'lucide-react';
import { api } from '../../api/client';
import showAlert from '../../utils/alert';

// Manages Staff Email OTP 2FA status and global session revocation ("Logout all devices").
export default function SecurityControlsCard({ currentPassword }) {
  const [mfaStatus, setMfaStatus] = useState(null);
  const [pendingSetup, setPendingSetup] = useState(false);
  const [setupOtp, setSetupOtp] = useState('');
  const [busyAction, setBusyAction] = useState('');

  useEffect(() => {
    let active = true;
    api('/auth/2fa/status')
      .then((res) => {
        if (active) setMfaStatus(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function requestEnableOtp() {
    setBusyAction('enable-req');
    try {
      const res = await api('/auth/2fa/enable-request', { method: 'POST', body: '{}' });
      setPendingSetup(true);
      setSetupOtp('');
      void showAlert.success('OTP Verifikasi Dikirim', res.message);
    } catch (err) {
      void showAlert.error('Gagal Mengirim OTP', err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function confirmEnableOtp() {
    const clean = setupOtp.replaceAll(/\D+/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(clean)) {
      void showAlert.warning('OTP Tidak Valid', 'Masukkan 6 digit angka OTP dari email.');
      return;
    }
    setBusyAction('enable-confirm');
    try {
      const res = await api('/auth/2fa/enable-confirm', { method: 'POST', body: JSON.stringify({ code: clean }) });
      setMfaStatus((prev) => ({ ...prev, enabled: true, method: 'email_otp' }));
      setPendingSetup(false);
      setSetupOtp('');
      void showAlert.success('2FA Aktif', res.message);
    } catch (err) {
      void showAlert.error('Verifikasi Gagal', err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function disableMfa() {
    if (!currentPassword) {
      void showAlert.warning(
        'Kata Sandi Diperlukan',
        'Isi kolom "Kata Sandi Saat Ini" di atas untuk menonaktifkan 2FA.'
      );
      return;
    }
    setBusyAction('disable');
    try {
      const res = await api('/auth/2fa/disable', { method: 'POST', body: JSON.stringify({ currentPassword }) });
      setMfaStatus((prev) => ({ ...prev, enabled: false, method: 'none' }));
      void showAlert.success('2FA Dinonaktifkan', res.message);
    } catch (err) {
      void showAlert.error('Gagal Menonaktifkan 2FA', err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function logoutAllDevices() {
    const ok = await showAlert.confirm({
      title: 'Keluar dari Semua Perangkat?',
      text: 'Seluruh sesi masuk dan refresh token di perangkat lain akan segera dicabut.',
      confirmText: 'Ya, Keluarkan Semua',
      cancelText: 'Batal',
      danger: true,
    });
    if (!ok) return;
    setBusyAction('logout-all');
    try {
      await api('/auth/logout-all', { method: 'POST', body: '{}' });
      window.dispatchEvent(
        new CustomEvent('dls_session_expired', {
          detail: { status: 401, message: 'Semua sesi perangkat telah dicabut.' },
        })
      );
    } catch (err) {
      void showAlert.error('Gagal Mencabut Sesi', err.message);
    } finally {
      setBusyAction('');
    }
  }

  return (
    <div className="mt-5 space-y-3 border-t border-[#E6E8EC] pt-4 dark:border-[#2e2e2e]">
      <div className="rounded-[8px] border border-[#E6E8EC] bg-[#FAFBFD] p-3.5 dark:border-[#333333] dark:bg-[#202020]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#22262A] dark:text-white">
              <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
              <span>Verifikasi 2FA (OTP Email)</span>
            </p>
            <p className="mt-0.5 text-[11.5px] text-[#6B7280] dark:text-[#8f8f8f]">
              {mfaStatus?.enabled
                ? `Aktif via ${mfaStatus.maskedEmail || 'Email'}`
                : 'Tambahkan lapisan OTP Email saat login.'}
            </p>
          </div>
          {mfaStatus &&
            (mfaStatus.enabled ? (
              <button
                type="button"
                data-dls-action-ignore="true"
                data-dls-spin-managed="true"
                disabled={Boolean(busyAction)}
                aria-busy={busyAction === 'disable' || undefined}
                onClick={disableMfa}
                className="relative inline-flex h-8 shrink-0 cursor-pointer items-center rounded-md border border-red-200 px-2.5 text-[11.5px] font-semibold text-primary hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:hover:bg-red-950/30"
              >
                <span className={busyAction === 'disable' ? 'opacity-0 invisible' : ''}>Nonaktifkan</span>
                {busyAction === 'disable' && (
                  <span className="dls-btn-spinner-wrap" aria-hidden="true">
                    <Loader2 className="size-3.5 animate-spin" />
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                data-dls-action-ignore="true"
                data-dls-spin-managed="true"
                disabled={Boolean(busyAction)}
                aria-busy={busyAction === 'enable-req' || undefined}
                onClick={requestEnableOtp}
                className="relative inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-primary px-2.5 text-[11.5px] font-semibold text-white hover:bg-primary-container disabled:opacity-50"
              >
                <span
                  className={
                    busyAction === 'enable-req'
                      ? 'opacity-0 invisible inline-flex items-center gap-1'
                      : 'inline-flex items-center gap-1'
                  }
                >
                  <MailCheck className="size-3.5" aria-hidden="true" /> Aktifkan
                </span>
                {busyAction === 'enable-req' && (
                  <span className="dls-btn-spinner-wrap" aria-hidden="true">
                    <Loader2 className="size-3.5 animate-spin" />
                  </span>
                )}
              </button>
            ))}
        </div>
        {pendingSetup && (
          <div className="mt-2.5 flex items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={setupOtp}
              onChange={(e) => setSetupOtp(e.target.value.replaceAll(/\D+/g, '').slice(0, 6))}
              placeholder="6 digit OTP"
              aria-label="Kode OTP aktivasi 2FA"
              className="h-8 flex-1 rounded-md border border-[#E6E8EC] bg-white px-2.5 text-center text-xs font-bold tracking-[0.25em] dark:border-[#3f3f3f] dark:bg-[#141414]"
            />
            <button
              type="button"
              data-dls-action-ignore="true"
              data-dls-spin-managed="true"
              disabled={Boolean(busyAction)}
              aria-busy={busyAction === 'enable-confirm' || undefined}
              onClick={confirmEnableOtp}
              className="relative inline-flex h-8 cursor-pointer items-center rounded-md bg-emerald-600 px-3 text-[11.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <span className={busyAction === 'enable-confirm' ? 'opacity-0 invisible' : ''}>Konfirmasi</span>
              {busyAction === 'enable-confirm' && (
                <span className="dls-btn-spinner-wrap" aria-hidden="true">
                  <Loader2 className="size-3.5 animate-spin" />
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[#E6E8EC] bg-[#FAFBFD] p-3.5 dark:border-[#333333] dark:bg-[#202020]">
        <div>
          <p className="text-[13px] font-semibold text-[#22262A] dark:text-white">Cabut Semua Sesi Aktif</p>
          <p className="text-[11.5px] text-[#6B7280] dark:text-[#8f8f8f]">
            Keluarkan seluruh perangkat &amp; putar kunci sesi Anda.
          </p>
        </div>
        <button
          type="button"
          data-dls-action-ignore="true"
          data-dls-spin-managed="true"
          disabled={Boolean(busyAction)}
          aria-busy={busyAction === 'logout-all' || undefined}
          onClick={logoutAllDevices}
          className="relative inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-red-200 px-3 text-[11.5px] font-semibold text-primary hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:hover:bg-red-950/30"
        >
          <span
            className={
              busyAction === 'logout-all'
                ? 'opacity-0 invisible inline-flex items-center gap-1'
                : 'inline-flex items-center gap-1'
            }
          >
            <LogOut className="size-3.5" aria-hidden="true" /> Keluar Semua
          </span>
          {busyAction === 'logout-all' && (
            <span className="dls-btn-spinner-wrap" aria-hidden="true">
              <Loader2 className="size-3.5 animate-spin" />
            </span>
          )}
        </button>
      </div>
    </div>
  );
}

SecurityControlsCard.propTypes = {
  currentPassword: PropTypes.string,
};
