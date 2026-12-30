import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';
import { SUITE_ADMIN_USER, SUITE_TEACHER_USER, createFullMockApi } from '../helpers/suiteApiMocks.js';

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

const { state, mock_apiProxy, mockAlert } = {
  state: {
    failUrls: new Set(),
    confirmResult: true,
    notifCallCount: 0,
    reviewerTransferEmailSent: false,
    apiFn: async () => ({}),
  },
  mock_apiProxy: jest.fn((...args) => state.apiFn(...args)),
  mockAlert: {
    success: jest.fn(async () => {}),
    error: jest.fn(async () => {}),
    warning: jest.fn(async () => {}),
    confirm: jest.fn(async () => true),
    prompt: jest.fn(async () => 'Ditolak karena belum memenuhi syarat'),
  },
};
state.apiFn = createFullMockApi(state);

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    api: (...args) => mock_apiProxy(...args),
    resolveCourseThumbnailUrl: (v) => v || '',
    resolveAvatarUrl: (v) => v || '',
    getApiBase: () => 'http://127.0.0.1:3001/api/v1',
    API_BASE: 'http://127.0.0.1:3001/api/v1',
  };
});

jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mockAlert, showAlert: mockAlert }));

const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments.jsx').default;
const ReviewersPage = require('../../src/features/reviewers/DX_LMS_M_Reviewers.jsx').default;
const CertificatesPage = require('../../src/features/certificates/DX_LMS_T_Certificates.jsx').default;

function renderWithUser(ui, user = SUITE_ADMIN_USER, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Outlet context={user} />}>
          <Route path="*" element={ui} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Enrollments, Reviewers, Certificates', () => {
  beforeEach(() => {
    state.failUrls = new Set();
    state.confirmResult = true;
    mockAlert.confirm.mockImplementation(async () => state.confirmResult);
    state.reviewerTransferEmailSent = false;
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

  // covers Enrollments student search and edge cases.
  it('covers Enrollments student search and edge cases', async () => {
    renderWithUser(<EnrollmentsPage />, SUITE_TEACHER_USER);
    await tick();
    const searchInput = document.querySelector(
      'input[placeholder*="NPK"], input[placeholder*="Cari nama"], input[placeholder*="Cari student"]'
    );
    if (searchInput) {
      fireEvent.change(searchInput, { target: { value: 'Dina' } });
      await tick(320);
    }
    cleanup();

    renderWithUser(<EnrollmentsPage />, SUITE_ADMIN_USER);
    await screen.findByText('Dina Rahmawati');

    state.confirmResult = false;
    fireEvent.click(screen.getByRole('button', { name: /Setujui Semua/i }));
    await tick();
    state.confirmResult = true;
    fireEvent.click(screen.getByRole('button', { name: /Setujui Semua/i }));
    await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());

    const courseSel = document.getElementById('bulk-course-select');
    const bulkForm = courseSel.closest('form');
    fireEvent.change(courseSel, { target: { value: 'DX-01' } });
    await tick();
    fireEvent.click(screen.getByRole('button', { name: /Specific/i }));
    fireEvent.submit(bulkForm);
    await waitFor(() => expect(mockAlert.warning).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: /All \(Semua Student\)/i }));
    fireEvent.submit(bulkForm);
    await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());

    fireEvent.click(screen.getByText('Dina Rahmawati').closest('tr'));
    await tick();
    const rejectBtn = screen.getAllByRole('button').find((b) => /^Tolak$/i.test((b.textContent || '').trim()));
    if (rejectBtn) fireEvent.click(rejectBtn);
    await tick();
  });

  // covers Reviewers hard delete, bulk delete success, and edge cases.
  it('covers Reviewers hard delete, bulk delete success, and edge cases', async () => {
    state.reviewerTransferEmailSent = false;
    renderWithUser(<ReviewersPage />, SUITE_ADMIN_USER);
    await screen.findByText('Rini Reviewer');

    fireEvent.click(screen.getByRole('button', { name: /Hapus Rini Reviewer/i }));
    await tick();
    const sel = document.querySelector('select[name="targetReviewerNpk"]');
    if (sel) {
      fireEvent.change(sel, { target: { value: '200002' } });
      fireEvent.submit(sel.closest('form'));
      await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());
    }

    fireEvent.click(screen.getByRole('button', { name: /Hapus Andi Reviewer/i }));
    await tick();

    cleanup();
    renderWithUser(<CertificatesPage />, SUITE_ADMIN_USER);
    const sendIconBtn = await screen.findByRole('button', { name: /Kirim sertifikat untuk Dina Rahmawati/i });
    fireEvent.click(sendIconBtn);
    await tick();
    const certForm = document.getElementById('cert-send-form');
    const titleIn = certForm?.querySelector('input[placeholder*="Contoh:"]');
    if (titleIn) {
      fireEvent.change(titleIn, { target: { value: 'ab' } });
      fireEvent.submit(certForm);
      await tick();
      fireEvent.change(titleIn, { target: { value: 'Sertifikat LOTO' } });
      fireEvent.submit(certForm);
      await tick();
      const fIn = certForm.querySelector('input[type="file"]');
      if (fIn) {
        fireEvent.change(fIn, { target: { files: [new File(['%PDF'], 'cert.pdf', { type: 'application/pdf' })] } });
        await tick();
        fireEvent.submit(certForm);
        await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());
      }
    }
  });
});
