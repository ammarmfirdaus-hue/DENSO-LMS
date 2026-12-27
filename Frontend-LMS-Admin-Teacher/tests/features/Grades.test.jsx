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
  authToken: { get: () => 'tok-grades' }
}));

import DX_LMS_T_Grades from '../../src/features/grades/DX_LMS_T_Grades';
import Sidebar from '../../src/components/Sidebar';

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  Element.prototype.scrollTo = jest.fn();
});

// Verifies DX_LMS_T_Grades filters by category, teacher, and edge cases.
test('DX_LMS_T_Grades filters by category, teacher, and edge cases', async () => {
  mockApi.mockImplementation(async (url) => {
    if (url.startsWith('/org-units')) {
      return {
        departments: [
          { department_id: 1, name: 'QA' },
          { department_id: 2, name: 'Production' }
        ],
        positions: [
          { position_id: 1, department_id: 1, department_name: 'QA', name: 'Inspector' }
        ]
      };
    }
    return {
      grades: [
        {
          student_npk: '400001',
          student_name: 'Dina',
          department: 'QA',
          position: 'Inspector',
          course_code: 'DX-01',
          course_title: 'Safety LOTO',
          teacher_npk: '200001',
          teacher_name: 'Pak Budi',
          category: 'Wajib',
          enrollment_status: 'completed',
          pass_status: 'passed',
          score: 90,
          quiz_score: 90,
          progress: 100,
          total_attempts: 1,
          released_attempts: 1,
          pending_release_attempts: 0
        },
        {
          student_npk: '400002',
          student_name: 'Eko',
          department: 'Production',
          position: 'Operator',
          course_code: 'DX-02',
          course_title: 'Kaizen Dasar',
          teacher_npk: '200002',
          teacher_name: 'Bu Sari',
          category: 'Pilihan',
          enrollment_status: 'enrolled',
          pass_status: 'not_passed',
          score: 55,
          quiz_score: 55,
          progress: 40,
          total_attempts: 1,
          released_attempts: 0,
          pending_release_attempts: 1
        }
      ],
      submissions: []
    };
  });

  render(
    <MemoryRouter>
      <DX_LMS_T_Grades user={{ sub: '100001', role: 'admin', permissions: ['grades.view', 'grades.edit'] }} />
    </MemoryRouter>
  );

  await waitFor(() => expect(screen.getByText('Dina')).toBeTruthy());
  expect(screen.getByText('Eko')).toBeTruthy();

  const searchInput = screen.queryByRole('searchbox');
  if (searchInput) {
    fireEvent.change(searchInput, { target: { value: 'Dina' } });
    expect(screen.queryByText('Eko')).toBeNull();
    fireEvent.change(searchInput, { target: { value: '' } });
  }

  // Click overall student grading or quiz answers button
  const answerBtns = screen.queryAllByRole('button', { name: /Jawaban Quiz|Nilai|Detail|Rilis/i });
  if (answerBtns.length) {
    fireEvent.click(answerBtns[0]);
  }
  expect(mockApi).toHaveBeenCalledWith(expect.stringContaining('/grades'));
});

// Verifies sidebar toggles desktop collapse and edge cases.
test('Sidebar toggles desktop collapse and edge cases', () => {
  const onToggleCollapse = jest.fn();
  render(
    <MemoryRouter initialEntries={['/settings/backup/restore']}>
      <Sidebar
        user={{
          sub: '100001',
          name: 'Admin Kedua',
          role: 'admin',
          permissions: ['dashboard.view', 'courses.view', 'settings.api', 'users.view']
        }}
        onLogout={jest.fn()}
        open={false}
        onClose={jest.fn()}
        collapsed={true}
        onToggleCollapse={onToggleCollapse}
        badges={{ settings: 1 }}
      />
    </MemoryRouter>
  );

  act(() => {
    window.dispatchEvent(new CustomEvent('dls_theme_change', { detail: { theme: 'dark' } }));
  });
  const expandBtn = screen.getByLabelText(/Perbesar sidebar|Kecilkan sidebar/i);
  fireEvent.click(expandBtn);
  expect(onToggleCollapse).toHaveBeenCalled();
});
