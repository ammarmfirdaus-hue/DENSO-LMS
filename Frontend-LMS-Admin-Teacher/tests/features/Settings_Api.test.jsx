import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';
import { SUITE_ADMIN_USER, createMockApi } from '../helpers/suiteApiMocks.js';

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

jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="Editor" value={value || ''} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const JobsCenter = require('../../src/components/JobsCenter.jsx').default;
const SettingsApiPage = require('../../src/features/settings/DX_LMS_M_Settings_Api.jsx').default;
const RoleAccessPage = require('../../src/features/roles/DX_LMS_M_Role_Access.jsx').default;
const QuestionFormModal = require('../../src/features/quizzes/components/QuestionFormModal.jsx').default;
const SubmitMaterialForm = require('../../src/features/materials/SubmitMaterialForm.jsx').default;
const EditMaterialModal = require('../../src/features/materials/EditMaterialModal.jsx').default;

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

describe('Jobs, Settings, Roles, Modals', () => {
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

  // covers JobsCenter keyboard job-switching & focus listener +.
  it('covers JobsCenter keyboard job-switching & focus listener +', async () => {
    localStorage.setItem('dls_active_job_id', '1');
    render(<JobsCenter />);
    expect(await screen.findByText(/Job Aktif|Proses/i)).toBeTruthy();
    window.dispatchEvent(new Event('focus'));
    const jobBtn = screen.getAllByRole('button').find((b) => /#1|Antrean/i.test(b.textContent || ''));
    if (jobBtn) fireEvent.click(jobBtn);
    const completedItem = document.querySelector('[role="button"][tabindex="0"]');
    if (completedItem) fireEvent.keyDown(completedItem, { key: 'Enter', bubbles: true });

    cleanup();
    globalThis.fetch = jest.fn(async () => {
      throw new Error('Offline');
    });
    render(
      <MemoryRouter>
        <SettingsApiPage />
      </MemoryRouter>
    );
    expect(await screen.findByText(/Integrasi API/i)).toBeTruthy();
    const testBtn = screen.getAllByRole('button').find((b) => /Uji|Test/i.test(b.textContent || ''));
    if (testBtn) fireEvent.click(testBtn);
    const syncBtn = screen.getAllByRole('button').find((b) => /Sinkron/i.test(b.textContent || ''));
    if (syncBtn) fireEvent.click(syncBtn);
    mock_state.failMethods = new Set(['PUT', 'POST']);
    if (syncBtn) fireEvent.click(syncBtn);
    if (document.querySelector('form')) fireEvent.submit(document.querySelector('form'));

    cleanup();
    mock_state.failMethods = new Set(['GET']);
    render(
      <MemoryRouter>
        <SettingsApiPage />
      </MemoryRouter>
    );
    cleanup();
    render(
      <MemoryRouter>
        <RoleAccessPage />
      </MemoryRouter>
    );
    await waitFor(() => expect(mock_apiProxy).toHaveBeenCalled());
    mock_state.failMethods.clear();

    cleanup();
    wrapOutlet(<RoleAccessPage />);
    expect(await screen.findByText('Kelola Matriks')).toBeTruthy();
    const checkboxes = document.querySelectorAll('input[type="checkbox"]');
    for (const cb of checkboxes) fireEvent.click(cb);
    const saveRole = screen.getAllByRole('button').find((b) => /Simpan/i.test(b.textContent || ''));
    if (saveRole) fireEvent.click(saveRole);
    mock_state.failMethods = new Set(['PUT']);
    for (const cb of document.querySelectorAll('input[type="checkbox"]')) fireEvent.click(cb);
    const saveRole2 = screen.queryAllByRole('button').find((b) => /Simpan/i.test(b.textContent || ''));
    if (saveRole2) fireEvent.click(saveRole2);
    await waitFor(() => expect(mock_apiProxy).toHaveBeenCalled());
  });

  // covers QuestionFormModal, SubmitMaterialForm, and edge cases.
  it('covers QuestionFormModal, SubmitMaterialForm, and edge cases', async () => {
    render(
      <QuestionFormModal
        isOpen
        onClose={jest.fn()}
        onSave={jest.fn()}
        remainingPoints={50}
        initialQuestion={{
          questionType: 'pg',
          text: 'Q1',
          imagePath: '/uploads/q.png',
          options: ['A', 'B'],
          correctOption: 0,
          points: 20,
        }}
      />
    );
    const fileInp = document.querySelector('input[type="file"]');
    if (fileInp) {
      mock_state.failMethods = new Set(['POST']);
      fireEvent.change(fileInp, { target: { files: [new File(['x'], 'q.png', { type: 'image/png' })] } });
      mock_state.failMethods.clear();
    }
    const ptsInput = document.querySelector('input[type="number"]');
    if (ptsInput) {
      fireEvent.change(ptsInput, { target: { value: '150' } });
      fireEvent.submit(document.querySelector('form'));
      fireEvent.change(ptsInput, { target: { value: '80' } });
      fireEvent.submit(document.querySelector('form'));
    }

    cleanup();
    const onSub = jest.fn();
    render(<SubmitMaterialForm sessionId={1} onSubmit={onSub} onCancel={jest.fn()} busy={false} />);
    const mForm = document.querySelector('form');
    const sel = document.querySelector('select[name="type"]');
    if (sel) {
      fireEvent.change(sel, { target: { value: 'video' } });
      fireEvent.submit(mForm);
      const urlInp = document.querySelector('input[type="url"], input[placeholder*="youtube"]');
      if (urlInp) {
        fireEvent.change(urlInp, { target: { value: 'https://vimeo.com/1' } });
        fireEvent.submit(mForm);
        fireEvent.change(urlInp, { target: { value: ['http', '://[bad'].join('') } });
        fireEvent.submit(mForm);
      }
      fireEvent.change(sel, { target: { value: 'pdf' } });
      fireEvent.submit(mForm);
    }

    cleanup();
    const onSucc = jest.fn();
    render(
      <EditMaterialModal
        submission={{ submission_id: 1, title: 'Vid', material_type: 'video', content: '' }}
        onClose={jest.fn()}
        onSuccess={onSucc}
      />
    );
    fireEvent.submit(document.querySelector('form'));
    cleanup();
    render(
      <EditMaterialModal
        submission={{ submission_id: 2, title: 'Vid', material_type: 'video', content: 'https://youtu.be/abc' }}
        onClose={jest.fn()}
        onSuccess={onSucc}
      />
    );
    fireEvent.submit(document.querySelector('form'));
    await waitFor(() => expect(onSucc).toHaveBeenCalled());
  });
});
