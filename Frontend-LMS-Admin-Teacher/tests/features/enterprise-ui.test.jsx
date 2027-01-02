import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import * as clientModule from '../../src/api/client';
import { I18nProvider } from '../../src/context/i18n';
import LoginPage from '../../src/features/auth/DX_LMS_M_Auth_Login';
import CertificateVerifyPage from '../../src/features/certificates/DX_LMS_T_Certificate_Verify';
import SecurityControlsCard from '../../src/components/profile-modal/SecurityControlsCard';
import * as sentryModule from '../../src/services/sentry';
import showAlert from '../../src/utils/alert';

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
    confirm: jest.fn(async () => true),
  },
}));

const originalFetch = global.fetch;

describe('Frontend Enterprise Security, Verify & Video Features', () => {
  beforeEach(() => {
    Object.values(showAlert).forEach((fn) => fn.mockClear?.());
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('api/client transparently refreshes access token on 401 and retries original request', async () => {
    let callIdx = 0;
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/auth/refresh')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ refreshed: true, token: 'new-short-token' }),
        };
      }
      callIdx += 1;
      if (callIdx === 1) {
        return {
          ok: false,
          status: 401,
          headers: { get: () => 'application/json' },
          json: async () => ({ error: { message: 'Expired' } }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ user: { sub: 'ADM01', role: 'admin' } }),
      };
    });

    const res = await clientModule.api('/auth/me');
    expect(res.user.sub).toBe('ADM01');
    expect(callIdx).toBe(2);
  });

  it('DX_LMS_M_Auth_Login renders 6-digit Email OTP challenge when MFA is required', async () => {
    const onLogin = jest.fn(async () => ({
      requiresTwoFactor: true,
      pendingToken: 'pending.jwt',
      maskedEmail: 'ad***@denso.co.id',
      cooldownSeconds: 60,
    }));
    const onMfaVerified = jest.fn();

    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ token: 'tok', user: { sub: 'ADM01', role: 'admin' } }),
    }));

    render(
      <MemoryRouter>
        <I18nProvider>
          <LoginPage onLogin={onLogin} onMfaVerified={onMfaVerified} />
        </I18nProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/NPK atau Email/i), { target: { value: 'ADM01' } });
    fireEvent.change(screen.getByLabelText(/Kata Sandi/i), { target: { value: 'Password123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Masuk/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Kode Verifikasi OTP Email/i)).toBeTruthy();
    });

    const otpInput = screen.getByPlaceholderText('000000');
    fireEvent.change(otpInput, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /Verifikasi & Masuk/i }));

    await waitFor(() => {
      expect(onMfaVerified).toHaveBeenCalled();
    });
  });

  it('CertificateVerifyPage queries public verify API and renders valid status details', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        valid: true,
        expired: false,
        status: 'valid',
        certificate: {
          title: 'Sertifikat Safety Line',
          certificate_no: 'CERT-2026-01',
          recipient_name: 'Siti Aminah',
          recipient_npk_masked: '11**22',
          course_title: 'Keselamatan Kerja Lanjut',
          course_code: 'DX-K3L',
          issued_at: '2026-01-10T00:00:00.000Z',
          expires_at: null,
        },
      }),
    }));

    render(
      <MemoryRouter initialEntries={['/verify/DLS-12345678']}>
        <Routes>
          <Route path="/verify/:code" element={<CertificateVerifyPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Sertifikat Asli & Terverifikasi/i)).toBeTruthy();
      expect(screen.getByText('Siti Aminah')).toBeTruthy();
      expect(screen.getByText(/CERT-2026-01/)).toBeTruthy();
    });
  });

  it('sentry helpers parse DSN and capture errors safely', () => {
    expect(sentryModule.parseFrontendDsn('')).toBeNull();
    window.__DLS_SENTRY_DSN__ = 'https://key123@sentry.local/9';
    global.fetch = jest.fn(async () => ({ ok: true }));
    expect(sentryModule.parseFrontendDsn().envelopeUrl).toBe('https://sentry.local/api/9/envelope/');
    expect(sentryModule.captureFrontendException(new Error('UI boom'), { view: 'test' })).toBe(true);
    expect(sentryModule.installFrontendSentryHandlers()).toBe(true);
    delete window.__DLS_SENTRY_DSN__;
    delete window.__dlsSentryInstalled;
  });

  it('SecurityControlsCard enables Email OTP 2FA and triggers logout-all', async () => {
    global.fetch = jest.fn(async (url) => {
      if (String(url).includes('/auth/2fa/status')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ enabled: false, method: 'none', maskedEmail: 'ad**@denso.co.id' }),
        };
      }
      if (String(url).includes('/auth/2fa/enable-request')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ message: 'OTP dikirim' }),
        };
      }
      if (String(url).includes('/auth/2fa/enable-confirm')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ message: '2FA aktif' }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ message: 'Semua sesi dicabut' }),
      };
    });

    render(<SecurityControlsCard currentPassword="Secret123" />);

    const enableBtn = await screen.findByRole('button', { name: /Aktifkan/i });
    fireEvent.click(enableBtn);

    const otpField = await screen.findByPlaceholderText('6 digit OTP');
    fireEvent.change(otpField, { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /Konfirmasi/i }));

    await screen.findByRole('button', { name: 'Nonaktifkan' });
    fireEvent.click(screen.getByRole('button', { name: /Keluar Semua/i }));
    await waitFor(() => expect(showAlert.confirm).toHaveBeenCalled());
  });
});
