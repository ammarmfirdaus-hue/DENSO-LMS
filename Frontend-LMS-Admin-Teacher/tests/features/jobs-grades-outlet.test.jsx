import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { mock_apiMock, mock_alertMock, mock_orgUnitsMock } = {
  mock_apiMock: jest.fn(async (url) => {
    const u = String(url);
    if (u === '/jobs') {
      return {
        jobs: [
          {
            job_id: 11,
            job_type: 'bulk_enrollment',
            status: 'running',
            processed_items: 2,
            total_items: 4,
            current_item: 'Dina',
          },
          { job_id: 12, job_type: 'backup', status: 'completed', processed_items: 1, total_items: 1 },
        ],
      };
    }
    if (u === '/jobs/11') {
      return {
        job: {
          job_id: 11,
          job_type: 'bulk_enrollment',
          status: 'running',
          processed_items: 2,
          total_items: 4,
          current_item: 'Dina',
        },
        events: [{ event_id: 1, item_no: 1, item_status: 'failed', item_label: '400001', message: 'Dup' }],
      };
    }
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
    if (u.includes('/materials')) return { materials: [{ material_id: 1, title: 'Modul PDF', completed: true }] };
    return { ok: true, jobs: [] };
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
jest.mock('../../src/utils/org-units', () => ({ useOrgUnits: () => mock_orgUnitsMock }));
jest.mock('../../src/features/grades/components/StudentOverallGradingModal', () => ({
  __esModule: true,
  default: () => require('react').createElement('div', { 'data-testid': 'overall-modal-stub' }),
}));
jest.mock('../../src/features/grades/components/StudentQuizAnswersModal', () => ({
  __esModule: true,
  default: () => require('react').createElement('div', { 'data-testid': 'answers-modal-stub' }),
}));

const JobsCenter = require('../../src/components/JobsCenter').default;
const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades').default;
import { Outlet } from 'react-router-dom';

describe('Frontend JobsCenter interactions and GradesPage workflows', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  // covers JobsCenter pointer drag, keyboard nudge, and edge cases.
  it('covers JobsCenter pointer drag, keyboard nudge, and edge cases', async () => {
    window.localStorage.setItem('dls_active_job_id', '11');
    render(<JobsCenter />);
    expect(await screen.findByText(/Antrean #11/)).toBeTruthy();

    const moveBtn = screen.getByLabelText(/Pindahkan modal antrean/i);
    fireEvent.pointerDown(moveBtn, { button: 0, pointerType: 'mouse', pointerId: 1, clientX: 50, clientY: 50 });
    fireEvent.pointerMove(moveBtn, { pointerId: 1, clientX: 80, clientY: 90 });
    fireEvent.pointerUp(moveBtn, { pointerId: 1 });
    fireEvent.keyDown(moveBtn, { key: 'ArrowUp' });

    fireEvent.click(screen.getByLabelText(/Hentikan antrean/i));
    fireEvent.click(screen.getByLabelText(/Tutup modal antrean/i));
    expect(await screen.findByLabelText(/Tampilkan antrean 11/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Tampilkan antrean 11/i));
    expect(await screen.findByLabelText(/Tutup modal antrean/i)).toBeTruthy();
    expect(mock_apiMock).toHaveBeenCalledWith('/jobs/11/stop', expect.any(Object));
  });

  // covers GradesPage load, filtering, and edge cases.
  it('covers GradesPage load, filtering, and edge cases', async () => {
    const FakeOutlet = () => (
      <Outlet
        context={{ sub: '100001', role: 'admin', permissions: ['grades.view', 'grades.edit', 'notifications.send'] }}
      />
    );
    render(
      <MemoryRouter initialEntries={['/grades']}>
        <FakeOutlet />
      </MemoryRouter>
    );
    // Direct render of GradesPage inside Outlet context wrapper via React Router Routes or mocked context
    cleanup();
    const { Routes, Route } = await import('react-router-dom');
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
    const search = screen.getByPlaceholderText(/Cari/i);
    fireEvent.change(search, { target: { value: 'Dina' } });
    fireEvent.click(screen.getByText('Dina').closest('tr').querySelector('button[title], button'));
    expect(await screen.findByRole('button', { name: /Ekspor Excel/i })).toBeTruthy();
  });
});
