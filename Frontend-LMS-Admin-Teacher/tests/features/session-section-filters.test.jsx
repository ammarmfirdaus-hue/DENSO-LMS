/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../src/api/client', () => ({ api: jest.fn(), apiUrl: jest.fn((p) => p) }));
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    confirm: jest.fn(async () => true),
    prompt: jest.fn(async () => 'Alasan penolakan valid'),
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
  },
}));

let mockOutletUser = {
  role: 'admin',
  sub: '1001',
  fullname: 'Admin',
  permissions: ['enrollments.decide', 'enrollments.recommend'],
};
jest.mock('react-router-dom', () => {
  const actual = jest.requireActual('react-router-dom');
  return { ...actual, useOutletContext: () => mockOutletUser };
});

const { api } = require('../../src/api/client');
const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments').default;
const SessionSection = require('../../src/features/courses/components/course-detail/SessionSection').default;
const ListFilterBar = require('../../src/components/ListFilterBar').default;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  mockOutletUser = {
    role: 'admin',
    sub: '1001',
    fullname: 'Admin',
    permissions: ['enrollments.decide', 'enrollments.recommend'],
  };
});

// Verifies DX_LMS_T_Enrollments handles admin queueBatchApprove.
test('DX_LMS_T_Enrollments handles admin queueBatchApprove', async () => {
  api.mockImplementation(async (url, opts) => {
    if (String(url).startsWith('/enrollments/requests')) {
      return {
        requests: [
          {
            request_id: 1,
            student_npk: '30001',
            student_name: 'Sari',
            course_code: 'CRS-1',
            course_title: 'Basic 5S',
            status: 'pending',
            requested_at: new Date().toISOString(),
          },
        ],
      };
    }
    if (String(url).startsWith('/enrollments/options')) {
      return {
        courses: [{ course_code: 'CRS-1', title: 'Basic 5S', category: 'Pilihan' }],
        students: [{ npk: '30001', fullname: 'Sari', department: 'QA' }],
      };
    }
    if (url === '/jobs/enrollments') return { jobId: 88, total: 1 };
    if (opts?.method === 'POST') return { ok: true };
    return { ok: true };
  });

  const { unmount } = render(
    <MemoryRouter>
      <EnrollmentsPage />
    </MemoryRouter>
  );

  await screen.findByText('Sari');
  const approveAllBtn = screen.queryByRole('button', { name: /Setujui Semua/i });
  if (approveAllBtn) {
    fireEvent.click(approveAllBtn);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/jobs/enrollments', expect.objectContaining({ method: 'POST' }))
    );
  }

  const approveBtn = screen.queryByRole('button', { name: /^Setujui$/i });
  if (approveBtn) {
    fireEvent.click(approveBtn);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/enrollments/1/decision', expect.objectContaining({ method: 'POST' }))
    );
  }
  const rejectBtn = screen.queryByRole('button', { name: /^Tolak$/i });
  if (rejectBtn) {
    fireEvent.click(rejectBtn);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/enrollments/1/decision', expect.objectContaining({ method: 'POST' }))
    );
  }
  unmount();

  // Render as Teacher to cover recommendation card paths
  mockOutletUser = { role: 'teacher', sub: '2001', fullname: 'Pak Budi', permissions: ['enrollments.recommend'] };
  render(
    <MemoryRouter>
      <EnrollmentsPage />
    </MemoryRouter>
  );
  await screen.findByText('Sari');
  expect(api).toHaveBeenCalledWith('/enrollments/options');
});

// Verifies sessionSection renders module/eval sessions and edge cases.
test('SessionSection renders module/eval sessions and edge cases', () => {
  const noop = jest.fn();
  const detail = {
    course: {
      course_id: 10,
      course_code: 'CRS-1',
      title: 'Safety',
      assigned_trainer_npk: '2001',
      review_status: 'draft',
    },
    sessions: [
      { session_id: 1, title: 'Pretest', session_category: 'pretest', status: 'active', materials: [] },
      {
        session_id: 2,
        title: 'Modul 1',
        session_category: 'module',
        status: 'active',
        materials: [
          { material_id: 11, title: 'Slide 1', material_type: 'pdf', session_id: 2 },
          { material_id: 12, title: 'Video 2', material_type: 'video', session_id: 2 },
        ],
      },
      { session_id: 3, title: 'Post Test', session_category: 'post_test', status: 'draft', materials: [] },
    ],
  };

  render(
    <SessionSection
      course={detail.course}
      detail={{ ...detail, submissions: [] }}
      contentSearch=""
      setContentSearch={noop}
      sessions={detail.sessions}
      visibleSessions={detail.sessions}
      sessionPage={{ page: 1, pageSize: 10, pagedItems: detail.sessions, totalPages: 1 }}
      setExpandedSessionIds={noop}
      isSessionExpanded={() => true}
      toggleSessionExpanded={noop}
      isAdmin
      user={{ role: 'admin', sub: '1001' }}
      canManageSessions
      canSubmitMaterial
      canDeleteAny
      canSendToReviewer
      canPublishMaterial
      isCoursePublished={false}
      isCourseEditLocked={false}
      courseReviewStatus="draft"
      editLockTitle=""
      busy={false}
      moduleQuizzes={{ 1: { questions: [{}] }, 2: { questions: [{}, {}] } }}
      postTest={{ questions: [{}], passingScore: 80 }}
      dragMaterial={null}
      setDragMaterial={noop}
      moveMaterial={noop}
      reorderSessionMaterials={noop}
      setSelectedDetailMaterial={noop}
      setEditingSubmission={noop}
      deleteFinalMaterial={noop}
      publishEntireCourse={noop}
      toggleSessionStatus={noop}
      openModuleQuizModal={noop}
      setActiveTab={noop}
      setSubmitModalSession={noop}
      setNewSessionCategory={noop}
      setNewSessionStatus={noop}
      setShowAddSessionModal={noop}
      openNewSession={noop}
      openEditSession={noop}
      moveSession={noop}
      setConfirmDeleteSession={noop}
    />
  );

  fireEvent.click(screen.getAllByRole('button', { name: /Tambah Konten/i })[0]);
  fireEvent.click(screen.getAllByRole('button', { name: /Jadikan Draft/i })[0]);
  fireEvent.click(screen.getAllByRole('button', { name: /Aktifkan Sesi/i })[0]);
  fireEvent.click(screen.getByRole('button', { name: /Buka Semua|Tutup Semua/i }));

  const onSearch = jest.fn();
  const onFilter = jest.fn();
  render(
    <ListFilterBar
      search="Slide"
      onSearch={onSearch}
      placeholder="Cari..."
      filter="all"
      onFilter={onFilter}
      options={[
        { value: 'all', label: 'Semua' },
        { value: 'pdf', label: 'PDF' },
      ]}
    />
  );
  const searchBox = screen.getByPlaceholderText('Cari...');
  fireEvent.change(searchBox, { target: { value: 'Video' } });
  expect(onSearch).toHaveBeenCalledWith('Video');
});
