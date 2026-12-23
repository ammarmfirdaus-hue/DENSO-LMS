import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';
import { SUITE_ADMIN_USER, SUITE_TEACHER_USER, createCatchesApi } from './helpers/suiteApiMocks.js';

const { state, mock_apiProxy } = ({
  state: { failMethods: new Set(), apiFn: async () => ({}) },
  mock_apiProxy: jest.fn((...args) => state.apiFn(...args))
});
state.apiFn = createCatchesApi(state);

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    API_BASE: 'http://127.0.0.1:3001/api/v1',
    authToken: { get: () => 'tok', set: jest.fn(), clear: jest.fn() },
    storeApiBaseUrl: jest.fn(),
    api: (...args) => mock_apiProxy(...args),
    fetchApi: jest.fn(async () => ({ ok: true, blob: async () => new Blob(['pdf']), json: async () => ({}) }))
  };
});

jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: {
    error: jest.fn(),
    warning: jest.fn(),
    success: jest.fn(),
    info: jest.fn(),
    confirm: jest.fn(async () => true),
    prompt: jest.fn(async () => 'Alasan tidak memenuhi syarat')
  }
}));

const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;
const ReviewersPage = require('../../src/features/reviewers/DX_LMS_M_Reviewers.jsx').default;
const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments.jsx').default;
const CoursesPage = require('../../src/features/courses/DX_LMS_T_Courses.jsx').default;
const CreateCoursePage = require('../../src/features/courses/CreateCoursePage.jsx').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal.jsx').default;

function wrapOutlet(el, user = SUITE_ADMIN_USER) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Outlet context={user} />}>
          <Route index element={el} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Comprehensive alert/catch/validation branches part 2', () => {
  beforeEach(() => {
    state.failMethods = new Set();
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

  it('exercises UsersPage & ReviewersPage exact aria-label Edit/Deactivate/Delete/Email/Avatar flows', async () => {
    wrapOutlet(<UsersPage />);
    await waitFor(() => expect(screen.getByText('Dina Rahmawati')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('Edit Dina Rahmawati'));
    await waitFor(() => expect(document.querySelector('form')).toBeTruthy());
    const avatarInp = document.querySelector('input[type="file"]');
    if (avatarInp) {
      fireEvent.change(avatarInp, { target: { files: [new File(['img'], 'a.png', { type: 'image/png' })] } });
      state.failMethods.add('POST');
      fireEvent.change(avatarInp, { target: { files: [new File(['img'], 'b.png', { type: 'image/png' })] } });
      state.failMethods.delete('POST');
    }
    const delAv = screen.queryAllByRole('button').find((b) => /Hapus Foto/i.test(b.textContent || ''));
    if (delAv) {
      fireEvent.click(delAv);
      state.failMethods.add('DELETE');
      fireEvent.click(delAv);
      state.failMethods.delete('DELETE');
    }
    const editForm = document.querySelector('form');
    if (editForm) {
      fireEvent.submit(editForm);
      state.failMethods.add('PUT');
      fireEvent.submit(editForm);
      state.failMethods.delete('PUT');
    }
    await waitFor(() => expect(mock_apiProxy).toHaveBeenCalled());

    cleanup();
    wrapOutlet(<UsersPage />);
    await waitFor(() => expect(screen.getByText('Dina Rahmawati')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Nonaktifkan Dina Rahmawati'));
    fireEvent.click(screen.getByLabelText('Hapus Dina Rahmawati'));
    fireEvent.click(screen.getByLabelText('Email Dina Rahmawati'));
    await waitFor(() => expect(document.querySelector('[role="dialog"] input[name="password"]')).toBeTruthy());
    const pwdEl = document.querySelector('[role="dialog"] input[name="password"]');
    const emailForm = pwdEl?.closest('form');
    if (pwdEl && emailForm) {
      fireEvent.change(pwdEl, { target: { value: 'short' } });
      fireEvent.submit(emailForm);
      fireEvent.change(pwdEl, { target: { value: 'StrongPassword123!' } });
      fireEvent.submit(emailForm);
    }

    cleanup();
    wrapOutlet(<ReviewersPage />);
    await waitFor(() => expect(screen.getByText('Rini Reviewer')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Edit Rini Reviewer'));
    const revEditForm = document.querySelector('form');
    if (revEditForm) {
      fireEvent.submit(revEditForm);
      state.failMethods.add('PUT');
      fireEvent.submit(revEditForm);
      state.failMethods.delete('PUT');
    }
    cleanup();
    wrapOutlet(<ReviewersPage />);
    await waitFor(() => expect(screen.getByText('Andi Reviewer')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Nonaktifkan Andi Reviewer'));
    state.failMethods.add('DELETE');
    fireEvent.click(screen.getByLabelText('Nonaktifkan Andi Reviewer'));
    state.failMethods.delete('DELETE');
    fireEvent.click(screen.getByLabelText('Aktifkan Cici Nonaktif'));
    await waitFor(() => expect(mock_apiProxy).toHaveBeenCalled());
  });

  it('exercises EnrollmentsPage (teacher + admin), CoursesPage cover errors, SubmitMaterialModal types, and CreateCoursePage validations', async () => {
    wrapOutlet(<EnrollmentsPage />, SUITE_TEACHER_USER);
    await waitFor(() => expect(document.querySelector('form')).toBeTruthy());
    const recForm = document.querySelector('#recommend-student form') || document.querySelector('form');
    if (recForm) fireEvent.submit(recForm);

    cleanup();
    wrapOutlet(<EnrollmentsPage />, SUITE_ADMIN_USER);
    await waitFor(() => expect(screen.getByText('Dina')).toBeTruthy());
    state.failMethods.add('POST');
    for (const pattern of [/Setujui/i, /Tolak/i, /Antrean/i]) {
      const b = screen.queryAllByRole('button').find((x) => pattern.test((x.title || '') + ' ' + (x.textContent || '')));
      if (b) fireEvent.click(b);
    }
    state.failMethods.delete('POST');

    cleanup();
    wrapOutlet(<CoursesPage />);
    await waitFor(() => expect(screen.getByText('Safety LOTO')).toBeTruthy());
    const coverInput = document.querySelector('input[type="file"]');
    if (coverInput) {
      fireEvent.change(coverInput, { target: { files: [new File(['x'], 'bad.txt', { type: 'text/plain' })] } });
      const big = new File(['x'], 'big.png', { type: 'image/png' });
      Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
      fireEvent.change(coverInput, { target: { files: [big] } });
    }
    state.failMethods.add('PUT');
    state.failMethods.add('DELETE');
    for (const btn of screen.getAllByRole('button')) {
      if (/Simpan|Hapus Course/i.test((btn.title || '') + ' ' + (btn.textContent || ''))) {
        fireEvent.click(btn);
      }
    }
    state.failMethods.clear();

    cleanup();
    state.failMethods.add('GET');
    render(<SubmitMaterialModal onClose={jest.fn()} onSuccess={jest.fn()} />);
    await new Promise((r) => setTimeout(r, 20));
    state.failMethods.clear();
    cleanup();
    render(
      <SubmitMaterialModal
        initialCourseId={1}
        initialSessionId={1}
        initialCourseTitle="Safety"
        initialSessionTitle="Sesi 1"
        onClose={jest.fn()}
        onSuccess={jest.fn()}
      />
    );
    await waitFor(() => expect(screen.getByText(/Simpan & Selesai/i)).toBeTruthy());
    const mTitle = document.querySelector('input[placeholder*="Contoh:"]');
    if (mTitle) fireEvent.change(mTitle, { target: { value: 'Doc Materi' } });
    const docBtn = screen.getAllByRole('button').find((b) => /Dokumen/i.test(b.textContent || ''));
    if (docBtn) fireEvent.click(docBtn);
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i }));

    cleanup();
    wrapOutlet(<CreateCoursePage />);
    await waitFor(() => expect(screen.getByText(/Buat Course/i)).toBeTruthy());
    const ccFile = document.querySelector('input[type="file"]');
    if (ccFile) {
      fireEvent.change(ccFile, { target: { files: [new File(['x'], 'bad.txt', { type: 'text/plain' })] } });
    }
    await waitFor(() => expect(mock_apiProxy).toHaveBeenCalled());
  });
});

