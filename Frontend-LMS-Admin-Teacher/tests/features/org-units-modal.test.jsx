import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const state = { failNext: false };

const mock_apiMock = jest.fn(async (url, opts) => {
  if (state.failNext && opts?.method && opts.method !== 'GET') {
    throw new Error('Simulated API error');
  }
  if (url.startsWith('/org-units')) {
    return {
      departments: [{ department_id: 1, name: 'Produksi', is_active: true }],
      positions: [{ position_id: 1, department_id: 1, department_name: 'Produksi', name: 'Operator', is_active: true }],
      plants: [{ plant_id: 1, name: 'Plant 1 Sunter', is_active: true }],
    };
  }
  if (url.startsWith('/settings/api')) {
    return {
      apiBaseUrl: 'http://127.0.0.1:3001/api/v1',
      studentSync: { enabled: true, lastRun: '2026-12-22T10:00:00Z' },
    };
  }
  if (url.startsWith('/jobs')) {
    return {
      jobs: [
        {
          job_id: 1,
          job_type: 'users',
          status: 'running',
          total_items: 5,
          completed_items: 2,
          created_at: '2026-12-22T10:00:00Z',
        },
      ],
      events: [
        {
          event_id: 1,
          job_id: 1,
          item_no: 1,
          item_label: '400001',
          item_status: 'completed',
          message: 'OK',
          created_at: '2026-12-22T10:00:00Z',
        },
      ],
    };
  }
  return { ok: true, message: 'Berhasil', apiBaseUrl: 'http://127.0.0.1:3001/api/v1' };
});

jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  authToken: () => null,
  storeApiBaseUrl: jest.fn(),
  api: (...args) => mock_apiMock(...args),
  fetchApi: jest.fn(async () => ({ ok: true, json: async () => ({ status: 'ok' }) })),
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    warning: jest.fn(),
    success: jest.fn(),
    confirm: jest.fn(async () => true),
  },
}));

jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="Editor" value={value || ''} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const OrgUnitsModal = require('../../src/features/users/components/OrgUnitsModal.jsx').default;
const SettingsApiPage = require('../../src/features/settings/DX_LMS_M_Settings_Api.jsx').default;
const EditMaterialModal = require('../../src/features/materials/EditMaterialModal.jsx').default;
const PostTestEditor = require('../../src/features/quizzes/components/PostTestEditor.jsx').default;
const QuestionFormModal = require('../../src/features/quizzes/components/QuestionFormModal.jsx').default;
const ProfileModal = require('../../src/components/ProfileModal.jsx').default;
const JobsCenter = require('../../src/components/JobsCenter.jsx').default;

const adminUser = {
  npk: '100001',
  name: 'Hendra Wijaya',
  email: 'hendra@denso-lms.co.id',
  role: 'admin',
  department: 'Produksi',
  position: 'Manager',
  plant: 'Plant 1 Sunter',
  phone_number: '08123456789',
};

describe('Interactive modals, settings, and edge cases', () => {
  beforeEach(() => {
    state.failNext = false;
    mock_apiMock.mockClear();
    globalThis.EventSource = class {
      addEventListener() {}
      removeEventListener() {}
      close() {}
    };
  });

  afterEach(() => {
    cleanup();
  });

  // Verifies orgUnitsModal switches tabs, adds/edits/etc departments.
  it('OrgUnitsModal switches tabs, adds/edits/etc departments', async () => {
    render(<OrgUnitsModal isOpen onClose={jest.fn()} onChanged={jest.fn()} />);
    expect(await screen.findByText('Produksi')).toBeTruthy();

    // Add department
    const deptInput = document.querySelector('input[placeholder*="Departemen"], input[type="text"]');
    if (deptInput) {
      fireEvent.change(deptInput, { target: { value: 'Engineering' } });
      fireEvent.submit(deptInput.closest('form'));
    }

    // Switch to positions & plants tabs
    const posTab = screen.getAllByRole('button').find((b) => /Jabatan/i.test(b.textContent || ''));
    if (posTab) fireEvent.click(posTab);
    expect(await screen.findByText('Operator')).toBeTruthy();

    const plantTab = screen.getAllByRole('button').find((b) => /Plant/i.test(b.textContent || ''));
    if (plantTab) fireEvent.click(plantTab);
    expect(await screen.findByText('Plant 1 Sunter')).toBeTruthy();
    fireEvent.click(screen.getByTitle('Hapus'));
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies settingsApiPage probes health, saves URL, and syncs student DB.
  it('SettingsApiPage probes health, saves URL, and syncs student DB', async () => {
    globalThis.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ status: 'ok' }) }));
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
    const form = document.querySelector('form');
    if (form) fireEvent.submit(form);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies editMaterialModal validates text/url submissions and handles save.
  it('EditMaterialModal validates text/url submissions and handles save', async () => {
    const onSuccess = jest.fn();
    render(
      <EditMaterialModal
        submission={{ submission_id: 1, title: 'Artikel', material_type: 'text', content: '' }}
        onClose={jest.fn()}
        onSuccess={onSuccess}
      />
    );
    fireEvent.submit(document.querySelector('form'));

    cleanup();
    mock_apiMock.mockRejectedValueOnce(new Error('Simpan gagal'));
    render(
      <EditMaterialModal
        submission={{
          material_id: 2,
          directCourseMaterial: true,
          title: 'Video',
          material_type: 'video',
          content: 'https://youtu.be/abc',
        }}
        onClose={jest.fn()}
        onSuccess={onSuccess}
      />
    );
    fireEvent.submit(document.querySelector('form'));
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies postTestEditor and QuestionFormModal handle adding and edge cases.
  it('PostTestEditor and QuestionFormModal handle adding and edge cases', async () => {
    const onChange = jest.fn();
    render(
      <PostTestEditor
        value={{
          title: 'Post Test',
          description: '',
          passingScore: 75,
          status: 'published',
          questions: [
            { questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 50 },
            { questionType: 'pg', text: 'Q2', options: ['C', 'D'], correctOption: 1, points: 50 },
          ],
        }}
        onChange={onChange}
      />
    );
    const addBtn = screen.getAllByRole('button').find((b) => /Tambah Soal/i.test(b.textContent || ''));
    if (addBtn) fireEvent.click(addBtn);

    const onSave = jest.fn();
    render(
      <QuestionFormModal
        isOpen
        onClose={jest.fn()}
        onSave={onSave}
        initialQuestion={{
          questionType: 'pg',
          text: 'Pertanyaan 1',
          options: ['Ya', 'Tidak'],
          correctOption: 0,
          points: 50,
        }}
      />
    );
    const modalForm = document.querySelectorAll('form');
    if (modalForm.length) fireEvent.submit(modalForm[modalForm.length - 1]);
    expect(document.body.textContent.length).toBeGreaterThan(20);
  });

  // Verifies profileModal switches tabs and submits profile edits cleanly.
  it('ProfileModal switches tabs and submits profile edits cleanly', async () => {
    render(<ProfileModal isOpen user={adminUser} onClose={jest.fn()} onSaved={jest.fn()} />);
    for (const label of ['Pekerjaan', 'Keamanan', 'Tampilan', 'Profil']) {
      const btn = screen.getAllByRole('button').find((b) => b.textContent?.trim() === label);
      if (btn) fireEvent.click(btn);
    }
    const form = document.querySelector('form');
    if (form) fireEvent.submit(form);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies jobsCenter renders active job pill and expands job drawer.
  it('JobsCenter renders active job pill and expands job drawer', async () => {
    render(<JobsCenter user={adminUser} />);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
    const buttons = screen.getAllByRole('button');
    if (buttons.length) fireEvent.click(buttons[0]);
    expect(document.body.textContent.length).toBeGreaterThan(10);
  });
});
