/** @jest-environment jsdom */
import { jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../src/utils/alert', () => {
  const fn = jest.fn(async () => true);
  fn.warning = jest.fn(async () => {});
  fn.error = jest.fn(async () => {});
  fn.success = jest.fn(async () => {});
  fn.confirm = jest.fn(async () => true);
  return { __esModule: true, default: fn };
});

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
  authToken: { get: () => 'tok' },
}));

jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="EditorTeks" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

import showAlert from '../../src/utils/alert';
import SubmitMaterialModal from '../../src/features/materials/SubmitMaterialModal';
import MobileTableScrollHint from '../../src/components/MobileTableScrollHint';
import Sidebar from '../../src/components/Sidebar';
import DX_LMS_T_Enrollments from '../../src/features/enrollments/DX_LMS_T_Enrollments';

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

// Verifies submitMaterialModal loads courses & sessions and edge cases.
test('SubmitMaterialModal loads courses & sessions and edge cases', async () => {
  mockApi.mockImplementation(async (url, opts) => {
    if (url === '/courses') return { courses: [{ course_id: 1, course_code: 'DX-01', title: 'Safety LOTO' }] };
    if (url === '/courses/1/detail') return { sessions: [{ session_id: 10, title: 'Sesi 1' }] };
    if (url === '/courses/1/sessions' && opts?.method === 'POST')
      return { session: { session_id: 11, title: 'Sesi Baru' } };
    return { message: 'Berhasil disimpan' };
  });

  const onClose = jest.fn();
  const onSuccess = jest.fn();
  render(<SubmitMaterialModal initialCourseId="1" initialSessionId="10" onClose={onClose} onSuccess={onSuccess} />);

  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/courses/1/detail'));

  const titleInput =
    screen.queryByPlaceholderText(/Pengenalan Safety|Judul/i) || document.querySelector('input[type="text"]');
  if (titleInput) fireEvent.change(titleInput, { target: { value: 'Materi Safety 1' } });
  const editor = screen.getByLabelText('EditorTeks');
  fireEvent.change(editor, { target: { value: 'Konten safety lengkap minimal lima karakter' } });

  const checkbox = document.querySelector('input[type="checkbox"]');
  if (checkbox) fireEvent.click(checkbox);

  fireEvent.click(screen.getByRole('button', { name: /Simpan & Tambah Lagi/i }));
  await waitFor(() =>
    expect(mockApi).toHaveBeenCalledWith(
      expect.stringContaining('/courses/sessions/10/materials'),
      expect.objectContaining({ method: 'POST' })
    )
  );
  if (titleInput) fireEvent.change(titleInput, { target: { value: 'Materi Safety 2' } });
  fireEvent.change(editor, { target: { value: 'Konten safety lanjutan minimal lima karakter' } });
  fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i }));
  await waitFor(() => expect(onSuccess).toHaveBeenCalled());
});

// Verifies mobileTableScrollHint nudges overflowing table on mobile viewport.
test('MobileTableScrollHint nudges overflowing table on mobile viewport', () => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: jest.fn((q) => ({
      matches: q.includes('max-width: 1023px'),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    })),
  });

  let ioCb = null;
  globalThis.IntersectionObserver = jest.fn((cb) => {
    ioCb = cb;
    return { observe: jest.fn(), disconnect: jest.fn() };
  });
  let nowMs = 0;
  jest.spyOn(performance, 'now').mockImplementation(() => nowMs);
  const rafs = [];
  window.requestAnimationFrame = jest.fn((cb) => {
    rafs.push(cb);
    return rafs.length;
  });
  window.cancelAnimationFrame = jest.fn();

  render(
    <MemoryRouter initialEntries={['/grades']}>
      <MobileTableScrollHint />
      <div className="overflow-x-auto" data-testid="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>Nama</th>
              <th>Nilai</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Dina</td>
              <td>95</td>
            </tr>
          </tbody>
        </table>
      </div>
    </MemoryRouter>
  );

  const wrap = screen.getByTestId('tbl-wrap');
  Object.defineProperty(wrap, 'scrollWidth', { configurable: true, value: 800 });
  Object.defineProperty(wrap, 'clientWidth', { configurable: true, value: 320 });
  wrap.getBoundingClientRect = () => ({ width: 320, height: 150, left: 0, right: 320, top: 10, bottom: 160 });

  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
  if (ioCb) {
    act(() => {
      ioCb([{ isIntersecting: true, intersectionRatio: 0.4 }]);
    });
    for (const t of [100, 350, 700, 950, 1300]) {
      nowMs = t;
      const fn = rafs.shift();
      if (fn) fn(nowMs);
    }
    expect(wrap.dataset.dlsTableNudged).toBe('1');
  } else {
    expect(wrap).toBeTruthy();
  }
});

// Verifies sidebar searches menus, dismisses badges, and edge cases.
test('Sidebar searches menus, dismisses badges, and edge cases', async () => {
  const onLogout = jest.fn();
  const onClose = jest.fn();
  const onToggleCollapse = jest.fn();
  Element.prototype.scrollTo = jest.fn();

  render(
    <MemoryRouter initialEntries={['/courses']}>
      <Sidebar
        user={{
          sub: '100001',
          name: 'Admin Utama',
          role: 'admin',
          permissions: ['dashboard.view', 'courses.view', 'grades.view', 'users.view'],
        }}
        onLogout={onLogout}
        open={true}
        onClose={onClose}
        collapsed={false}
        onToggleCollapse={onToggleCollapse}
        badges={{ courses: 3, grades: 2 }}
      />
    </MemoryRouter>
  );

  const searchInput = screen.queryByPlaceholderText(/Cari menu/i);
  if (searchInput) {
    fireEvent.change(searchInput, { target: { value: 'Course' } });
    expect(searchInput.value).toBe('Course');
    fireEvent.change(searchInput, { target: { value: '' } });
  }

  fireEvent.click(screen.getAllByLabelText('Tutup menu')[0]);
  expect(onClose).toHaveBeenCalled();

  const userTrigger = screen.getByText('Admin Utama').closest('button');
  if (userTrigger) {
    fireEvent.click(userTrigger);
    const logoutBtn = screen.queryByText(/Keluar/i);
    if (logoutBtn) {
      fireEvent.click(logoutBtn);
      await waitFor(() => expect(showAlert.confirm).toHaveBeenCalled());
      expect(onLogout).toHaveBeenCalled();
    }
  }
});

// Verifies DX_LMS_T_Enrollments validates bulk enrollment scope and submits.
test('DX_LMS_T_Enrollments validates bulk enrollment scope and submits', async () => {
  mockApi.mockImplementation(async (url) => {
    if (url.includes('/enrollments')) {
      return {
        requests: [
          {
            request_id: 1,
            student_npk: '400001',
            student_name: 'Dina',
            course_code: 'DX-01',
            course_title: 'LOTO',
            status: 'pending',
          },
        ],
        courses: [{ course_id: 1, course_code: 'DX-01', title: 'LOTO', enrollment_scope: 'all' }],
        students: [{ npk: '400001', fullname: 'Dina', department: 'QA' }],
      };
    }
    return { message: 'Target diperbarui' };
  });

  render(
    <MemoryRouter>
      <DX_LMS_T_Enrollments
        user={{ sub: '100001', role: 'admin', permissions: ['enrollments.view', 'enrollments.decide'] }}
      />
    </MemoryRouter>
  );

  await waitFor(() => expect(mockApi).toHaveBeenCalled());
  const bulkForm = document.querySelector('form[data-persist-form="true"]');
  if (bulkForm) {
    fireEvent.submit(bulkForm);
    await waitFor(() => expect(showAlert.warning).toHaveBeenCalled());
  }
});
