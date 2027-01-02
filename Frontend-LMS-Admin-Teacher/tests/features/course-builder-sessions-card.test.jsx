import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mock_alertMock = { error: jest.fn(), success: jest.fn(), warning: jest.fn(), confirm: jest.fn(async () => true) };
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/components/ProfileModal', () => ({
  __esModule: true,
  default: () => <div data-testid="profile-modal" />,
}));

const Sidebar = require('../../src/components/Sidebar').default;
const JobProgressBody = require('../../src/components/jobs-center/JobProgressBody').default;
const CourseBuilderSessionsCard = require('../../src/features/courses/components/CourseBuilderSessionsCard').default;

describe('Sidebar, JobProgressBody, and CourseBuilderSessionsCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sessionStorage.clear();
    Element.prototype.scrollTo = jest.fn();
  });
  afterEach(() => cleanup());

  // covers Sidebar search, badge dismissal, and edge cases.
  it('covers Sidebar search, badge dismissal, and edge cases', async () => {
    const onLogout = jest.fn();
    const onClose = jest.fn();
    const onToggleCollapse = jest.fn();
    const user = {
      npk: '100001',
      name: 'Hendra Wijaya',
      role: 'admin',
      permissions: [
        'dashboard.view',
        'courses.view',
        'materials.view',
        'grades.view',
        'users.view',
        'roles.manage',
        'forum.view',
        'activity.view',
        'settings.api',
      ],
    };

    const { rerender } = render(
      <MemoryRouter initialEntries={['/courses?category=Wajib']}>
        <Sidebar
          user={user}
          onLogout={onLogout}
          open={false}
          onClose={onClose}
          collapsed={false}
          onToggleCollapse={onToggleCollapse}
          badges={{ courses: 2, materials: 1 }}
        />
      </MemoryRouter>
    );

    const searchInput = screen.getByPlaceholderText(/Cari menu/i);
    fireEvent.change(searchInput, { target: { value: 'course' } });
    fireEvent.change(searchInput, { target: { value: '' } });

    const profileBtn = screen.getByText('Hendra Wijaya').closest('button');
    fireEvent.click(profileBtn);
    fireEvent.click(screen.getByLabelText('Ganti Tema'));
    fireEvent.click(screen.getByText(/Edit Profil/i));
    expect(await screen.findByTestId('profile-modal')).toBeTruthy();

    fireEvent.click(profileBtn);
    fireEvent.click(screen.getByText(/Keluar dari Akun/i));
    await Promise.resolve();
    expect(onLogout).toHaveBeenCalled();

    rerender(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar
          user={{ ...user, role: 'teacher' }}
          onLogout={onLogout}
          open
          onClose={onClose}
          collapsed
          onToggleCollapse={onToggleCollapse}
          badges={{}}
        />
      </MemoryRouter>
    );
    expect(screen.getAllByLabelText('Tutup menu').length).toBeGreaterThan(0);
  });

  // covers JobProgressBody across active, completed, and edge cases.
  it('covers JobProgressBody across active, completed, and edge cases', () => {
    const setShowOnlyErrors = jest.fn();
    const onDismissBanner = jest.fn();
    const events = [
      {
        event_id: 1,
        item_no: 1,
        item_label: 'Dina',
        item_status: 'completed',
        message: 'Data demo: OK',
        created_at: '2026-12-20T09:00:00Z',
      },
      {
        event_id: 2,
        item_no: 2,
        item_label: 'Ali',
        item_status: 'failed',
        message: 'NPK duplikat',
        created_at: '2026-12-20T09:00:01Z',
      },
    ];

    const { rerender } = render(
      <JobProgressBody
        currentJob={{
          status: 'running',
          processed_items: 1,
          total_items: 2,
          current_item: 'Ali',
          success_count: 1,
          failure_count: 1,
        }}
        percent={50}
        isActive
        typedCurrent="Al"
        showOnlyErrors={false}
        setShowOnlyErrors={setShowOnlyErrors}
        controlError="Err"
        displayedEvents={events}
        events={events}
        onDismissBanner={onDismissBanner}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Lihat Kendala/i }));
    expect(setShowOnlyErrors).toHaveBeenCalled();

    for (const status of ['completed', 'completed_with_errors', 'failed', 'stopped']) {
      rerender(
        <JobProgressBody
          currentJob={{ status, processed_items: 2, total_items: 2, success_count: 1, failure_count: 1 }}
          percent={100}
          isActive={false}
          typedCurrent=""
          showOnlyErrors={false}
          setShowOnlyErrors={setShowOnlyErrors}
          controlError=""
          displayedEvents={events}
          events={events}
          onDismissBanner={onDismissBanner}
        />
      );
      fireEvent.click(screen.getByRole('button', { name: /Tutup/i }));
    }
    expect(onDismissBanner).toHaveBeenCalledTimes(4);
  });

  // covers CourseBuilderSessionsCard sessions and edge cases.
  it('covers CourseBuilderSessionsCard sessions and edge cases', () => {
    const callbacks = {
      onOpenAddSession: jest.fn(),
      onOpenEditSession: jest.fn(),
      onToggleSessionStatus: jest.fn(),
      onRemoveSession: jest.fn(),
      onOpenQuizModal: jest.fn(),
      onOpenMaterialModal: jest.fn(),
      onRemoveMaterial: jest.fn(),
      onMoveMaterial: jest.fn(),
    };
    const sessions = [
      {
        key: 's1',
        sessionCategory: 'pretest',
        title: 'Pretest',
        status: 'active',
        quiz: { questions: [{ text: 'Q1', points: 100 }] },
      },
      {
        key: 's2',
        sessionCategory: 'modul',
        title: 'Modul 1',
        status: 'active',
        hasQuiz: true,
        materials: [
          {
            key: 'm1',
            title: 'Materi Teks',
            type: 'text',
            minReadMinutes: 2,
            content: '<p>Isi <strong>LOTO</strong></p>',
          },
          { key: 'm2', title: 'Materi Video', type: 'video', minReadMinutes: 5, content: 'https://youtu.be/abc' },
        ],
        quiz: { questions: [{ text: 'Q2', points: 100 }] },
      },
      { key: 's3', sessionCategory: 'posttest', title: 'Post Test', status: 'draft', quiz: { questions: [] } },
    ];

    render(
      <CourseBuilderSessionsCard
        courseTitle="Keselamatan LOTO"
        sessions={sessions}
        filledMaterialCount={2}
        contentCompleteness={{
          hasTeacher: true,
          hasPretest: true,
          hasModuleMaterial: true,
          hasPostTest: true,
          scoresExact100: true,
        }}
        sessionCategories={[
          { id: 'pretest', label: 'Pretest' },
          { id: 'modul', label: 'Modul' },
          { id: 'posttest', label: 'Post Test' },
        ]}
        materialFiles={{ m2: { name: 'v.mp4' } }}
        normalizeQuizQuestions={(qs) => qs || []}
        {...callbacks}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Tutup Semua|Buka Semua/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tambah Sesi/i }));
    expect(callbacks.onOpenAddSession).toHaveBeenCalled();
  });
});
