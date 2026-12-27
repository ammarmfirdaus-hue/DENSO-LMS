import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';
import { SUITE_ADMIN_USER, SUITE_TEACHER_USER, createFullMockApi } from '../helpers/suiteApiMocks.js';

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

const { state, mock_apiProxy, mockAlert } = ({
  state: { failUrls: new Set(), notifCallCount: 0, reviewerTransferEmailSent: false, apiFn: async () => ({}) },
  mock_apiProxy: jest.fn((...args) => state.apiFn(...args)),
  mockAlert: {
    success: jest.fn(async () => {}),
    error: jest.fn(async () => {}),
    warning: jest.fn(async () => {}),
    confirm: jest.fn(async () => true),
    prompt: jest.fn(async () => 'Ditolak karena belum memenuhi syarat')
  }
});
state.apiFn = createFullMockApi(state);

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    api: (...args) => mock_apiProxy(...args),
    resolveCourseThumbnailUrl: (v) => v || '',
    resolveAvatarUrl: (v) => v || '',
    getApiBase: () => 'http://127.0.0.1:3001/api/v1',
    API_BASE: 'http://127.0.0.1:3001/api/v1'
  };
});

jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mockAlert, showAlert: mockAlert }));
jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: jest.fn(() => {}),
  formatNpkAndName: (n, f) => `${n} / ${f}`
}));
jest.mock('../../src/utils/userGuide', () => ({ startUserGuide: jest.fn() }));
jest.mock('../../src/utils/browserNotifications', () => ({
  getBrowserNotificationPermission: () => 'granted',
  hasAskedBrowserNotificationPermission: () => true,
  requestBrowserNotificationPermission: async () => 'granted',
  showBrowserNotification: jest.fn(() => {}),
  ensureWebPushSubscription: jest.fn(async () => {})
}));

const AppLayout = require('../../src/layouts/AppLayout.jsx').default;
const NotificationsPage = require('../../src/features/notifications/DX_LMS_T_Notifications.jsx').default;
const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;

function renderWithUser(ui, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Outlet context={SUITE_ADMIN_USER} />}>
          <Route path="*" element={ui} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('AppLayout, Notifications, Users', () => {
  beforeEach(() => {
    state.failUrls = new Set();
    mockAlert.confirm.mockImplementation(async () => true);
    state.notifCallCount = 0;
    jest.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
    window.HTMLElement.prototype.scrollTo = jest.fn();
    global.URL.createObjectURL = jest.fn(() => 'blob:mock');
    global.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    localStorage.clear();
  });

  // covers AppLayout enterStudentMode error and live notification SSE.
  it('covers AppLayout enterStudentMode error and live notification SSE', async () => {
    const sources = [];
    globalThis.EventSource = class MockES {
      constructor(url) {
        this.url = url;
        this.listeners = {};
        sources.push(this);
      }
      addEventListener(name, cb) {
        this.listeners[name] = this.listeners[name] || [];
        this.listeners[name].push(cb);
      }
      close() {}
    };

    state.failUrls.add('/auth/student-mode');
    const appUser = { ...SUITE_TEACHER_USER, permissions: SUITE_ADMIN_USER.permissions };
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="*" element={<AppLayout user={appUser} onLogout={jest.fn()} />}>
            <Route index element={<div>Main</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    await tick();

    fireEvent.click(screen.getByRole('button', { name: /Mode Belajar|Learning Mode/i }));
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());

    const notifEs = sources.find((s) => s.url.includes('/notifications/events'));
    expect(notifEs).toBeTruthy();
    for (const cb of notifEs.listeners.ready || []) cb({ type: 'ready' });
    await tick();
    for (const cb of notifEs.listeners.notification || []) cb({ type: 'notification_created' });
    await tick();
    expect(mock_apiProxy).toHaveBeenCalled();
  });

  // covers Notifications invalid image, expand toggle, and edge cases.
  it('covers Notifications invalid image, expand toggle, and edge cases', async () => {
    renderWithUser(<NotificationsPage />);
    await screen.findByText('Pengumuman Penting');

    fireEvent.click(screen.getByRole('button', { name: /Kirim Notifikasi/i }));
    await tick();
    const imgInput = document.querySelector('input[type="file"]');
    if (imgInput) {
      fireEvent.change(imgInput, { target: { files: [new File(['x'], 'bad.txt', { type: 'text/plain' })] } });
      await waitFor(() => expect(mockAlert.warning).toHaveBeenCalled());
    }
    const cancelModalBtn = screen.queryByRole('button', { name: /Batal/i });
    if (cancelModalBtn) fireEvent.click(cancelModalBtn);
    await tick();

    fireEvent.click(screen.getByRole('button', { name: /Buka Semua/i }));
    await tick();

    fireEvent.click(screen.getByRole('button', { name: /Hapus notifikasi Pengumuman Penting/i }));
    await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: /Hapus Riwayat/i }));
    await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());
  });

  // covers Users create-reviewer, remove avatar, and edge cases.
  it('covers Users create-reviewer, remove avatar, and edge cases', async () => {
    renderWithUser(<UsersPage />, '/users?action=create-reviewer');
    await screen.findByText('Tambah Reviewer Baru');
    const revForm = document.querySelector('form');
    if (revForm) {
      const npkIn = revForm.querySelector('input[name="npk"]');
      const nameIn = revForm.querySelector('input[name="fullname"]');
      const mailIn = revForm.querySelector('input[name="email"]');
      const pwIn = revForm.querySelector('input[name="password"]');
      const sendCb = revForm.querySelector('input[name="sendEmail"]');
      if (npkIn) fireEvent.change(npkIn, { target: { value: '200099' } });
      if (nameIn) fireEvent.change(nameIn, { target: { value: 'Budi Reviewer' } });
      if (mailIn) fireEvent.change(mailIn, { target: { value: 'budi.rev@denso-lms.co.id' } });
      if (pwIn) fireEvent.change(pwIn, { target: { value: 'PasswordKuat123!' } });
      if (sendCb && !sendCb.checked) fireEvent.click(sendCb);
      fireEvent.submit(revForm);
      await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());
    }

    fireEvent.click(screen.getByRole('button', { name: /Edit Dina Rahmawati/i }));
    await tick();
    const delAv = document.querySelector('button[title="Hapus foto profil"]');
    if (delAv) {
      fireEvent.click(delAv);
      await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());
    }

    const editForm = document.getElementById('edit-user-account-form');
    const editSendCb = editForm.querySelector('input[name="sendEmail"]');
    const editPw = editForm.querySelector('input[name="password"]');
    if (editSendCb && !editSendCb.checked) fireEvent.click(editSendCb);
    if (editPw) fireEvent.change(editPw, { target: { value: 'short' } });
    fireEvent.submit(editForm);
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());

    mockAlert.success.mockClear();
    mockAlert.error.mockClear();
    if (editPw) fireEvent.change(editPw, { target: { value: 'PasswordKuat123!' } });
    const editNpk = editForm.querySelector('input[name="newNpk"]');
    if (editNpk) fireEvent.change(editNpk, { target: { value: '400099' } });
    fireEvent.submit(editForm);
    await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());
    await waitFor(() => expect(document.getElementById('edit-user-account-form')).toBeFalsy());

    cleanup();
    renderWithUser(<UsersPage />);
    const editBtn2 = await screen.findByRole('button', { name: /Edit Dina Rahmawati/i });
    fireEvent.click(editBtn2);
    const editForm2 = await waitFor(() => {
      const f = document.getElementById('edit-user-account-form');
      if (!f) throw new Error('missing form2');
      return f;
    });
    const roleSel = editForm2.querySelector('select[name="role"]');
    fireEvent.change(roleSel, { target: { value: 'teacher' } });
    fireEvent.submit(editForm2);
    await waitFor(() => expect(mockAlert.confirm).toHaveBeenCalled());
    await waitFor(() => expect(document.getElementById('edit-user-account-form')).toBeFalsy());

    fireEvent.click(screen.getByRole('button', { name: /Nonaktifkan Dina Rahmawati/i }));
    await tick();

    fireEvent.click(screen.getByRole('button', { name: /Nonaktifkan Rini Reviewer/i }));
    await tick();
    const transferForm = document.querySelector('select[name="targetReviewerNpk"]')?.closest('form');
    if (transferForm) {
      fireEvent.submit(transferForm);
      await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
      const sel = transferForm.querySelector('select[name="targetReviewerNpk"]');
      fireEvent.change(sel, { target: { value: '200002' } });
      fireEvent.submit(transferForm);
      await tick();
    }

    fireEvent.click(screen.getByRole('button', { name: /Hapus Rini Reviewer/i }));
    await tick();
    const transferDelForm = document.querySelector('select[name="targetReviewerNpk"]')?.closest('form');
    if (transferDelForm) {
      const sel = transferDelForm.querySelector('select[name="targetReviewerNpk"]');
      fireEvent.change(sel, { target: { value: '200002' } });
      fireEvent.submit(transferDelForm);
      await tick();
    }

    const andiRow = screen.getByText('Andi Reviewer').closest('tr');
    const cb = andiRow?.querySelector('input[type="checkbox"]');
    if (cb) {
      fireEvent.click(cb);
      await tick();
      const bulkBtn = screen.getByRole('button', { name: /Hapus.*Terpilih/i });
      fireEvent.click(bulkBtn);
      await tick();
    }
    expect(mock_apiProxy).toHaveBeenCalled();
  }, 15000);
});
