import React from 'react';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Outlet } from 'react-router-dom';

let failDashboard = false;
const mock_apiMock = jest.fn(async (url) => {
  if (failDashboard) throw new Error('Backend offline');
  if (url.startsWith('/dashboard/analytics')) {
    return {
      summary: {
        activeCourses: 6,
        totalCourses: 8,
        wajibCourses: 5,
        pilihanCourses: 3,
        activeUsersTotal: 25,
        activeEmployees: 5,
        activeStudents: 20,
        activeSessions: 18,
        publishedMaterials: 42,
        avgProgress: 68,
        avgScore: 86,
        completedEnrollments: 12,
        totalEnrollments: 20,
        pendingEnrollmentRequests: 2,
      },
      sparklines: {
        labels: ['H-2', 'H-1', 'Hari ini'],
        activeCourses: [4, 5, 6],
        activeUsers: [20, 22, 25],
        activeSessions: [18, 18, 18],
        dailyActivities: [5, 7, 10],
      },
      materialPipeline: { draft: 2, pending_review: 3, approved: 1, published: 6 },
      trends: [{ date: '2026-12-22', label: '22 Des', activities: 6, studentUpdates: 4 }],
      courseBreakdown: [{ course_code: 'DX-K3-001', title: 'Safety LOTO', enrolled: 10, completed: 7, materials: 5 }],
      progressDistribution: {
        status: { active: 8, completed: 12 },
        buckets: [
          { label: '0-25%', count: 2 },
          { label: '76-100%', count: 12 },
        ],
      },
      materialTypes: [
        { type: 'pdf', label: 'PDF', count: 12 },
        { type: 'video', label: 'Video', count: 6 },
      ],
    };
  }
  if (url.startsWith('/dashboard/summary')) {
    return { summary: { active_courses: 6, active_employees: 5, active_sessions: 18 } };
  }
  if (url.startsWith('/dashboard/courses')) {
    return {
      courses: [
        {
          id: 10,
          public_id: 'c10',
          course_code: 'DX-K3-001',
          title: 'Safety LOTO',
          category: 'Wajib',
          session_count: 3,
          material_count: 8,
          review_status: 'published',
        },
      ],
    };
  }
  if (url.startsWith('/dashboard/activity')) {
    return {
      activities: [
        {
          id: 1,
          actor_name: 'Hendra',
          action: 'Mempublikasikan course Safety LOTO',
          created_at: '2026-12-22T10:00:00Z',
        },
      ],
    };
  }
  return {};
});

jest.mock('../../src/api/client', () => ({
  api: (...args) => mock_apiMock(...args),
  getAssetUrl: (p) => p || '',
}));
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: { error: jest.fn(), success: jest.fn(), confirm: jest.fn(), warning: jest.fn() },
}));
jest.mock('../../src/components/DeferredViewport', () => ({
  __esModule: true,
  default: ({ children }) => children,
}));
jest.mock('../../src/components/charts/DashboardCharts', () => ({
  ActivityTrendChart: () => <div data-testid="trend-chart" />,
  CoursePerformanceChart: () => <div data-testid="perf-chart" />,
  MaterialPipelineChart: () => <div data-testid="pipe-chart" />,
  ProgressBucketChart: () => <div data-testid="bucket-chart" />,
  MaterialTypeChart: () => <div data-testid="type-chart" />,
  KpiSparklineChart: () => <div data-testid="spark-chart" />,
}));

const DashboardPage = require('../../src/features/dashboard/DX_LMS_T_Dashboard').default;

const adminUser = {
  npk: '100001',
  role: 'admin',
  permissions: [
    'materials.review',
    'courses.create',
    'enrollments.view',
    'users.manage',
    'quizzes.view',
    'grades.view',
  ],
};

describe('DashboardPage analytics, window switching, and edge cases', () => {
  afterEach(() => {
    cleanup();
    failDashboard = false;
    mock_apiMock.mockClear();
  });

  // Loads metrics and edge cases.
  it('loads metrics and edge cases', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<Outlet context={adminUser} />}>
            <Route path="/" element={<DashboardPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('68%')).toBeTruthy();
    });
    expect(await screen.findByTestId('bucket-chart')).toBeTruthy();

    fireEvent.click(screen.getByText('14 Hari'));
    await waitFor(() => {
      expect(mock_apiMock).toHaveBeenCalledWith('/dashboard/analytics?days=14');
    });

    fireEvent.click(screen.getByText('Format'));
    expect(await screen.findByTestId('type-chart')).toBeTruthy();

    act(() => {
      window.dispatchEvent(new CustomEvent('dls_activity_changed'));
    });
    await waitFor(() => {
      expect(mock_apiMock.mock.calls.length).toBeGreaterThanOrEqual(8);
    });
  });

  // Verifies shows error banner when primary dashboard analytics and summary.
  it('shows error banner when primary dashboard analytics and summary', async () => {
    failDashboard = true;
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<Outlet context={adminUser} />}>
            <Route path="/" element={<DashboardPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Backend offline');
    });
  });
});
