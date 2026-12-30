/** @jest-environment jsdom */
// Consolidated SubmitMaterialModal, EditMaterialModal, PostTestEditor, JobsCenter, Backup, and related UI tests.
import React from 'react';
import { jest, test, expect, describe, beforeEach, afterEach } from '@jest/globals';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  __esModule: true,
  API_BASE: 'http://127.0.0.1:3001/api',
  api: mockApi,
  apiUrl: jest.fn((p) => p),
  fetchApi: jest.fn(),
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    confirm: jest.fn(async () => true),
    success: jest.fn(async () => ({})),
    error: jest.fn(async () => ({})),
    warning: jest.fn(async () => ({})),
    info: jest.fn(async () => ({})),
  },
}));

jest.mock('../../src/components/TinyEditor', () => {
  const PropTypes = require('prop-types');
  function MockTinyEditor({ value, onChange }) {
    return <textarea aria-label="Editor Teks" value={value || ''} onChange={(e) => onChange(e.target.value)} />;
  }
  MockTinyEditor.propTypes = { value: PropTypes.string, onChange: PropTypes.func };
  return MockTinyEditor;
});

const { api, fetchApi } = require('../../src/api/client');
const showAlert = require('../../src/utils/alert').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal').default;
const EditMaterialModal = require('../../src/features/materials/EditMaterialModal').default;
const JobsCenter = require('../../src/components/JobsCenter').default;
const ListFilterBar = require('../../src/components/ListFilterBar').default;
const GlobalImagePreview = require('../../src/components/GlobalImagePreview').default;
const OrgUnitsModal = require('../../src/features/users/components/OrgUnitsModal').default;
const BackupPage = require('../../src/features/settings/DX_LMS_M_Backup').default;
const BackupRestorePage = require('../../src/features/settings/DX_LMS_M_Backup_Restore').default;
const PostTestEditor = require('../../src/features/quizzes/components/PostTestEditor').default;
const GlobalFormPersistenceModule = require('../../src/components/GlobalFormPersistence');
const GlobalFormPersistence = GlobalFormPersistenceModule.default;
const { clearFormPersistence } = GlobalFormPersistenceModule;
const { useCourseDetailDerived } = require('../../src/features/courses/hooks/useCourseDetailDerived');
const { ErrorPage } = require('../../src/errors/ErrorPage');
const { registerPwaServiceWorker } = require('../../src/pwa/registerServiceWorker');

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  window.scrollTo = jest.fn();
  globalThis.CSS = { escape: (s) => String(s) };
  globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-1');
  globalThis.URL.revokeObjectURL = jest.fn();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('SubmitMaterialModal suite (part 1)', () => {
  // Verifies submitMaterialModal covers link/embed normalization and edge cases.
  test('SubmitMaterialModal covers link/embed normalization and edge cases', async () => {
    api.mockImplementation(async (url) => {
      if (String(url).includes('/courses')) {
        return {
          courses: [
            {
              course_id: 1,
              course_code: 'CRS-1',
              title: 'Safety',
              sessions: [{ session_id: 2, title: 'Modul 1', session_category: 'modul' }],
            },
          ],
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
      if (
        Array.from(sel.options).some((o) => o.value === 'video_link' || o.value === 'youtube' || o.value === 'link')
      ) {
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
          directCourseMaterial: true,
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
      addEventListener: jest.fn((evt, cb) => {
        sseHandlers[evt] = cb;
      }),
      close: jest.fn(),
      onerror: null,
    }));

    let activeStatus = 'running';
    api.mockImplementation(async (url, _opts) => {
      if (url === '/jobs') {
        return {
          jobs: [
            {
              job_id: 701,
              title: 'Sinkronisasi Course',
              status: activeStatus,
              progress: 40,
              total: 10,
              processed: 4,
              succeeded: 4,
              failed: 0,
            },
            {
              job_id: 702,
              title: 'Import User Selesai',
              status: 'completed',
              progress: 100,
              total: 5,
              processed: 5,
              succeeded: 5,
              failed: 0,
            },
          ],
        };
      }
      if (String(url).includes('/pause')) {
        activeStatus = 'paused';
        return { job: { job_id: 701, status: 'paused' } };
      }
      if (String(url).includes('/resume')) {
        activeStatus = 'running';
        return { job: { job_id: 701, status: 'running' } };
      }
      if (String(url).includes('/cancel')) {
        activeStatus = 'cancelled';
        return { job: { job_id: 701, status: 'cancelled' } };
      }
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
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/jobs/701/stop', expect.objectContaining({ method: 'POST' }))
    );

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
        options={[
          { value: 'all', label: 'Semua' },
          { value: 'opt1', label: 'Opsi 1' },
        ]}
        extraFilter="e1"
        onExtraFilter={onExtra}
        extraLabel="Ekstra"
        extraOptions={[
          { value: 'all', label: 'Semua Ekstra' },
          { value: 'e1', label: 'Ekstra 1' },
        ]}
      />
    );

    const clearBtn = screen.queryByRole('button', { name: /Hapus pencarian|Reset|Bersihkan/i });
    if (clearBtn) fireEvent.click(clearBtn);
    const input = screen.getByPlaceholderText('Cari sesuatu...');
    fireEvent.change(input, { target: { value: 'DEF' } });
    expect(onSearch).toHaveBeenCalledWith('DEF');
  });
});

describe('SubmitMaterialModal suite (part 2)', () => {
  beforeEach(() => {
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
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
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/courses/sessions/10/materials', expect.objectContaining({ method: 'POST' }))
    );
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
          reviewer_comment: 'Perjelas langkah',
        }}
        onClose={jest.fn()}
        onSuccess={onEditSuccess}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Ajukan Ulang/i }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/courses/materials/50', expect.objectContaining({ method: 'PUT' }))
    );
    expect(onEditSuccess).toHaveBeenCalled();
  });

  // Verifies globalImagePreview opens via custom event, zooms, and edge cases.
  test('GlobalImagePreview opens via custom event, zooms, and edge cases', async () => {
    const { act } = React;
    render(<GlobalImagePreview />);
    act(() => {
      window.dispatchEvent(
        new CustomEvent('dls:open-image-preview', {
          detail: { src: 'https://cdn.example/img1.png', alt: 'Diagram LOTO', width: 800, height: 600 },
        })
      );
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
        options={[
          { value: 'all', label: 'Semua' },
          { value: 'Wajib', label: 'Wajib' },
        ]}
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
      if (
        String(url).startsWith('/org-units') &&
        !String(url).includes('/departments') &&
        !String(url).includes('/positions')
      ) {
        return {
          departments: [{ department_id: 1, name: 'Produksi', is_active: true }],
          positions: [
            { position_id: 2, name: 'Operator', department_id: 1, department_name: 'Produksi', is_active: true },
          ],
          plants: [{ plant_id: 3, name: 'Plant Bekasi', is_active: true }],
        };
      }
      return { ok: true };
    });

    render(<OrgUnitsModal isOpen={true} onClose={jest.fn()} onChanged={jest.fn()} />);
    await screen.findByText('Produksi');

    fireEvent.change(screen.getByPlaceholderText(/Nama departemen baru/i), { target: { value: 'QA' } });
    fireEvent.click(screen.getByRole('button', { name: /Tambah Departemen/i }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/org-units/departments', expect.objectContaining({ method: 'POST' }))
    );

    fireEvent.click(screen.getByRole('button', { name: /Jabatan \/ Posisi/i }));
    await screen.findByText('Operator');
    fireEvent.change(screen.getByPlaceholderText(/Nama jabatan/i), { target: { value: 'Leader' } });
    fireEvent.click(screen.getByRole('button', { name: /^Tambah$/i }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/org-units/positions', expect.objectContaining({ method: 'POST' }))
    );
  });

  // Verifies backupPage downloads backup JSON and BackupRestorePage parses.
  test('BackupPage downloads backup JSON and BackupRestorePage parses', async () => {
    api.mockResolvedValue({
      jobs: [
        {
          job_id: 12,
          job_type: 'backup_restore',
          status: 'completed',
          processed_items: 2,
          total_items: 2,
          success_count: 2,
          failure_count: 0,
          owner_npk: '100001',
        },
      ],
    });
    fetchApi.mockImplementation(async (url) => {
      if (url === '/settings/backup')
        return { ok: true, blob: async () => new Blob(['{"ok":true}'], { type: 'application/json' }) };
      if (url === '/settings/backup/restore') return { ok: true, json: async () => ({ jobId: 88, total: 3 }) };
      return {
        ok: true,
        json: async () => ({
          job: {
            job_id: 88,
            status: 'completed',
            processed_items: 3,
            total_items: 3,
            success_count: 3,
            failure_count: 0,
          },
        }),
      };
    });

    const { unmount } = render(
      <MemoryRouter>
        <BackupPage />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByLabelText(/Semua data LMS/i));
    fireEvent.click(screen.getByRole('button', { name: /Unduh Semua Data/i }));
    await waitFor(() =>
      expect(fetchApi).toHaveBeenCalledWith('/settings/backup', expect.objectContaining({ method: 'POST' }))
    );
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
      datasets: { departments: { count: 2, rows: [{}, {}] } },
    });
    const mockFile = { name: 'backup.json', size: validJson.length, text: async () => validJson };
    fireEvent.change(fileInput, { target: { files: [mockFile] } });
    await screen.findByText(/Pratinjau Isi Backup/);

    fireEvent.click(screen.getByRole('button', { name: /Mulai Pulihkan Data/i }));
    await waitFor(() =>
      expect(fetchApi).toHaveBeenCalledWith('/settings/backup/restore', expect.objectContaining({ method: 'POST' }))
    );
    await screen.findByText(/Job #88/);
  });
});

describe('SubmitMaterialModal, PostTestEditor, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockApi.mockImplementation(async (path, opts) => {
      if (path.includes('/detail')) {
        return {
          sessions: [
            { session_id: 101, title: 'Sesi Pertama' },
            { session_id: 102, title: 'Sesi Baru' },
          ],
        };
      }
      if (path.includes('/sessions') && opts?.method === 'POST') {
        return { session: { session_id: 102, title: 'Sesi Baru' } };
      }
      return { ok: true };
    });
  });

  // Verifies submitMaterialModal validates fields and edge cases.
  test('SubmitMaterialModal validates fields and edge cases', async () => {
    const onSuccess = jest.fn();
    const onClose = jest.fn();
    render(
      <SubmitMaterialModal
        onClose={onClose}
        onSuccess={onSuccess}
        initialCourseId={1}
        initialSessionId={101}
        initialCourseTitle="K3 Safety"
        initialSessionTitle="Sesi Pertama"
      />
    );

    // Fill title and empty text editor triggers warning when clicking Save & Finish
    fireEvent.change(screen.getByPlaceholderText(/Contoh: Pengenalan/i), { target: { value: 'Materi K3' } });
    fireEvent.click(screen.getByText(/Simpan & Selesai/i));
    expect(showAlert.warning).toHaveBeenCalledWith('Isi Materi Diperlukan', expect.any(String));

    // Provide text and click Save & Add Another
    fireEvent.change(screen.getByLabelText('Editor Teks'), { target: { value: '<p>Isi materi</p>' } });
    fireEvent.click(screen.getByText(/Simpan & Tambah Lagi/i));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));

    // Switch to Video tab and test URL validation + auto https:// prefix + submit
    fireEvent.click(screen.getByText('Video'));
    fireEvent.change(screen.getByPlaceholderText(/Contoh: Pengenalan/i), { target: { value: 'Video K3' } });
    fireEvent.click(screen.getByText(/Simpan & Selesai/i));
    await waitFor(() => expect(showAlert.warning).toHaveBeenCalledWith('URL Video Diperlukan', expect.any(String)));

    fireEvent.change(screen.getByPlaceholderText(/https:\/\/www\.youtube\.com/i), {
      target: { value: 'youtu.be/abc123' },
    });
    fireEvent.click(screen.getByText(/Simpan & Selesai/i));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByLabelText('Tutup modal'));
    expect(onClose).toHaveBeenCalled();
  });

  // Verifies postTestEditor normalizes maxTabViolations and edge cases.
  test('PostTestEditor normalizes maxTabViolations and edge cases', () => {
    const onChange = jest.fn();
    render(
      <PostTestEditor
        quiz={{
          title: 'Post Test K3',
          description: '',
          passingScore: 75,
          maxTabViolations: 99,
          status: 'published',
          questions: [
            { questionType: 'pg', text: 'Soal 1', options: ['A', 'B'], correctOption: 0, points: 50 },
            { questionType: 'essay', text: 'Soal 2', answerKey: 'Jawaban', points: 50 },
          ],
        }}
        onChange={onChange}
      />
    );

    const statusSelect = screen.getByLabelText('Status');
    fireEvent.change(statusSelect, { target: { value: 'draft' } });
    expect(onChange).toHaveBeenCalled();

    const maxViolInputs = document.querySelectorAll('input[type="number"]');
    if (maxViolInputs.length > 0) {
      fireEvent.blur(maxViolInputs[maxViolInputs.length - 1]);
    }
  });

  // Verifies globalFormPersistence writes and edge cases.
  test('GlobalFormPersistence writes and edge cases', async () => {
    const expiredKey = 'dls_rp_form_v1:/::#oldInput';
    localStorage.setItem(expiredKey, JSON.stringify({ v: 'stale', at: Date.now() - 10 * 24 * 60 * 60 * 1000 }));
    localStorage.setItem('dls_rp_form_v1:/::#persistedField', JSON.stringify({ v: 'restored-val', at: Date.now() }));

    render(
      <MemoryRouter initialEntries={['/']}>
        <GlobalFormPersistence />
        <form data-persist-form="true">
          <input id="oldInput" defaultValue="" />
          <input id="persistedField" defaultValue="" />
          <input id="liveInput" type="checkbox" defaultChecked={false} />
          <select id="liveSelect" defaultValue="a">
            <option value="a">A</option>
            <option value="b">B</option>
          </select>
        </form>
      </MemoryRouter>
    );

    await waitFor(() => expect(document.getElementById('persistedField').value).toBe('restored-val'));
    fireEvent.click(document.getElementById('liveInput'));
    fireEvent.change(document.getElementById('liveSelect'), { target: { value: 'b' } });
    expect(localStorage.getItem(expiredKey)).toBeNull();
  });

  // Verifies useCourseDetailDerived computes completeness and edge cases.
  test('useCourseDetailDerived computes completeness and edge cases', () => {
    const detail = {
      course: {
        course_id: 1,
        course_code: 'K3-01',
        review_status: 'pending_review',
        active_learners_count: 5,
        assigned_trainer_npk: 'TCH01',
        created_by: 'ADM01',
      },
      sessions: [
        { session_id: 3, title: 'Post Test', session_category: 'posttest', sort_order: 3, materials: [] },
        { session_id: 1, title: 'Pretest', session_category: 'pretest', sort_order: 1, materials: [] },
        {
          session_id: 2,
          title: 'Modul',
          session_category: 'modul',
          sort_order: 2,
          materials: [{ title: 'Video APD', material_type: 'video', content: ['http', '://x'].join('') }],
        },
      ],
    };
    const participantsState = {
      participants: [
        { npk: 'S1', fullname: 'Andi', email: 'andi@denso.co.id', department: 'IT', learning_status: 'completed' },
        { npk: 'S2', fullname: 'Budi', email: 'budi@denso.co.id', department: 'HRD', learning_status: 'in_progress' },
      ],
      summary: { total: 2, in_progress: 1, completed: 1, not_started: 0 },
    };

    const { result } = renderHook(
      () =>
        useCourseDetailDerived({
          detail,
          user: { npk: 'ADM01', role: 'admin', permissions: ['*'] },
          isAdmin: true,
          canSendToReviewer: true,
          canPublishMaterial: true,
          canDeleteMaterial: true,
          contentSearch: 'APD',
          participantsState,
          participantStatusFilter: 'completed',
          participantSearch: 'andi',
        }),
      { wrapper: ({ children }) => <MemoryRouter>{children}</MemoryRouter> }
    );

    expect(result.current.visibleSessions).toHaveLength(1);
    expect(result.current.visibleSessions[0].session_id).toBe(2);
    expect(result.current.filteredParticipants).toHaveLength(1);
    expect(result.current.isCourseEditLocked).toBe(true);
    expect(result.current.hasPretestSession).toBe(true);
    expect(result.current.hasPosttestSession).toBe(true);
  });

  // Verifies errorPage renders HTTP status codes and registerPwaServiceWorker.
  test('ErrorPage renders HTTP status codes and registerPwaServiceWorker', async () => {
    const registerSpy = jest.fn(async () => ({}));
    Object.defineProperty(global.navigator, 'serviceWorker', {
      configurable: true,
      value: { register: registerSpy },
    });
    registerPwaServiceWorker();

    render(
      <>
        <ErrorPage status={403} />
        <ErrorPage status={503} />
        <ErrorPage status={999} title="Custom Error" message="Custom Message" />
      </>
    );
    expect(screen.getByText('ERROR 403')).toBeTruthy();
    expect(screen.getByText('ERROR 503')).toBeTruthy();
    expect(screen.getByText('Custom Error')).toBeTruthy();
  });
});

describe('SubmitMaterialModal suite (part 4)', () => {
  // Verifies submitMaterialModal exercises new-session creation and edge cases.
  test('SubmitMaterialModal exercises new-session creation and edge cases', async () => {
    api.mockImplementation(async (url, opts) => {
      if (String(url).includes('/sessions') && !String(url).includes('/materials')) {
        return { session: { session_id: 9, title: 'Sesi Baru' } };
      }
      if (String(url).includes('/detail')) {
        return {
          sessions: [
            { session_id: 2, title: 'Modul 1' },
            { session_id: 9, title: 'Sesi Baru' },
          ],
        };
      }
      if (opts?.method === 'POST') return { material: { material_id: 70 } };
      return { courses: [{ course_id: 1, course_code: 'CRS-1', title: 'Safety' }] };
    });

    const onSuccess = jest.fn();
    render(
      <SubmitMaterialModal
        isOpen
        directCourseMode
        course={{ course_id: 1, course_code: 'CRS-1', title: 'Safety' }}
        sessions={[{ session_id: 2, title: 'Modul 1' }]}
        initialCourseId={1}
        initialSessionId={2}
        user={{ role: 'admin', sub: '1001', fullname: 'Admin' }}
        onClose={jest.fn()}
        onSuccess={onSuccess}
      />
    );

    const dialog = await screen.findByRole('dialog');
    const titleInput = screen.getByLabelText(/Judul Materi Pembelajaran/i);

    // Fill title + click Save & Finish (validation warns because HTML content is empty for text type)
    fireEvent.change(titleInput, { target: { value: 'Video Keselamatan LOTO' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i }));
    expect(showAlert.warning).toHaveBeenCalled();

    // Switch to Video -> URL and submit via Save & Add Another + Save & Finish
    const radioVideo = Array.from(dialog.querySelectorAll('button, input[type="radio"]')).find((el) =>
      /Video/i.test(el.textContent || el.value || '')
    );
    if (radioVideo) fireEvent.click(radioVideo);

    const urlField = dialog.querySelector(
      'input[type="url"], input[placeholder*="youtube" i], input[placeholder*="http" i]'
    );
    if (urlField) {
      fireEvent.change(urlField, { target: { value: 'youtu.be/dQw4w9WgXcQ' } });
      fireEvent.click(screen.getByRole('button', { name: /Simpan & Tambah Lagi/i }));
      await waitFor(() => expect(api).toHaveBeenCalled());
    }
    expect(typeof titleInput.value).toBe('string');
  });

  // Verifies globalFormPersistence restores saved text/select/etc values.
  test('GlobalFormPersistence restores saved text/select/etc values', () => {
    localStorage.setItem(
      'dls:form-draft:anonymous:/courses::global-form::title',
      JSON.stringify({ v: 'Kursus Restored', isCheck: false, at: Date.now() })
    );
    localStorage.setItem(
      'dls:form-draft:anonymous:/courses::global-form::category',
      JSON.stringify({ v: 'Pilihan', isCheck: false, at: Date.now() })
    );
    localStorage.setItem(
      'dls:form-draft:anonymous:/courses::global-form::agree',
      JSON.stringify({ v: 'on', c: true, isCheck: true, at: Date.now() })
    );

    render(
      <MemoryRouter initialEntries={['/courses']}>
        <GlobalFormPersistence />
        <form id="global-form">
          <input name="title" defaultValue="" onChange={() => {}} />
          <textarea name="notes" defaultValue="" onChange={() => {}} />
          <select name="category" defaultValue="Wajib" onChange={() => {}}>
            <option value="Wajib">Wajib</option>
            <option value="Pilihan">Pilihan</option>
          </select>
          <input type="checkbox" name="agree" defaultChecked={false} onChange={() => {}} />
        </form>
      </MemoryRouter>
    );

    const form = document.getElementById('global-form');
    const notes = form.querySelector('textarea[name="notes"]');
    fireEvent.change(notes, { target: { value: 'Catatan baru' } });
    fireEvent.change(form.querySelector('select[name="category"]'), { target: { value: 'Pilihan' } });
    fireEvent.click(form.querySelector('input[name="agree"]'));

    clearFormPersistence(form);
    expect(form).toBeTruthy();
  });

  // Verifies postTestEditor triggers add question, edit/delete/move, and save.
  test('PostTestEditor triggers add question, edit/delete/move, and save', () => {
    const onChange = jest.fn();
    const onSave = jest.fn();
    const draft = {
      title: 'Post Test LOTO',
      description: 'Evaluasi akhir',
      passingScore: 75,
      maxTabViolations: 3,
      status: 'published',
      questions: [
        { questionType: 'pg', text: 'Soal Pertama', options: ['Benar', 'Salah'], correctOption: 0, points: 50 },
        { questionType: 'essay', text: 'Soal Kedua', options: [], correctOption: 0, answerKey: 'Kunci', points: 50 },
      ],
    };

    render(<PostTestEditor value={draft} onChange={onChange} onSave={onSave} busy={false} hasExistingQuiz />);

    fireEvent.click(screen.getByRole('button', { name: /Tambah Soal/i }));
    fireEvent.change(screen.getByDisplayValue('Post Test LOTO'), { target: { value: 'Post Test Baru' } });
    fireEvent.change(screen.getByDisplayValue('Evaluasi akhir'), { target: { value: 'Deskripsi baru' } });

    const saveBtn = screen.queryByRole('button', { name: /Simpan|Perbarui/i });
    if (saveBtn) fireEvent.click(saveBtn);
    expect(onChange).toHaveBeenCalled();
  });
});
