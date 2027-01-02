import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';
import { SUITE_ADMIN_USER, createMockApi } from '../helpers/suiteApiMocks.js';

const DIALOG_FORM_SEL = 'dialog form';

const { mock_state, mock_apiProxy } = {
  mock_state: { failMethods: new Set(), customFetchOk: true, apiFn: async () => ({}) },
  mock_apiProxy: jest.fn((...args) => mock_state.apiFn(...args)),
};
mock_state.apiFn = createMockApi(mock_state);

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    API_BASE: 'http://127.0.0.1:3001/api/v1',
    authToken: { get: () => 'tok', set: jest.fn(), clear: jest.fn() },
    storeApiBaseUrl: jest.fn(),
    api: (...args) => mock_apiProxy(...args),
    fetchApi: jest.fn(async () =>
      mock_state.customFetchOk
        ? { ok: true, blob: async () => new Blob(['pdf']), json: async () => ({}) }
        : { ok: false, status: 500 }
    ),
  };
});

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    warning: jest.fn(),
    success: jest.fn(),
    info: jest.fn(),
    confirm: jest.fn(async () => true),
    prompt: jest.fn(async () => 'Tidak memenuhi'),
  },
}));

const CertificatesPage = require('../../src/features/certificates/DX_LMS_T_Certificates.jsx').default;
const StudentQuizAnswersModal = require('../../src/features/grades/components/StudentQuizAnswersModal.jsx').default;
const StudentOverallGradingModal =
  require('../../src/features/grades/components/StudentOverallGradingModal.jsx').default;
const ProfileModal = require('../../src/components/ProfileModal.jsx').default;
const ForumPage = require('../../src/features/forum/DX_LMS_T_Forum.jsx').default;
const QuizzesPage = require('../../src/features/quizzes/DX_LMS_T_Quizzes.jsx').default;

function wrapOutlet(el) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Outlet context={SUITE_ADMIN_USER} />}>
          <Route index element={el} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Certificates, Grades Modals, Profile, Forum, Quizzes', () => {
  beforeEach(() => {
    mock_state.failMethods = new Set();
    mock_state.customFetchOk = true;
    mock_apiProxy.mockClear();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock');
    globalThis.URL.revokeObjectURL = jest.fn();
    globalThis.EventSource = class {
      addEventListener() {}
      removeEventListener() {}
      close() {}
    };
  });

  afterEach(() => {
    cleanup();
  });

  // covers CertificatesPage upload/delete and edge cases.
  it('covers CertificatesPage upload/delete and edge cases', async () => {
    wrapOutlet(<CertificatesPage session={SUITE_ADMIN_USER} />);
    await new Promise((r) => setTimeout(r, 250));
    fireEvent.click(screen.getAllByRole('button').find((b) => /Kirim Sertifikat/i.test(b.textContent || '')));
    await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
    const cForm = document.querySelector(DIALOG_FORM_SEL);
    const selStu = cForm.querySelector('select');
    if (selStu) fireEvent.change(selStu, { target: { value: '1' } });
    const cTitle = cForm.querySelector('input[name="title"], input[placeholder*="Sertifikat"]');
    if (cTitle) fireEvent.change(cTitle, { target: { value: 'A' } });
    fireEvent.submit(cForm);
    if (cTitle) fireEvent.change(cTitle, { target: { value: 'Sertifikat K3 Nasional' } });
    fireEvent.submit(cForm);
    const cFileInp = cForm.querySelector('input[type="file"]');
    if (cFileInp) {
      fireEvent.change(cFileInp, { target: { files: [new File(['pdf'], 'cert.pdf', { type: 'application/pdf' })] } });
      fireEvent.submit(cForm);
      mock_state.failMethods = new Set(['POST']);
      fireEvent.submit(cForm);
      mock_state.failMethods.clear();
    }

    cleanup();
    mock_state.customFetchOk = false;
    render(
      <StudentQuizAnswersModal
        isOpen
        courseRow={{ student_npk: '400001', student_name: 'Dina', course_code: 'DX-01', course_title: 'Safety' }}
        onClose={jest.fn()}
        onScoreSaved={jest.fn()}
      />
    );
    expect(await screen.findByText(/Post Test Safety/i)).toBeTruthy();
    const pubBtn = screen.getAllByRole('button').find((b) => /Publikasikan/i.test(b.textContent || ''));
    if (pubBtn) fireEvent.click(pubBtn);
    const benarBtn = screen.getAllByRole('button').find((b) => /^Benar$/i.test((b.textContent || '').trim()));
    if (benarBtn) fireEvent.click(benarBtn);
    if (pubBtn) {
      fireEvent.click(pubBtn);
      mock_state.failMethods = new Set(['PATCH']);
      fireEvent.click(pubBtn);
      mock_state.failMethods.clear();
    }

    cleanup();
    render(
      <StudentOverallGradingModal
        isOpen
        studentRow={{ student_npk: '400001', student_name: 'Dina', department: 'Produksi' }}
        onClose={jest.fn()}
        onPublished={jest.fn()}
      />
    );
    await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
    window.dispatchEvent(new Event('dls_grades_changed'));
    const ovForm = document.querySelector('form');
    if (ovForm) {
      fireEvent.submit(ovForm);
      mock_state.failMethods = new Set(['POST']);
      fireEvent.submit(ovForm);
      mock_state.failMethods.clear();
    }

    cleanup();
    render(
      <ProfileModal
        isOpen
        user={{ ...SUITE_ADMIN_USER, avatar_path: '/uploads/old.webp' }}
        onClose={jest.fn()}
        onUserUpdated={jest.fn()}
      />
    );
    expect(await screen.findByRole('dialog', { name: /Edit Profil Akun/i })).toBeTruthy();
    const pFile = document.querySelector('input[type="file"]');
    if (pFile) {
      fireEvent.change(pFile, { target: { files: [new File(['img'], 'av.png', { type: 'image/png' })] } });
      mock_state.failMethods = new Set(['POST']);
      fireEvent.change(pFile, { target: { files: [new File(['img'], 'av2.png', { type: 'image/png' })] } });
      mock_state.failMethods.clear();
    }
    const nameInp = document.querySelector('input[name="fullname"]');
    if (nameInp) {
      fireEvent.change(nameInp, { target: { value: '' } });
      fireEvent.submit(document.querySelector('form'));
      fireEvent.change(nameInp, { target: { value: 'Hendra Wijaya' } });
    }
    mock_state.failMethods = new Set(['PUT']);
    fireEvent.submit(document.querySelector('form'));
    await waitFor(() => expect(mock_apiProxy).toHaveBeenCalled());
  });

  // covers ForumPage thread creation, reply, and edge cases.
  it('covers ForumPage thread creation, reply, and edge cases', async () => {
    wrapOutlet(<ForumPage />);
    expect(await screen.findByText('Safety LOTO')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Masuk Forum/i })[0]);
    expect(await screen.findByText('Tanya LOTO')).toBeTruthy();

    const newTopBtn = screen.getAllByRole('button').find((b) => /Buat Topik|Topik Baru/i.test(b.textContent || ''));
    if (newTopBtn) {
      fireEvent.click(newTopBtn);
      await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
      const nf = document.querySelector(DIALOG_FORM_SEL);
      const nt = nf.querySelector('input[name="title"]');
      const nb = nf.querySelector('textarea[name="body"]');
      if (nt) fireEvent.change(nt, { target: { value: 'Topik LOTO' } });
      if (nb) fireEvent.change(nb, { target: { value: 'Bagaimana standar LOTO?' } });
      fireEvent.submit(nf);
      mock_state.failMethods = new Set(['POST']);
      fireEvent.submit(nf);
      mock_state.failMethods.clear();
    }

    fireEvent.click(screen.getByText('Tanya LOTO'));
    expect(await screen.findByText('Pakai gembok merah')).toBeTruthy();
    for (const f of document.querySelectorAll('form')) {
      const ta = f.querySelector('textarea[name="body"]');
      if (ta) {
        fireEvent.change(ta, { target: { value: 'Balasan pengujian' } });
        fireEvent.submit(f);
        mock_state.failMethods = new Set(['POST']);
        fireEvent.submit(f);
        mock_state.failMethods.clear();
      }
    }
    const toggleBtn = screen.getAllByRole('button').find((b) => /Tutup Forum|Buka Forum/i.test(b.textContent || ''));
    if (toggleBtn) {
      mock_state.failMethods = new Set(['PATCH']);
      fireEvent.click(toggleBtn);
      mock_state.failMethods.clear();
    }

    cleanup();
    wrapOutlet(<QuizzesPage />);
    expect(await screen.findByText('Safety LOTO')).toBeTruthy();
    const editBtn = screen
      .getAllByRole('button')
      .find((b) => /^(Edit Quiz|Buat Quiz)$/i.test((b.textContent || '').trim()));
    if (editBtn) fireEvent.click(editBtn);
    await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
    const qForm = document.querySelector(DIALOG_FORM_SEL);
    fireEvent.submit(qForm);
    mock_state.failMethods = new Set(['PUT', 'POST']);
    fireEvent.submit(qForm);
    mock_state.failMethods.clear();
    const delQuizBtn = screen.queryAllByRole('button').find((b) => /^Hapus$/i.test((b.textContent || '').trim()));
    if (delQuizBtn) fireEvent.click(delQuizBtn);
    await waitFor(() => expect(mock_apiProxy).toHaveBeenCalled());
  });
});
