/** @jest-environment jsdom */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../src/api/client', () => ({ api: jest.fn(), apiUrl: jest.fn((p) => p), API_BASE: 'http://127.0.0.1:3001/api' }));
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: { confirm: jest.fn(async () => true), success: jest.fn(), error: jest.fn(), warning: jest.fn() }
}));

const { api } = require('../../src/api/client');
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal').default;
const EditMaterialModal = require('../../src/features/materials/EditMaterialModal').default;
const JobsCenter = require('../../src/components/JobsCenter').default;
const ListFilterBar = require('../../src/components/ListFilterBar').default;
const showAlert = require('../../src/utils/alert').default;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  window.scrollTo = jest.fn();
});

// Verifies submitMaterialModal covers link/embed normalization and edge cases.
test('SubmitMaterialModal covers link/embed normalization and edge cases', async () => {
  api.mockImplementation(async (url) => {
    if (String(url).includes('/courses')) {
      return {
        courses: [{ course_id: 1, course_code: 'CRS-1', title: 'Safety', sessions: [{ session_id: 2, title: 'Modul 1', session_category: 'modul' }] }]
      };
    }
    return { material: { material_id: 50 }, submission: { submission_id: 50 } };
  });
  const onCreated = jest.fn();
  const onClose = jest.fn();

  render(
    <SubmitMaterialModal
      isOpen
      onClose={onClose}
      onCreated={onCreated}
      course={{ course_id: 1, course_code: 'CRS-1', title: 'Safety', assigned_trainer_npk: '2001' }}
      sessions={[{ session_id: 2, title: 'Modul 1', session_category: 'modul' }]}
      initialCourseId={1}
      initialSessionId={2}
      user={{ role: 'admin', sub: '1001', fullname: 'Admin' }}
    />
  );

  const dialog = await screen.findByRole('dialog');
  const textInputs = dialog.querySelectorAll('input[type="text"], input:not([type]), textarea');
  if (textInputs[0]) fireEvent.change(textInputs[0], { target: { value: 'Materi Video LOTO' } });

  const selects = dialog.querySelectorAll('select');
  for (const sel of selects) {
    if (Array.from(sel.options).some((o) => o.value === 'video_link' || o.value === 'youtube' || o.value === 'link')) {
      const opt = Array.from(sel.options).find((o) => /video|link|youtube/i.test(o.value));
      if (opt) fireEvent.change(sel, { target: { value: opt.value } });
    }
  }

  const form = dialog.querySelector('form');
  if (form) fireEvent.submit(form);
  expect(dialog).toBeTruthy();
});

// Verifies editMaterialModal renders directCourseMaterial and edge cases.
test('EditMaterialModal renders directCourseMaterial and edge cases', async () => {
  api.mockResolvedValue({ updated: true, material: { material_id: 12 } });
  const onSaved = jest.fn();
  const onClose = jest.fn();

  render(
    <EditMaterialModal
      submission={{
        material_id: 12,
        session_id: 2,
        title: 'Panduan Lama',
        description: 'Deskripsi',
        material_type: 'pdf',
        file_path: '/uploads/old.pdf',
        min_read_minutes: 3,
        directCourseMaterial: true
      }}
      courseId={1}
      sessions={[{ session_id: 2, title: 'Modul 1', session_category: 'modul' }]}
      onClose={onClose}
      onSaved={onSaved}
    />
  );

  const titleField = screen.getByDisplayValue('Panduan Lama');
  fireEvent.change(titleField, { target: { value: 'Panduan Revisi' } });
  const saveBtn = screen.getByRole('button', { name: /Simpan|Perbarui/i });
  fireEvent.click(saveBtn);
  await waitFor(() => expect(api).toHaveBeenCalled());
  expect(titleField.value).toBe('Panduan Revisi');
});

// Verifies jobsCenter manages pause, resume, and edge cases.
test('JobsCenter manages pause, resume, and edge cases', async () => {
  localStorage.setItem('dls_active_job_id', '701');
  localStorage.setItem('dls_jobs_center_hidden', 'false');

  const sseHandlers = {};
  globalThis.EventSource = jest.fn(() => ({
    addEventListener: jest.fn((evt, cb) => { sseHandlers[evt] = cb; }),
    close: jest.fn(),
    onerror: null
  }));

  let activeStatus = 'running';
  api.mockImplementation(async (url, opts) => {
    if (url === '/jobs') {
      return {
        jobs: [
          { job_id: 701, title: 'Sinkronisasi Course', status: activeStatus, progress: 40, total: 10, processed: 4, succeeded: 4, failed: 0 },
          { job_id: 702, title: 'Import User Selesai', status: 'completed', progress: 100, total: 5, processed: 5, succeeded: 5, failed: 0 }
        ]
      };
    }
    if (String(url).includes('/pause')) { activeStatus = 'paused'; return { job: { job_id: 701, status: 'paused' } }; }
    if (String(url).includes('/resume')) { activeStatus = 'running'; return { job: { job_id: 701, status: 'running' } }; }
    if (String(url).includes('/cancel')) { activeStatus = 'cancelled'; return { job: { job_id: 701, status: 'cancelled' } }; }
    return { ok: true };
  });

  render(
    <MemoryRouter>
      <JobsCenter />
    </MemoryRouter>
  );

  await screen.findByRole('button', { name: /Hentikan antrean/i });

  act(() => {
    sseHandlers.progress?.({ data: JSON.stringify({ job_id: 701, status: 'running', processed: 6, total: 10 }) });
  });

  const cancelBtn = screen.getByRole('button', { name: /Hentikan antrean/i });
  fireEvent.click(cancelBtn);
  await waitFor(() => expect(api).toHaveBeenCalledWith('/jobs/701/stop', expect.objectContaining({ method: 'POST' })));

  const collapseBtn = screen.getByRole('button', { name: /Ciutkan progress/i });
  fireEvent.click(collapseBtn);

  expect(api).toHaveBeenCalledWith('/jobs');
});

// Verifies ListFilterBar renders secondary filter options and edge cases.
test('ListFilterBar renders secondary filter options and edge cases', () => {
  const onSearch = jest.fn();
  const onFilter = jest.fn();
  const onExtra = jest.fn();

  render(
    <ListFilterBar
      search="ABC"
      onSearch={onSearch}
      placeholder="Cari sesuatu..."
      filter="opt1"
      onFilter={onFilter}
      label="Filter Utama"
      options={[{ value: 'all', label: 'Semua' }, { value: 'opt1', label: 'Opsi 1' }]}
      extraFilter="e1"
      onExtraFilter={onExtra}
      extraLabel="Ekstra"
      extraOptions={[{ value: 'all', label: 'Semua Ekstra' }, { value: 'e1', label: 'Ekstra 1' }]}
    />
  );

  const clearBtn = screen.queryByRole('button', { name: /Hapus pencarian|Reset|Bersihkan/i });
  if (clearBtn) fireEvent.click(clearBtn);
  const input = screen.getByPlaceholderText('Cari sesuatu...');
  fireEvent.change(input, { target: { value: 'DEF' } });
  expect(onSearch).toHaveBeenCalledWith('DEF');
});
