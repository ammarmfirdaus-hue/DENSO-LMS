import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor, renderHook, act } from '@testing-library/react';

const { mock_apiMock, mock_alertMock } = {
  mock_apiMock: jest.fn(async (url) => {
    if (url.includes('/all-quiz-attempts')) {
      return {
        attempts: [
          {
            attempt_id: 101,
            course_code: 'DX-01',
            course_title: 'LOTO',
            quiz_title: 'Pretest',
            exam_label: 'Pretest',
            score_released: true,
            ungraded_manual_count: 0,
            invalid_weight: false,
            score: 85,
          },
          {
            attempt_id: 102,
            course_code: 'DX-01',
            course_title: 'LOTO',
            quiz_title: 'Post Test',
            exam_label: 'Post Test',
            score_released: false,
            ungraded_manual_count: 0,
            invalid_weight: false,
            score: 90,
          },
        ],
      };
    }
    return { releasedAttempts: 1, releasedCourses: 1 };
  }),
  mock_alertMock: { error: jest.fn(), success: jest.fn(), warning: jest.fn(), confirm: jest.fn(async () => true) },
};

jest.mock('../../src/api/client', () => ({ api: mock_apiMock }));
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/features/quizzes/components/PostTestEditor', () => ({
  resolveQuizImageUrl: (p) => (p ? `/resolved/${p}` : ''),
}));
jest.mock('../../src/features/reviewer/utils/reviewerUtils', () => ({
  MaterialPreviewRenderer: ({ item }) =>
    require('react').createElement('div', { 'data-testid': 'rev-preview' }, item.title),
  roleLabel: (r) => (r === 'admin' ? 'Admin' : 'Teacher'),
  statusLabel: { pending_review: 'Menunggu Review', approved: 'Disetujui' },
}));

const {
  CourseMaterialDetailModal,
  GradesNotifyModal,
} = require('../../src/features/grades/components/grades-page/GradesMaterialAndNotifyModals');
const ReviewerCourseDetail = require('../../src/features/reviewer/components/ReviewerCourseDetail').default;
const { useOverallGradingState } = require('../../src/features/grades/hooks/useOverallGradingState');

describe('reviewer portal, grade modals, and overall grading hook', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => cleanup());

  // covers CourseMaterialDetailModal loading, error, and edge cases.
  it('covers CourseMaterialDetailModal loading, error, and edge cases', () => {
    const onClose = jest.fn();
    const course = {
      student_name: 'Dina',
      student_npk: '400001',
      course_title: 'LOTO',
      course_code: 'DX-01',
      progress: 50,
    };

    const { rerender } = render(
      <CourseMaterialDetailModal
        materialDetailCourse={course}
        materialDetailLoading
        materialDetailError=""
        materialDetailData={null}
        onClose={onClose}
      />
    );
    expect(screen.getByText(/Memuat rincian waktu/i)).toBeTruthy();

    rerender(
      <CourseMaterialDetailModal
        materialDetailCourse={course}
        materialDetailLoading={false}
        materialDetailError="Gagal muat"
        materialDetailData={null}
        onClose={onClose}
      />
    );
    expect(screen.getByText(/Gagal muat/)).toBeTruthy();

    rerender(
      <CourseMaterialDetailModal
        materialDetailCourse={course}
        materialDetailLoading={false}
        materialDetailError=""
        materialDetailData={{
          enrollment: {
            enrollment_status: 'completed',
            progress: 100,
            course_opened_at: '2026-12-01T08:00:00Z',
            completed_at: '2026-12-02T09:00:00Z',
          },
          summary: { completedMaterials: 2, totalMaterials: 3, inProgressMaterials: 1, notStartedMaterials: 0 },
          materials: [
            {
              material_id: 1,
              session_title: 'Sesi 1',
              material_title: 'Video',
              material_type: 'video',
              progress_status: 'completed',
              opened_at: '2026-12-01T08:00:00Z',
              completed_at: '2026-12-01T08:15:00Z',
              reading_seconds: 300,
            },
            {
              material_id: 2,
              session_title: 'Sesi 1',
              material_title: 'PDF',
              material_type: 'pdf',
              progress_status: 'in_progress',
              opened_at: '2026-12-01T08:20:00Z',
              reading_seconds: 60,
            },
            {
              material_id: 3,
              session_title: 'Sesi 2',
              material_title: 'Teks',
              material_type: 'text',
              progress_status: 'not_started',
            },
          ],
        }}
        onClose={onClose}
      />
    );
    expect(screen.getByText('Video')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Tutup/i })[0]);
    expect(onClose).toHaveBeenCalled();

    rerender(
      <CourseMaterialDetailModal
        materialDetailCourse={course}
        materialDetailLoading={false}
        materialDetailError=""
        materialDetailData={{ enrollment: {}, materials: [] }}
        onClose={onClose}
      />
    );
    expect(screen.getByText(/Belum ada materi aktif/i)).toBeTruthy();
  });

  // covers GradesNotifyModal form rendering and submission.
  it('covers GradesNotifyModal form rendering and submission', () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn((e) => e.preventDefault());
    const setSendEmail = jest.fn();

    render(
      <GradesNotifyModal
        notifying={{
          student_name: 'Dina',
          student_npk: '400001',
          course_title: 'LOTO',
          course_code: 'DX-01',
          score: null,
        }}
        sendEmail={false}
        setSendEmail={setSendEmail}
        busy={false}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    );
    fireEvent.click(screen.getByLabelText(/Kirim juga melalui email/i));
    expect(setSendEmail).toHaveBeenCalledWith(true);
    fireEvent.submit(screen.getByRole('button', { name: /Kirim Pesan/i }).closest('form'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Batal/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // covers ReviewerCourseDetail empty, pending review, and edge cases.
  it('covers ReviewerCourseDetail empty, pending review, and edge cases', () => {
    const setActiveMaterial = jest.fn();
    const onPreviewMaterial = jest.fn();
    const setComment = jest.fn();
    const onDecide = jest.fn();

    const { rerender } = render(
      <ReviewerCourseDetail
        overview={null}
        activeMaterial={null}
        setActiveMaterial={setActiveMaterial}
        onPreviewMaterial={onPreviewMaterial}
        comment=""
        setComment={setComment}
        busy={false}
        onDecide={onDecide}
      />
    );
    expect(screen.getByText(/Pilih course untuk ditinjau/i)).toBeTruthy();

    const baseOverview = {
      course: {
        course_id: 9,
        course_code: 'DX-09',
        title: 'Kaizen',
        category: 'Pilihan',
        enrollment_scope: 'specific',
        review_status: 'pending_review',
        submitted_by_name: 'Admin',
        submitted_by_role: 'admin',
        assigned_trainer_name: 'Raka',
        assigned_trainer_npk: '300001',
        updated_at: '2026-12-20T09:00:00Z',
        admin_comment: 'Mohon tinjau modul 1',
      },
      targetStudents: [{ npk: '400001' }],
      sessions: [
        { session_id: 1, session_category: 'pretest', title: 'Pretest', materials: [] },
        {
          session_id: 2,
          session_category: 'modul',
          title: 'Modul',
          materials: [{ material_id: 10, title: 'Video LOTO', material_type: 'video' }],
        },
        { session_id: 3, session_category: 'posttest', title: 'Post Test', materials: [] },
      ],
      moduleQuizzes: {
        1: {
          passing_score: 70,
          max_tab_violations: 3,
          questions: [{ question_id: 1, text: 'Q1', options: ['Ya', 'Tidak'], correct_option: 0, points: 100 }],
        },
      },
      quiz: {
        passingScore: 75,
        maxTabViolations: 2,
        questions: [
          {
            id: 1,
            questionText: 'Final Q',
            imagePath: 'q1.png',
            options: ['A', 'B'],
            correctOptionIndex: 0,
            points: 100,
          },
        ],
      },
    };

    rerender(
      <ReviewerCourseDetail
        overview={baseOverview}
        activeMaterial={{ material_id: 10, title: 'Video LOTO', material_type: 'video' }}
        setActiveMaterial={setActiveMaterial}
        onPreviewMaterial={onPreviewMaterial}
        fileUrl="/files/v.mp4"
        comment="Revisi slide kedua"
        setComment={setComment}
        busy={false}
        onDecide={onDecide}
      />
    );
    expect(screen.getByTestId('rev-preview')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tutup Pratinjau/i }));
    expect(setActiveMaterial).toHaveBeenCalledWith(null);
    fireEvent.change(screen.getByPlaceholderText(/Tuliskan hasil evaluasi/i), {
      target: { value: 'Perlu detail lagi' },
    });
    expect(setComment).toHaveBeenCalledWith('Perlu detail lagi');
    fireEvent.click(screen.getByRole('button', { name: /Minta Revisi Course/i }));
    fireEvent.click(screen.getByRole('button', { name: /Setujui Course/i }));
    expect(onDecide).toHaveBeenCalledWith('rejected');
    expect(onDecide).toHaveBeenCalledWith('approved');

    rerender(
      <ReviewerCourseDetail
        overview={{
          ...baseOverview,
          course: { ...baseOverview.course, review_status: 'approved', reviewer_comment: 'Bagus sekali' },
          quiz: null,
        }}
        activeMaterial={null}
        setActiveMaterial={setActiveMaterial}
        onPreviewMaterial={onPreviewMaterial}
        comment=""
        setComment={setComment}
        busy={false}
        onDecide={onDecide}
      />
    );
    expect(screen.getByText(/Bagus sekali/)).toBeTruthy();
  });

  // covers useOverallGradingState loading, filtering, and edge cases.
  it('covers useOverallGradingState loading, filtering, and edge cases', async () => {
    const onOpenQuizAnswers = jest.fn();
    const onPublished = jest.fn();
    const { result } = renderHook(() =>
      useOverallGradingState({
        studentRow: {
          student_npk: '400001',
          student_name: 'Dina',
          courses: [{ course_code: 'DX-01', course_title: 'LOTO', progress: 100 }],
        },
        canEditGrades: true,
        refreshNonce: 0,
        onOpenQuizAnswers,
        onPublished,
      })
    );
    await waitFor(() => expect(result.current.attempts).toHaveLength(2));

    act(() => {
      result.current.setSearch('Post');
      result.current.setTypeFilter('posttest');
      result.current.setReleaseFilter('pending');
      result.current.toggleCourseAttempts(result.current.courseList[0], true);
      result.current.openDetail(result.current.attempts[0]);
    });
    expect(onOpenQuizAnswers).toHaveBeenCalled();

    await act(async () => {
      await result.current.handleSubmit({ preventDefault() {} });
    });
    expect(mock_apiMock).toHaveBeenCalledWith('/grades/400001/bulk-release', expect.any(Object));
    expect(onPublished).toHaveBeenCalled();
  });
});
