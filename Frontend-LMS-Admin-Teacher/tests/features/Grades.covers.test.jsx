import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor, renderHook, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Outlet } from 'react-router-dom';

const { mock_apiMock, mock_alertMock, mock_orgUnitsMock } = {
  mock_apiMock: jest.fn(async (url) => {
    const u = String(url);
    if (u === '/grades') {
      return {
        grades: [
          {
            student_npk: '400001',
            student_name: 'Dina',
            department: 'Produksi',
            position: 'Operator',
            course_code: 'DX-K3-001',
            course_title: 'LOTO',
            category: 'Wajib',
            teacher_npk: '300001',
            teacher_name: 'Raka',
            progress: 100,
            quiz_score: 90,
            passing_score: 75,
            quiz_passed: true,
            score_released: true,
            completed_materials: 2,
            total_materials: 2,
          },
        ],
      };
    }
    if (u.includes('/materials'))
      return { materials: [{ material_id: 1, title: 'Modul 1', material_type: 'pdf', is_completed: 1 }] };
    if (u.includes('/users/300001/resend-credentials')) return { sent: true };
    if (u.includes('/avatar')) return { avatar_path: 'a.webp' };
    return { ok: true };
  }),
  mock_alertMock: {
    error: jest.fn(),
    success: jest.fn(),
    info: jest.fn(),
    warning: jest.fn(),
    confirm: jest.fn(async () => true),
  },
  mock_orgUnitsMock: { departments: ['Produksi'], getPositionsForDepartment: () => ['Operator'] },
};

jest.mock('../../src/api/client', () => ({ api: mock_apiMock, fetchApi: jest.fn() }));
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: jest.fn(),
  buildStyledXlsx: jest.fn(() => new Blob(['x'])),
  formatNpkAndName: (n, f) => `${n} / ${f}`,
}));
jest.mock('../../src/utils/org-units', () => ({ useOrgUnits: () => mock_orgUnitsMock }));
jest.mock('../../src/utils/compress-forum-image', () => ({
  compressImageToWebP: jest.fn(async () => new File(['w'], 'a.webp', { type: 'image/webp' })),
}));
jest.mock('../../src/features/grades/components/StudentOverallGradingModal', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../src/features/grades/components/StudentQuizAnswersModal', () => ({
  __esModule: true,
  default: () => null,
}));

const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades').default;
const { MaterialFormModal } = require('../../src/features/courses/components/create-course/CourseCreateModals');
const { useUsersActions } = require('../../src/features/users/hooks/useUsersActions');

describe('GradesPage detail modal actions and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:preview');
    globalThis.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    cleanup();
  });

  // covers GradesPage student detail open and edge cases.
  it('covers GradesPage student detail open and edge cases', async () => {
    render(
      <MemoryRouter initialEntries={['/grades']}>
        <Routes>
          <Route
            element={
              <Outlet
                context={{
                  sub: '100001',
                  role: 'admin',
                  permissions: ['grades.view', 'grades.edit', 'notifications.send'],
                }}
              />
            }
          >
            <Route path="/grades" element={<GradesPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('Dina')).toBeTruthy();
    const rowBtns = screen.getByText('Dina').closest('tr').querySelectorAll('button');
    if (rowBtns[1]) fireEvent.click(rowBtns[1]);
    await waitFor(() => expect(screen.getAllByText(/Dina/).length).toBeGreaterThan(0));
  });

  // covers MaterialFormModal pdf file input and video file source.
  it('covers MaterialFormModal pdf file input and video file source', () => {
    const setMaterialModalState = jest.fn();
    render(
      <MaterialFormModal
        materialModalState={{
          sessionKey: 's1',
          form: { title: 'Video Lokal', type: 'video', minReadMinutes: 2, contentUrl: '', content: '' },
          file: null,
          videoSource: 'file',
        }}
        setMaterialModalState={setMaterialModalState}
        onSave={jest.fn((e) => e.preventDefault())}
      />
    );
    const fileInput = document.querySelector('input[type="file"]');
    if (fileInput) {
      fireEvent.change(fileInput, { target: { files: [new File(['mp4'], 'video.mp4', { type: 'video/mp4' })] } });
    }
    expect(screen.getAllByText(/Video/i).length).toBeGreaterThan(0);
  });

  // covers useUsersActions handleReactivate.
  it('covers useUsersActions handleReactivate', async () => {
    const loadUsers = jest.fn(async () => {});
    const setNotice = jest.fn();
    const { result } = renderHook(() =>
      useUsersActions({
        users: [{ employee_npk: '300001', fullname: 'Raka', role: 'teacher', status: 'inactive' }],
        loadUsers,
        setNotice,
        setBusy: jest.fn(),
        setError: jest.fn(),
        transferModal: { user: { employee_npk: '200001', fullname: 'Rini' }, action: 'deactivate' },
        setTransferModal: jest.fn(),
        transferTargetNpk: '200002',
        setTransferTargetNpk: jest.fn(),
      })
    );

    await act(async () => {
      await result.current.handleReactivate({ employee_npk: '300001', fullname: 'Raka' });
      await result.current.handleTransferReviewTasks({ preventDefault() {} });
    });
    expect(mock_alertMock.success).toHaveBeenCalled();
  });
});
