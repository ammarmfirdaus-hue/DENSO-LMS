import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { mock_apiMock, mock_alertMock, mock_xlsxMock } = {
  mock_apiMock: jest.fn(async (url) => {
    if (url.includes('/quiz-answers')) {
      return {
        attempts: [
          {
            attempt_id: 71,
            quiz_title: 'Post Test LOTO',
            score: 80,
            passing_score: 75,
            correct_count: 1,
            total_questions: 2,
            score_released: false,
            is_auto_submit: true,
            violation_count: 1,
            max_tab_violations: 3,
            has_manual_questions: true,
            submitted_at: '2026-12-20T08:00:00Z',
            violation_logs: [{ count: 1, reason: 'Pindah tab', at: '2026-12-20T08:01:00Z' }],
            questions: [
              { question_id: 1, question_type: 'pg', points: 50, is_correct: true, text: 'Q1', options: ['A', 'B'] },
              { question_id: 2, question_type: 'essay', points: 50, is_correct: null, text: 'Q2', answer_text: 'Isi' },
            ],
          },
        ],
      };
    }
    return { score: 100, ok: true };
  }),
  mock_alertMock: { error: jest.fn(), success: jest.fn(), warning: jest.fn(), confirm: jest.fn(async () => true) },
  mock_xlsxMock: jest.fn(),
};

jest.mock('../../src/api/client', () => ({ api: mock_apiMock, resolveNotificationImageUrl: (u) => u || '' }));
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: mock_xlsxMock,
  formatNpkAndName: (n, f) => `${n} / ${f}`,
}));
jest.mock('../../src/features/materials/submission-card/MediaCover', () => ({
  __esModule: true,
  default: ({ onPreview }) => (
    <button type="button" onClick={onPreview}>
      CoverPreview
    </button>
  ),
  STATUS_LABEL: {
    pending_admin: 'Menunggu Admin',
    pending_review: 'Sedang Review',
    approved: 'Disetujui',
    rejected: 'Ditolak',
  },
  TYPE_ICON: {},
}));
jest.mock('../../src/features/quizzes/components/PostTestEditor', () => ({ resolveQuizImageUrl: (u) => u || '' }));
jest.mock('../../src/features/grades/components/quiz-answers/StudentAnswerFilePreview', () => ({
  __esModule: true,
  default: () => <div />,
}));

const { exportCoursesExcel } = require('../../src/features/courses/services/exportCoursesExcel');
const SubmissionCard = require('../../src/features/materials/SubmissionCard').default;
const LiveToastStack = require('../../src/layouts/app-layout/LiveToastStack').default;
const {
  default: QuizEditorModal,
  blankQuestion,
} = require('../../src/features/quizzes/components/quizzes-page/QuizEditorModal');
const StudentQuizAnswersModal = require('../../src/features/grades/components/StudentQuizAnswersModal').default;
const NotificationCard = require('../../src/features/notifications/components/NotificationCard').default;
const {
  ReviewerTransferModal,
  ReviewerDetailModal,
} = require('../../src/features/reviewers/components/ReviewerWorkflowModals');
const { applyDomTreeLocale } = require('../../src/utils/i18n/domTranslator');

describe('exportCoursesExcel, SubmissionCard, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });
  afterEach(() => cleanup());

  // covers exportCoursesExcel and domTranslator roundtrip.
  it('covers exportCoursesExcel and domTranslator roundtrip', () => {
    exportCoursesExcel([
      {
        course_code: 'DX-01',
        title: 'LOTO',
        category: 'Wajib',
        review_status: 'published',
        assigned_trainer_npk: '300001',
        trainer_name: 'Raka',
        reviewer_npk: '200001',
        reviewer_name: 'Rini',
        session_count: 3,
        published_material_count: 4,
      },
      { course_code: 'DX-02', title: '5S', category: 'Opsional', review_status: 'pending_review', session_count: 2 },
      { course_code: 'DX-03', title: 'ISO', category: 'Wajib', review_status: 'draft' },
    ]);
    expect(mock_xlsxMock).toHaveBeenCalledTimes(1);

    const host = document.createElement('div');
    host.innerHTML = `<p title="Semua">Semua</p><input placeholder="Cari" /><div data-no-i18n="true">Skip</div>`;
    applyDomTreeLocale(host, 'en');
    applyDomTreeLocale(host, 'id');
    applyDomTreeLocale(host.querySelector('p').firstChild, 'en');
    expect(host.querySelector('[data-no-i18n="true"]').textContent).toBe('Skip');
  });

  // covers SubmissionCard across statuses and roles.
  it('covers SubmissionCard across statuses and roles', () => {
    const callbacks = {
      onPreview: jest.fn(),
      onEdit: jest.fn(),
      onReject: jest.fn(),
      onSendReview: jest.fn((e) => e.preventDefault()),
      onReviewerApprove: jest.fn(),
      onReviewerReject: jest.fn(),
      onPublish: jest.fn(),
      onDelete: jest.fn(),
    };
    const reviewers = [{ email: 'rev@d.co', fullname: 'Rini', position: 'QA' }];
    const items = [
      {
        submission_id: 1,
        course_id: 1,
        title: 'Mat 1',
        material_type: 'text',
        content: '<p>Teks</p>',
        status: 'pending_admin',
        submitted_by: '100001',
      },
      {
        submission_id: 2,
        course_id: 1,
        title: 'Mat 2',
        material_type: 'pdf',
        original_file_name: 'a.pdf',
        status: 'pending_review',
        submitted_by: '300001',
        reviewer_name: 'Rini',
      },
      {
        submission_id: 3,
        course_id: 1,
        title: 'Mat 3',
        material_type: 'document',
        status: 'rejected',
        submitted_by: '300001',
        reviewer_comment: 'Kurang lengkap',
        admin_comment: 'Revisi',
      },
      {
        submission_id: 4,
        course_id: 1,
        title: 'Mat 4',
        material_type: 'link',
        status: 'approved',
        submitted_by: '300001',
      },
    ];
    items.forEach((item) => {
      const { unmount } = render(
        <MemoryRouter>
          <SubmissionCard
            item={item}
            currentUser={{ npk: '300001', role: item.status === 'pending_review' ? 'reviewer' : 'admin' }}
            isAdmin={item.status !== 'pending_review'}
            canSendToReviewer={item.status !== 'pending_review'}
            canPublishMaterial
            canReviewMaterial
            reviewers={reviewers}
            busy={false}
            {...callbacks}
          />
        </MemoryRouter>
      );
      expect(screen.getByText(item.title)).toBeTruthy();
      unmount();
    });
  });

  // covers LiveToastStack, NotificationCard, and edge cases.
  it('covers LiveToastStack, NotificationCard, and edge cases', () => {
    const closeNotif = jest.fn();
    const closeAct = jest.fn();
    render(
      <MemoryRouter>
        <LiveToastStack
          notificationToast={{ count: 2, notification: { title: 'Pengumuman', message: 'Baca' } }}
          notificationToastWide
          setNotificationToastWide={jest.fn()}
          onCloseNotificationToast={closeNotif}
          activityToast={{
            count: 1,
            activity: { description: 'Impor selesai', actor_name: 'Admin', activity_type: 'job' },
          }}
          activityToastWide={false}
          setActivityToastWide={jest.fn()}
          onCloseActivityToast={closeAct}
        />
        <NotificationCard
          item={{
            notification_id: 10,
            title: 'Penting Sekali',
            message: '- Poin 1\n- Poin 2',
            category: 'announcement',
            priority: 'important',
            is_read: 0,
            sender_name: 'Admin',
            created_at: '2026-12-20T09:00:00Z',
          }}
          isExpanded
          onToggleExpand={jest.fn()}
          onMarkRead={jest.fn(async () => {})}
          onDelete={jest.fn(async () => {})}
          onOpenPopup={jest.fn()}
        />
        <ReviewerTransferModal
          transferTarget={{ employee_npk: '200001', fullname: 'Rini', active_reviews: 2, pendingAction: 'delete' }}
          reviewers={[{ employee_npk: '200002', fullname: 'Budi', status: 'active', active_reviews: 0 }]}
          busy={false}
          onClose={jest.fn()}
          onSubmit={jest.fn((e) => e.preventDefault())}
        />
        <ReviewerDetailModal
          viewingReviewer={{ employee_npk: '200001', fullname: 'Rini', status: 'active', email: 'r@d.co' }}
          onClose={jest.fn()}
          onEdit={jest.fn()}
        />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByLabelText('Tutup notifikasi'));
    fireEvent.click(screen.getByLabelText('Tutup pemberitahuan aktivitas'));
    expect(closeNotif).toHaveBeenCalled();
    expect(closeAct).toHaveBeenCalled();
  });

  // covers QuizEditorModal and StudentQuizAnswersModal save/release.
  it('covers QuizEditorModal and StudentQuizAnswersModal save/release', async () => {
    const q = blankQuestion();
    let editorState = {
      course: { course_code: 'DX-01', title: 'LOTO' },
      title: 'Post Test',
      passingScore: 75,
      maxTabViolations: 3,
      questions: [q],
    };
    const setEditor = jest.fn((upd) => {
      editorState = typeof upd === 'function' ? upd(editorState) : upd;
    });
    const onSave = jest.fn((e) => e.preventDefault());

    const qeView = render(
      <QuizEditorModal editor={editorState} setEditor={setEditor} busy={false} onClose={jest.fn()} onSave={onSave} />
    );
    fireEvent.change(screen.getByPlaceholderText(/Evaluasi akhir course/i), { target: { value: 'Quiz Baru' } });
    fireEvent.submit(screen.getByRole('dialog').querySelector('form'));
    expect(onSave).toHaveBeenCalled();
    qeView.unmount();

    render(
      <StudentQuizAnswersModal
        courseRow={{ student_npk: '400001', course_code: 'DX-01', student_name: 'Dina' }}
        canEditGrades
        onClose={jest.fn()}
        onScoreSaved={jest.fn()}
      />
    );
    expect(await screen.findByText('Post Test LOTO')).toBeTruthy();
    const benarBtns = screen.getAllByRole('button', { name: /Tandai Benar|Benar/i });
    if (benarBtns.length) fireEvent.click(benarBtns[0]);
    fireEvent.click(screen.getByRole('button', { name: /Simpan Koreksi/i }));
    await waitFor(() =>
      expect(mock_apiMock).toHaveBeenCalledWith(expect.stringContaining('/quiz-attempts/71'), expect.any(Object))
    );
  });
});
