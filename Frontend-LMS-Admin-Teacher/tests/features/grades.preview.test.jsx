import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Outlet } from 'react-router-dom';

const { mock_apiMock, mock_fetchApiMock, mock_alertMock, mock_xlsxMock, mock_orgUnitsMock } = {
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
            score_released: false,
            ready_for_release: true,
            pending_release_attempts: 1,
            total_attempts: 1,
            ungraded_manual_count: 0,
            invalid_weight_quiz_count: 0,
            completed_materials: 2,
            total_materials: 2,
          },
        ],
      };
    }
    if (u.includes('/materials'))
      return { materials: [{ material_id: 1, title: 'Modul PDF', completed: true, is_completed: 1 }] };
    return { ok: true };
  }),
  mock_fetchApiMock: jest.fn(async () => ({
    ok: true,
    headers: { get: () => 'image/png' },
    blob: async () => new Blob(['img'], { type: 'image/png' }),
  })),
  mock_alertMock: {
    error: jest.fn(),
    success: jest.fn(),
    info: jest.fn(),
    warning: jest.fn(),
    confirm: jest.fn(async () => true),
  },
  mock_xlsxMock: jest.fn(() => new Blob(['xlsx'])),
  mock_orgUnitsMock: { departments: ['Produksi'], getPositionsForDepartment: () => ['Operator'] },
};

jest.mock('../../src/api/client', () => ({ api: mock_apiMock, fetchApi: mock_fetchApiMock }));
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: mock_xlsxMock,
  buildStyledXlsx: mock_xlsxMock,
  formatNpkAndName: (n, f) => `${n} / ${f}`,
}));
jest.mock('../../src/utils/org-units', () => ({ useOrgUnits: () => mock_orgUnitsMock }));
jest.mock('../../src/features/grades/components/StudentOverallGradingModal', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../src/features/grades/components/StudentQuizAnswersModal', () => ({
  __esModule: true,
  default: () => null,
}));

const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades').default;
const StudentAnswerFilePreview =
  require('../../src/features/grades/components/quiz-answers/StudentAnswerFilePreview').default;

describe('GradesPage export/release/modals and StudentAnswerFilePreview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-img');
    globalThis.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    cleanup();
  });

  // covers GradesPage Excel export, Refresh button, and edge cases.
  it('covers GradesPage Excel export, Refresh button, and edge cases', async () => {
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
    fireEvent.click(screen.getByRole('button', { name: /Ekspor Excel/i }));
    fireEvent.click(screen.getByRole('button', { name: /Muat Ulang/i }));
    expect(mock_xlsxMock).toHaveBeenCalled();

    const relBtn = screen.queryByRole('button', { name: /Publikasikan Nilai/i });
    if (relBtn) fireEvent.click(relBtn);
  });

  // covers StudentAnswerFilePreview image blob load & cleanup.
  it('covers StudentAnswerFilePreview image blob load & cleanup', async () => {
    const { rerender } = render(
      <StudentAnswerFilePreview
        answer={{
          fileUrl: '/grades/answer-file/qa_1_2_0123456789abcdef.png',
          originalName: 'foto.png',
          mimeType: 'image/png',
        }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Pratinjau/i }));
    await waitFor(() => expect(mock_fetchApiMock).toHaveBeenCalled());

    rerender(
      <StudentAnswerFilePreview
        answer={{
          fileUrl: '/grades/answer-file/qa_1_2_0123456789abcdef.zip',
          originalName: 'berkas.zip',
          mimeType: 'application/zip',
        }}
      />
    );
    expect(screen.getByText(/berkas\.zip/)).toBeTruthy();
  });
});
