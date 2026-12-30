import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, cleanup, renderHook, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Outlet } from 'react-router-dom';

const { mock_apiMock, mock_fetchApiMock, mock_alertMock } = {
  mock_apiMock: jest.fn(),
  mock_fetchApiMock: jest.fn(),
  mock_alertMock: {
    confirm: jest.fn(async () => true),
    prompt: jest.fn(async () => 'Alasan penolakan valid'),
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
  },
};

jest.mock('../../src/api/client', () => ({
  api: mock_apiMock,
  fetchApi: mock_fetchApiMock,
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  resolveNotificationImageUrl: (u) => u || '',
}));
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/utils/xlsx-export', () => ({ buildStyledXlsx: jest.fn(() => new Blob(['xlsx'])) }));
jest.mock('../../src/utils/org-units', () => ({
  useOrgUnits: () => ({ departments: [{ name: 'QA' }], getPositionsForDepartment: () => [{ name: 'Operator' }] }),
}));
jest.mock('../../src/components/SearchableSelect', () => ({
  __esModule: true,
  default: ({ value, onChange, options = [], ariaLabel, title, placeholder }) => (
    <select
      aria-label={ariaLabel || title || placeholder || 'sel'}
      value={value || ''}
      onChange={(e) => onChange?.({ target: { value: e.target.value } })}
    >
      {(options || []).map((o) => (
        <option key={String(o.value)} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));
jest.mock('../../src/features/materials/PdfCanvasViewer', () => ({
  __esModule: true,
  default: () => <div>PdfViewerMock</div>,
}));

const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades').default;
const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments').default;
const JobsCenter = require('../../src/components/JobsCenter').default;
const StudentAnswerFilePreview =
  require('../../src/features/grades/components/quiz-answers/StudentAnswerFilePreview').default;
const { useUsersActions } = require('../../src/features/users/hooks/useUsersActions');

function wrapOutlet(el, user) {
  return render(
    <MemoryRouter initialEntries={['/page']}>
      <Routes>
        <Route element={<Outlet context={user} />}>
          <Route path="/page" element={el} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Final Polish 7', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-url');
    globalThis.URL.revokeObjectURL = jest.fn();
  });
  afterEach(() => cleanup());

  // covers GradesPage filters and edge cases.
  it('covers GradesPage filters and edge cases', async () => {
    mock_apiMock.mockImplementation(async (url, opts) => {
      if (url.startsWith('/grades/400001/DX-01/materials'))
        return {
          enrollment: { progress: 100 },
          materials: [
            {
              material_id: 1,
              session_id: 1,
              session_title: 'S1',
              material_title: 'M1',
              material_type: 'pdf',
              progress_status: 'completed',
            },
          ],
          summary: { totalMaterials: 1, completedMaterials: 1, inProgressMaterials: 0, notStartedMaterials: 0 },
        };
      if (opts?.method === 'DELETE' || opts?.method === 'POST') return { sent: true, emailQueued: 1 };
      return {
        grades: [
          {
            student_npk: '400001',
            student_name: 'Dina',
            department: 'QA',
            position: 'Operator',
            course_code: 'DX-01',
            course_title: 'Safety',
            category: 'Wajib',
            teacher_npk: '300001',
            teacher_name: 'Raka',
            enrollment_status: 'completed',
            progress: 100,
            quiz_score: 90,
            score: 88,
            pass_status: 'passed',
            latest_attempt_id: 5,
            submission_mode: 'normal',
            attempt_violation_count: 0,
            updated_at: '2026-12-01T10:00:00Z',
          },
        ],
      };
    });
    wrapOutlet(<GradesPage />, {
      sub: '100001',
      role: 'admin',
      permissions: ['grades.view', 'grades.grade', 'grades.edit', 'grades.notify', 'notifications.send'],
    });
    expect(await screen.findByText('Dina')).toBeTruthy();

    fireEvent.click(screen.getByText('Dina').closest('tr'));
    expect(await screen.findByText('Detail Nilai & Progres Student')).toBeTruthy();

    fireEvent.click(screen.getByTitle(/Lihat detail waktu buka & selesai materi/i));
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalledWith(expect.stringContaining('/materials')));

    fireEvent.click(screen.getAllByTitle(/Kirim pesan ke student/i)[0]);
    expect(await screen.findByText('Kirim Pesan ke Student')).toBeTruthy();
    fireEvent.submit(screen.getByText('Kirim Pesan ke Student').closest('dialog').querySelector('form'));
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalledWith('/grades/400001/DX-01/notify', expect.any(Object)));

    await waitFor(() => expect(screen.getAllByTitle(/Hapus nilai/i)[0].disabled).toBe(false));
    fireEvent.click(screen.getAllByTitle(/Hapus nilai/i)[0]);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalledWith('/grades/400001/DX-01', { method: 'DELETE' }));
  });

  // covers StudentAnswerFilePreview load/image/pdf/error and download.
  it('covers StudentAnswerFilePreview load/image/pdf/error and download', async () => {
    mock_fetchApiMock.mockResolvedValueOnce({
      ok: true,
      headers: { get: () => 'image/png' },
      blob: async () => new Blob(['img'], { type: 'image/png' }),
    });
    const { rerender } = render(
      <StudentAnswerFilePreview answer={{ fileUrl: '/f.png', originalName: 'ans.png', mimeType: 'image/png' }} />
    );
    fireEvent.click(screen.getByRole('button', { name: /Pratinjau|Lihat/i }));
    await waitFor(() => expect(mock_fetchApiMock).toHaveBeenCalledWith('/f.png'));

    mock_fetchApiMock.mockResolvedValue({ ok: false, headers: { get: () => 'text/plain' } });
    rerender(
      <StudentAnswerFilePreview
        key="2"
        answer={{ fileUrl: '/bad.pdf', originalName: 'bad.pdf', mimeType: 'application/pdf' }}
      />
    );
    fireEvent.click(screen.getAllByRole('button', { name: /Pratinjau|Lihat/i })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: /Unduh/i })[0]);
    await waitFor(() => expect(mock_alertMock.error).toHaveBeenCalled());
  });

  // covers JobsCenter delete, clear completed, and edge cases.
  it('covers JobsCenter delete, clear completed, and edge cases', async () => {
    window.localStorage.setItem('dls_active_job_id', '30');
    window.localStorage.setItem('dls_jobs_center_hidden', 'true');
    mock_apiMock.mockImplementation(async (url, opts) => {
      if (url === '/jobs')
        return {
          jobs: [
            {
              job_id: 30,
              status: 'stopped',
              total_items: 2,
              processed_items: 1,
              success_count: 0,
              failure_count: 1,
              results: [{ ok: false, label: 'Row1', error: 'Boom' }],
              current_item: 'Row1',
            },
            { job_id: 31, status: 'completed', total_items: 1, processed_items: 1, success_count: 1, failure_count: 0 },
          ],
        };
      if (url.includes('/resume')) throw new Error('Resume fail');
      if (opts?.method === 'DELETE') return { ok: true };
      return {
        job: {
          job_id: 30,
          status: 'stopped',
          total_items: 2,
          processed_items: 1,
          success_count: 0,
          failure_count: 1,
          results: [{ ok: false, label: 'Row1', error: 'Boom' }],
        },
      };
    });
    render(<JobsCenter />);
    expect(await screen.findByText(/Antrean #30/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Tampilkan antrean 30/i));
    expect(await screen.findByLabelText(/Lanjutkan antrean/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Lanjutkan antrean/i));
    const errOnly = screen.queryByLabelText(/Hanya gagal|Hanya error/i);
    if (errOnly) fireEvent.click(errOnly);
    const clearBtn = screen.queryByRole('button', { name: /Bersihkan/i });
    if (clearBtn) fireEvent.click(clearBtn);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalledWith('/jobs/30/resume', expect.any(Object)));
  });

  // covers EnrollmentsPage bulk validation, submit, and edge cases.
  it('covers EnrollmentsPage bulk validation, submit, and edge cases', async () => {
    mock_apiMock.mockImplementation(async (url) => {
      if (url.startsWith('/enrollments/requests'))
        return {
          requests: [
            {
              request_id: 9,
              student_name: 'Siti',
              student_npk: '400002',
              course_code: 'DX-01',
              course_title: 'Safety',
              status: 'pending',
              request_type: 'student_request',
            },
          ],
        };
      if (url === '/enrollments/options')
        return {
          courses: [{ course_code: 'DX-01', title: 'Safety', category: 'Wajib', enrollment_scope: 'all' }],
          students: [{ npk: '400002', fullname: 'Siti' }],
        };
      return { ok: true, jobId: 99, total: 1 };
    });
    wrapOutlet(<EnrollmentsPage />, {
      sub: '100001',
      role: 'admin',
      permissions: ['enrollments.view', 'enrollments.decide', 'enrollments.recommend'],
    });
    expect(await screen.findByText('Siti')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Setujui Semua/i }));
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalledWith('/jobs/enrollments', expect.any(Object)));
    fireEvent.click(screen.getAllByTitle(/Setujui/i)[0]);
    fireEvent.click(screen.getAllByTitle(/Tolak/i)[0]);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalledWith('/enrollments/9/decision', expect.any(Object)));
  });

  // covers useUsersActions transfer review tasks and sendEmail.
  it('covers useUsersActions transfer review tasks and sendEmail', async () => {
    const load = jest.fn(async () => {});
    const setBusy = jest.fn();
    const setError = jest.fn();
    const setNotice = jest.fn();
    const setTransferTarget = jest.fn();
    const setEmailTarget = jest.fn();
    mock_apiMock.mockResolvedValue({ ok: true });

    const { result, rerender } = renderHook((p) => useUsersActions(p), {
      initialProps: {
        load,
        setBusy,
        setError,
        setNotice,
        setEditTarget: jest.fn(),
        setEditAvatarFile: jest.fn(),
        setEmailTarget,
        setTransferTarget,
        transferTarget: {
          employee_npk: '200001',
          fullname: 'Rini',
          email: 'r@d.id',
          role: 'reviewer',
          pendingAction: 'deactivate',
        },
        emailTarget: { employee_npk: '400001', fullname: 'Dina' },
      },
    });
    await act(async () => {
      await result.current.handleTransferReviewTasks({
        preventDefault() {},
        currentTarget: { targetReviewerNpk: { value: '' } },
      });
      await result.current.handleTransferReviewTasks({
        preventDefault() {},
        currentTarget: { targetReviewerNpk: { value: '200002' } },
      });
    });
    expect(mock_apiMock).toHaveBeenCalledWith('/reviewers/200001/transfer-review-tasks', expect.any(Object));
    mock_apiMock.mockRejectedValueOnce(new Error('Transfer fail'));
    rerender({
      load,
      setBusy,
      setError,
      setNotice,
      setEditTarget: jest.fn(),
      setEditAvatarFile: jest.fn(),
      setEmailTarget,
      setTransferTarget,
      transferTarget: {
        employee_npk: '200001',
        fullname: 'Rini',
        email: 'r@d.id',
        role: 'reviewer',
        pendingAction: 'delete',
      },
      emailTarget: { employee_npk: '400001', fullname: 'Dina' },
    });
    await act(async () => {
      await result.current.handleTransferReviewTasks({
        preventDefault() {},
        currentTarget: { targetReviewerNpk: { value: '200002' } },
      });
    });
    expect(setError).toHaveBeenCalledWith('Transfer fail');
  });
});
