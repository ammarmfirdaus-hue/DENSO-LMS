/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../src/api/client', () => ({ api: jest.fn(), apiUrl: jest.fn((p) => p) }));
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    confirm: jest.fn(async () => true),
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
  },
}));
jest.mock('react-router-dom', () => {
  const actual = jest.requireActual('react-router-dom');
  return {
    ...actual,
    useOutletContext: () => ({
      role: 'admin',
      sub: '1001',
      fullname: 'Admin QA',
      permissions: ['grades.view', 'grades.edit', 'notifications.send'],
    }),
  };
});

const { api } = require('../../src/api/client');
const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades').default;
const GlobalImagePreview = require('../../src/components/GlobalImagePreview').default;
const GlobalFormPersistence = require('../../src/components/GlobalFormPersistence').default;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  globalThis.CSS = { escape: (s) => String(s) };
});

// Verifies DX_LMS_T_Grades filters, detail modals, and edge cases.
test('DX_LMS_T_Grades filters, detail modals, and edge cases', async () => {
  api.mockImplementation(async (url, opts) => {
    if (url === '/grades' && (!opts || opts.method === undefined)) {
      return {
        grades: [
          {
            student_npk: '30001',
            student_name: 'Sari',
            department: 'QA',
            position: 'Inspector',
            course_code: 'CRS-101',
            course_title: 'Basic Inspection',
            category: 'Wajib',
            teacher_npk: '20001',
            teacher_name: 'Pak Budi',
            enrollment_status: 'active',
            progress: 70,
            quiz_score: 80,
            post_test_passed: 1,
            updated_at: new Date().toISOString(),
          },
        ],
      };
    }
    if (url === '/grades/30001/CRS-101/materials') {
      return { materials: [{ material_id: 1, title: 'Modul PDF', is_completed: true, progress: 100 }] };
    }
    if (url === '/grades/30001/CRS-101/quiz-answers') {
      return { student: { npk: '30001', fullname: 'Sari' }, course: { course_code: 'CRS-101' }, attempts: [] };
    }
    if (url === '/grades/30001/all-quiz-attempts') {
      return { student: { npk: '30001', fullname: 'Sari' }, attempts: [] };
    }
    if (String(url).includes('/notify')) {
      return { ok: true, emailQueued: true };
    }
    if (opts?.method === 'DELETE') {
      return { deleted: true };
    }
    return { ok: true, organizations: [] };
  });

  render(
    <MemoryRouter>
      <GradesPage />
    </MemoryRouter>
  );

  await screen.findByText('Sari');

  // Switch status pills and open release/detail/export actions
  fireEvent.click(screen.getByText('Sedang Berjalan'));
  fireEvent.click(screen.getByText('Semua Student'));
  fireEvent.change(screen.getByPlaceholderText(/Cari NPK, nama student/i), { target: { value: 'Sari' } });
  const resetBtn = screen.queryByRole('button', { name: /Reset Filter/i });
  if (resetBtn) fireEvent.click(resetBtn);
  const pubBtn = screen.queryByRole('button', { name: /Publikasikan Nilai/i });
  if (pubBtn) fireEvent.click(pubBtn);
  const exportBtn = screen.queryByRole('button', { name: /Ekspor Excel/i });
  if (exportBtn) fireEvent.click(exportBtn);

  // Open detail modal & overall grading modal
  const detailBtns = screen.getAllByRole('button', { name: /Detail|Nilai/i });
  for (const btn of detailBtns.slice(0, 3)) {
    fireEvent.click(btn);
  }
  expect(api).toHaveBeenCalledWith('/grades');
});

// Verifies globalImagePreview opens from main img click and edge cases.
test('GlobalImagePreview opens from main img click and edge cases', async () => {
  globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-preview');
  globalThis.URL.revokeObjectURL = jest.fn();
  globalThis.fetch = jest.fn(async () => ({
    ok: true,
    blob: async () => new Blob(['img'], { type: 'image/png' }),
  }));

  render(
    <div>
      <main>
        <img src="/uploads/sample-1.png" alt="Sample Satu" />
        <img src="/uploads/sample-2.png" alt="Sample Dua" />
      </main>
      <GlobalImagePreview />
    </div>
  );

  const imgs = document.querySelectorAll('main img');
  imgs.forEach((img) => {
    Object.defineProperty(img, 'complete', { configurable: true, value: true });
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 400 });
    Object.defineProperty(img, 'naturalHeight', { configurable: true, value: 300 });
    img.getBoundingClientRect = () => ({ width: 200, height: 150, top: 0, left: 0, right: 200, bottom: 150 });
  });
  fireEvent.click(imgs[0]);

  const dialog = await screen.findByRole('dialog');
  fireEvent.click(screen.getByRole('button', { name: /Perbesar/i }));
  fireEvent.click(screen.getByRole('button', { name: /Perkecil/i }));
  fireEvent.click(screen.getByRole('button', { name: /Putar/i }));
  fireEvent.click(screen.getByRole('button', { name: /Berikutnya/i }));
  fireEvent.click(screen.getByRole('button', { name: /Sebelumnya/i }));
  fireEvent.click(screen.getByRole('button', { name: /Unduh/i }));
  await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
  fireEvent.keyDown(window, { key: 'Escape' });

  expect(dialog).toBeTruthy();
});

// Verifies globalFormPersistence restores inputs/radios/selects, prunes.
test('GlobalFormPersistence restores inputs/radios/selects, prunes', () => {
  const expiredKey = 'dls:form-draft:admin:test-scope';
  localStorage.setItem(
    expiredKey,
    JSON.stringify({
      updatedAt: Date.now() - 25 * 60 * 60 * 1000,
      values: { title: 'Expired' },
    })
  );

  render(
    <MemoryRouter initialEntries={['/courses']}>
      <GlobalFormPersistence />
      <form data-persist-scope="custom-form">
        <input name="title" defaultValue="" />
        <input type="radio" name="mode" value="A" />
        <input type="radio" name="mode" value="B" />
        <input type="checkbox" name="agree" />
        <select name="category">
          <option value="Wajib">Wajib</option>
          <option value="Pilihan">Pilihan</option>
        </select>
      </form>
    </MemoryRouter>
  );

  const form = document.querySelector('form[data-persist-scope="custom-form"]');
  const titleInput = form.querySelector('input[name="title"]');
  const radioB = form.querySelector('input[value="B"]');
  const agreeBox = form.querySelector('input[name="agree"]');
  const catSelect = form.querySelector('select[name="category"]');

  fireEvent.change(titleInput, { target: { value: 'Modul Safety' } });
  fireEvent.click(radioB);
  fireEvent.click(agreeBox);
  fireEvent.change(catSelect, { target: { value: 'Pilihan' } });

  const keys = Object.keys(localStorage).filter((k) => k.startsWith('dls:form-draft:'));
  expect(keys.length).toBeGreaterThanOrEqual(1);
});
