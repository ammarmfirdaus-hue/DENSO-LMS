import { jest, test, expect, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

jest.mock('../../src/api/client', () => ({
  api: jest.fn(),
  fetchApi: jest.fn()
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    warning: jest.fn(async () => ({})),
    error: jest.fn(async () => ({})),
    success: jest.fn(async () => ({})),
    confirm: jest.fn(async () => true)
  }
}));

jest.mock('../../src/components/TinyEditor', () => {
  const PropTypes = require('prop-types');
  function MockTinyEditor({ value, onChange }) {
    return (
      <textarea
        aria-label="Editor Teks"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  MockTinyEditor.propTypes = { value: PropTypes.string, onChange: PropTypes.func };
  return MockTinyEditor;
});

const { api, fetchApi } = require('../../src/api/client');
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal').default;
const EditMaterialModal = require('../../src/features/materials/EditMaterialModal').default;
const GlobalImagePreview = require('../../src/components/GlobalImagePreview').default;
const ListFilterBar = require('../../src/components/ListFilterBar').default;
const OrgUnitsModal = require('../../src/features/users/OrgUnitsModal').default;
const BackupPage = require('../../src/features/settings/DX_LMS_M_Backup').default;
const BackupRestorePage = require('../../src/features/settings/DX_LMS_M_Backup_Restore').default;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-1');
  globalThis.URL.revokeObjectURL = jest.fn();
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

// Verifies submitMaterialModal and EditMaterialModal submit and edge cases.
test('SubmitMaterialModal and EditMaterialModal submit and edge cases', async () => {
  api.mockImplementation(async (url) => {
    if (url === '/courses') return { courses: [{ course_id: 1, title: 'LOTO', course_code: 'DX-01' }] };
    if (url === '/courses/1/detail') return { sessions: [{ session_id: 10, title: 'Modul 1' }] };
    return { message: 'Tersimpan' };
  });

  const onClose = jest.fn();
  const onSuccess = jest.fn();
  const { unmount } = render(
    <SubmitMaterialModal onClose={onClose} onSuccess={onSuccess} initialCourseId="1" initialSessionId="10" />
  );

  await screen.findByDisplayValue('10').catch(() => {});
  const titleInput = screen.getByPlaceholderText(/Pengenalan Standar Kualitas/i);
  fireEvent.change(titleInput, { target: { value: 'Materi Safety Baru' } });
  const editor = screen.getByLabelText('Editor Teks');
  fireEvent.change(editor, { target: { value: '<p>Isi materi LOTO</p>' } });

  fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/courses/sessions/10/materials', expect.objectContaining({ method: 'POST' })));
  expect(onSuccess).toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
  unmount();

  const onEditSuccess = jest.fn();
  render(
    <EditMaterialModal
      submission={{
        submission_id: 99,
        material_id: 50,
        directCourseMaterial: true,
        title: 'Materi Lama',
        material_type: 'video',
        content: 'https://youtu.be/abc',
        reviewer_comment: 'Perjelas langkah'
      }}
      onClose={jest.fn()}
      onSuccess={onEditSuccess}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: /Simpan & Ajukan Ulang/i }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/courses/materials/50', expect.objectContaining({ method: 'PUT' })));
  expect(onEditSuccess).toHaveBeenCalled();
});

// Verifies globalImagePreview opens via custom event, zooms, and edge cases.
test('GlobalImagePreview opens via custom event, zooms, and edge cases', async () => {
  const { act } = React;
  render(<GlobalImagePreview />);
  act(() => {
    window.dispatchEvent(new CustomEvent('dls:open-image-preview', {
      detail: { src: 'https://cdn.example/img1.png', alt: 'Diagram LOTO', width: 800, height: 600 }
    }));
  });

  const dialog = await screen.findByRole('dialog');
  expect(dialog.textContent).toContain('800 × 600 px');

  fireEvent.click(screen.getByLabelText('Perbesar gambar'));
  expect(screen.getByLabelText('Reset zoom').textContent).toBe('125%');

  fireEvent.click(screen.getByLabelText('Putar gambar 90 derajat'));
  fireEvent.keyDown(window, { key: '+' });
  fireEvent.keyDown(window, { key: '-' });
  fireEvent.keyDown(window, { key: '0' });
  expect(screen.getByLabelText('Reset zoom').textContent).toBe('100%');

  fireEvent.keyDown(window, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

// Verifies ListFilterBar keyboard suggestions and OrgUnitsModal tabs and CRUD.
test('ListFilterBar keyboard suggestions and OrgUnitsModal tabs and CRUD', async () => {
  const onSearch = jest.fn();
  const onReset = jest.fn();
  const { rerender } = render(
    <ListFilterBar
      search="Lot"
      onSearch={onSearch}
      filter="Wajib"
      onFilter={jest.fn()}
      options={[{ value: 'all', label: 'Semua' }, { value: 'Wajib', label: 'Wajib' }]}
      suggestions={['LOTO Standar', 'Kaizen LOTO']}
      onReset={onReset}
    />
  );

  const input = screen.getByRole('searchbox');
  fireEvent.focus(input);
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onSearch).toHaveBeenCalledWith('LOTO Standar');
  fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
  expect(onReset).toHaveBeenCalled();

  rerender(<div />);
  api.mockImplementation(async (url) => {
    if (String(url).startsWith('/org-units') && !String(url).includes('/departments') && !String(url).includes('/positions')) {
      return {
        departments: [{ department_id: 1, name: 'Produksi', is_active: true }],
        positions: [{ position_id: 2, name: 'Operator', department_id: 1, department_name: 'Produksi', is_active: true }],
        plants: [{ plant_id: 3, name: 'Plant Bekasi', is_active: true }]
      };
    }
    return { ok: true };
  });

  render(<OrgUnitsModal isOpen={true} onClose={jest.fn()} onChanged={jest.fn()} />);
  await screen.findByText('Produksi');

  fireEvent.change(screen.getByPlaceholderText(/Nama departemen baru/i), { target: { value: 'QA' } });
  fireEvent.click(screen.getByRole('button', { name: /Tambah Departemen/i }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/org-units/departments', expect.objectContaining({ method: 'POST' })));

  fireEvent.click(screen.getByRole('button', { name: /Jabatan \/ Posisi/i }));
  await screen.findByText('Operator');
  fireEvent.change(screen.getByPlaceholderText(/Nama jabatan/i), { target: { value: 'Leader' } });
  fireEvent.click(screen.getByRole('button', { name: /^Tambah$/i }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/org-units/positions', expect.objectContaining({ method: 'POST' })));
});

// Verifies backupPage downloads backup JSON and BackupRestorePage parses.
test('BackupPage downloads backup JSON and BackupRestorePage parses', async () => {
  api.mockResolvedValue({ jobs: [{ job_id: 12, job_type: 'backup_restore', status: 'completed', processed_items: 2, total_items: 2, success_count: 2, failure_count: 0, owner_npk: '100001' }] });
  fetchApi.mockImplementation(async (url) => {
    if (url === '/settings/backup') return { ok: true, blob: async () => new Blob(['{"ok":true}'], { type: 'application/json' }) };
    if (url === '/settings/backup/restore') return { ok: true, json: async () => ({ jobId: 88, total: 3 }) };
    return { ok: true, json: async () => ({ job: { job_id: 88, status: 'completed', processed_items: 3, total_items: 3, success_count: 3, failure_count: 0 } }) };
  });

  const { unmount } = render(
    <MemoryRouter>
      <BackupPage />
    </MemoryRouter>
  );
  fireEvent.click(screen.getByLabelText(/Semua data LMS/i));
  fireEvent.click(screen.getByRole('button', { name: /Unduh Semua Data/i }));
  await waitFor(() => expect(fetchApi).toHaveBeenCalledWith('/settings/backup', expect.objectContaining({ method: 'POST' })));
  expect(await screen.findByText(/Bersihkan Riwayat/i)).toBeTruthy();
  unmount();

  const { container } = render(
    <MemoryRouter>
      <BackupRestorePage />
    </MemoryRouter>
  );
  await screen.findByText(/Restore Job #12/);
  const fileInput = container.querySelector('input[type="file"]');
  const validJson = JSON.stringify({
    format: 'dls-lms-json-backup',
    exportedAt: new Date().toISOString(),
    exportedBy: '100001',
    datasets: { departments: { count: 2, rows: [{}, {}] } }
  });
  const mockFile = { name: 'backup.json', size: validJson.length, text: async () => validJson };
  fireEvent.change(fileInput, { target: { files: [mockFile] } });
  await screen.findByText(/Pratinjau Isi Backup/);

  fireEvent.click(screen.getByRole('button', { name: /Mulai Pulihkan Data/i }));
  await waitFor(() => expect(fetchApi).toHaveBeenCalledWith('/settings/backup/restore', expect.objectContaining({ method: 'POST' })));
  await screen.findByText(/Job #88/);
});
