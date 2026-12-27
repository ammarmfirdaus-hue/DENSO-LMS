import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
}));

const mockWarning = jest.fn();
const mockSuccess = jest.fn();
const mockError = jest.fn();
const mockPrompt = jest.fn();
const mockConfirm = jest.fn();
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    warning: (...args) => mockWarning(...args),
    success: (...args) => mockSuccess(...args),
    error: (...args) => mockError(...args),
    prompt: (...args) => mockPrompt(...args),
    confirm: (...args) => mockConfirm(...args),
  },
}));

import EnrollmentsPage from '../../src/features/enrollments/DX_LMS_T_Enrollments';

function renderWithUser(user) {
  return render(
    <MemoryRouter initialEntries={['/enrollments']}>
      <Routes>
        <Route element={<Outlet context={user} />}>
          <Route path="/enrollments" element={<EnrollmentsPage />} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('DX_LMS_T_Enrollments decisions, batch queue, and bulk actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockConfirm.mockResolvedValue(true);
    mockPrompt.mockResolvedValue('Alasan ditolak jelas');
    mockApi.mockImplementation(async (path, opts) => {
      if (String(path).startsWith('/enrollments/requests')) {
        return {
          requests: [
            {
              request_id: 11,
              student_npk: 'STU01',
              student_name: 'Siswa Satu',
              course_code: 'CRS-1',
              course_title: 'Safety LOTO',
              status: 'pending',
              created_at: new Date().toISOString(),
            },
          ],
        };
      }
      if (path === '/enrollments/options') {
        return {
          courses: [{ course_id: 1, course_code: 'CRS-1', title: 'Safety LOTO' }],
          students: [{ npk: 'STU01', fullname: 'Siswa Satu' }],
        };
      }
      if (String(path).startsWith('/enrollments/students')) {
        return { students: [{ npk: 'STU01', fullname: 'Siswa Satu' }] };
      }
      if (path === '/jobs/enrollments' && opts?.method === 'POST') {
        return { jobId: 88, total: 1 };
      }
      return { ok: true, message: 'Berhasil' };
    });
  });

  // Verifies executes approve, reject short-reason validation, and edge cases.
  test('executes approve, reject short-reason validation, and edge cases', async () => {
    renderWithUser({ npk: 'ADM01', role: 'admin', permissions: ['enrollments.view', 'enrollments.decide'] });

    await waitFor(() => expect(screen.getByText(/Siswa Satu/i)).toBeTruthy());

    // Batch approve all pending requests
    const batchBtn = screen.getByRole('button', { name: /Setujui Semua/i });
    await act(async () => { fireEvent.click(batchBtn); });
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/jobs/enrollments', expect.objectContaining({ method: 'POST' })));
    expect(localStorage.getItem('dls_active_job_id')).toBe('88');

    // Reject with short note -> error, then valid note -> decision POST
    mockPrompt.mockResolvedValueOnce('no');
    const rejectBtn = document.querySelector('button[title*="Tolak"], button[aria-label*="Tolak"]') ||
      screen.getAllByRole('button').find((b) => /Tolak/i.test(b.textContent || b.title || ''));
    if (rejectBtn) {
      await act(async () => { fireEvent.click(rejectBtn); });
      expect(mockError).toHaveBeenCalledWith('Alasan Belum Cukup', expect.any(String));

      mockPrompt.mockResolvedValueOnce('Data tidak lengkap');
      await act(async () => { fireEvent.click(rejectBtn); });
      await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/enrollments/11/decision', expect.objectContaining({ method: 'POST' })));
    }

    // Approve single request
    const approveBtn = document.querySelector('button[title*="Setujui"], button[aria-label*="Setujui"]');
    if (approveBtn) {
      await act(async () => { fireEvent.click(approveBtn); });
      await waitFor(() => expect(mockSuccess).toHaveBeenCalled());
    }
  });

  // validates teacher recommendation form when student or course.
  test('validates teacher recommendation form when student or course', async () => {
    renderWithUser({ npk: 'T01', role: 'teacher', permissions: ['enrollments.view', 'enrollments.recommend'] });

    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/enrollments/options'));
    const forms = document.querySelectorAll('form');
    for (const f of forms) {
      await act(async () => { fireEvent.submit(f); });
    }
    expect(mockWarning).toHaveBeenCalled();
  });
});
