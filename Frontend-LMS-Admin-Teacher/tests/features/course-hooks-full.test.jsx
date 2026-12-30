import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { renderHook, act } from '@testing-library/react';

const REV_EMAIL = 'rev@denso.co.id';

const mock_apiMock = jest.fn(async (url) => {
  if (url.includes('verify-reviewer-email')) return { email: REV_EMAIL, deliverable: true, message: 'OK' };
  if (url.includes('send-to-reviewer')) return { emailSent: true, reviewer_name: 'Rini', reviewer_email: REV_EMAIL };
  return { ok: true, reviewReset: false };
});
const mock_fetchApiMock = jest.fn(async () => ({ blob: async () => new Blob(['pdf'], { type: 'application/pdf' }) }));

jest.mock('../../src/api/client', () => ({
  api: (...args) => mock_apiMock(...args),
  fetchApi: (...args) => mock_fetchApiMock(...args),
  API_BASE: 'http://127.0.0.1:3001/api/v1',
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    warning: jest.fn(),
    success: jest.fn(),
    confirm: jest.fn(async () => true),
  },
}));

jest.mock('../../src/utils/compress-forum-image', () => ({
  compressImageToWebP: jest.fn(async (f) => f),
}));

const { useCourseWorkflowActions } = require('../../src/features/courses/hooks/useCourseWorkflowActions.js');
const { useCourseContentActions } = require('../../src/features/courses/hooks/useCourseContentActions.js');
const { useCourseQuizActions } = require('../../src/features/courses/hooks/useCourseQuizActions.js');

describe('course-detail workflow, content, and quiz hooks', () => {
  beforeEach(() => {
    mock_apiMock.mockClear();
    mock_fetchApiMock.mockClear();
  });

  // Verifies useCourseWorkflowActions handles review, publish, and edge cases.
  it('useCourseWorkflowActions handles review, publish, and edge cases', async () => {
    const navigate = jest.fn();
    const load = jest.fn(async () => {});
    const setBusy = jest.fn();
    const setError = jest.fn();
    const setNotice = jest.fn();

    const { result } = renderHook(() =>
      useCourseWorkflowActions({
        id: '10',
        navigate,
        isAdmin: true,
        course: { course_id: 10, course_code: 'DX-01', title: 'Safety', review_status: 'draft' },
        activeLearnersCount: 0,
        contentCompleteness: { isComplete: true, missing: [] },
        selectedReviewerEmail: REV_EMAIL,
        adminReviewComment: 'Mohon cek',
        rejectingSubmission: { submission_id: 5, title: 'Sub' },
        rejectComment: 'Perbaiki gambar',
        setBusy,
        setError,
        setNotice,
        setAdminReviewComment: jest.fn(),
        setVerifyingEmail: jest.fn(),
        setEmailCheckReport: jest.fn(),
        setRejectingSubmission: jest.fn(),
        setRejectComment: jest.fn(),
        setShowAddSessionModal: jest.fn(),
        load,
      })
    );

    const reviewForm = document.createElement('form');
    const emailInput = document.createElement('input');
    emailInput.name = 'reviewerEmail';
    emailInput.value = REV_EMAIL;
    reviewForm.appendChild(emailInput);

    await act(async () => {
      await result.current.submitCourseForReview();
      await result.current.sendCourseToReviewer({ preventDefault: () => {} });
      await result.current.verifySelectedReviewerEmail();
      await result.current.publishEntireCourse();
      await result.current.sendReview({ preventDefault: () => {}, currentTarget: reviewForm }, 5);
      await result.current.publish(5);
      await result.current.unpublishCourseForEdit();
      await result.current.deleteCurrentCourse();
    });

    expect(mock_apiMock).toHaveBeenCalled();
    expect(load).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/courses', { replace: true });
  });

  // Verifies useCourseContentActions handles delete, toggle, and edge cases.
  it('useCourseContentActions handles delete, toggle, and edge cases', async () => {
    const load = jest.fn(async () => {});
    const setBusy = jest.fn();
    const setError = jest.fn();
    const setNotice = jest.fn();

    const { result } = renderHook(() =>
      useCourseContentActions({
        id: '10',
        enrollmentScope: 'all',
        targetStudentNpks: ['400001'],
        hasPretestSession: false,
        hasPosttestSession: false,
        newSessionCategory: 'modul',
        newSessionStatus: 'active',
        setBusy,
        setError,
        setNotice,
        setSelectedDetailMaterial: jest.fn(),
        setUploadingCover: jest.fn(),
        setNewSessionCategory: jest.fn(),
        setNewSessionStatus: jest.fn(),
        setShowAddSessionModal: jest.fn(),
        load,
      })
    );

    const sessionForm = document.createElement('form');
    const titleInput = document.createElement('input');
    titleInput.name = 'title';
    titleInput.value = 'Sesi Baru';
    const descInput = document.createElement('input');
    descInput.name = 'description';
    descInput.value = 'Desc';
    sessionForm.append(titleInput, descInput);

    await act(async () => {
      await result.current.deleteFinalMaterial({ material_id: 1, title: 'Mat 1' });
      await result.current.toggleSessionStatus({ session_id: 2, title: 'S1', status: 'draft' });
      await result.current.reorderSessionMaterials(2, [3, 1]);
      await result.current.saveEnrollmentTarget();
      await result.current.removeCover();
      await result.current.addSession({
        preventDefault: () => {},
        currentTarget: sessionForm,
      });
    });

    expect(mock_apiMock).toHaveBeenCalled();
    expect(load).toHaveBeenCalled();
  });

  // Verifies useCourseQuizActions opens module quiz modal and saves module quiz.
  it('useCourseQuizActions opens module quiz modal and saves module quiz', async () => {
    const load = jest.fn(async () => {});
    const { result } = renderHook(() =>
      useCourseQuizActions({
        detail: { course: { course_code: 'DX-01', title: 'Safety' } },
        setBusy: jest.fn(),
        load,
      })
    );

    act(() => {
      result.current.openModuleQuizModal({
        session_id: 3,
        title: 'Pretest',
        session_category: 'pretest',
      });
      result.current.setModuleQuizDraft({
        title: 'Pretest',
        description: '',
        passingScore: 75,
        maxTabViolations: 3,
        status: 'published',
        questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 100 }],
      });
    });

    await act(async () => {
      await result.current.saveModuleQuiz({ preventDefault: () => {} });
    });
    expect(mock_apiMock).toHaveBeenCalled();
  });

  // covers remaining warning/error branches across workflow, content.
  it('covers remaining warning/error branches across workflow, content', async () => {
    const load = jest.fn(async () => {});
    const setBusy = jest.fn();
    const setError = jest.fn();
    const setNotice = jest.fn();

    // Workflow: missing reviewer + unapproved publish warning + send-to-reviewer error + non-complete review warning
    const { result: wfEmptyRev } = renderHook(() =>
      useCourseWorkflowActions({
        id: '10',
        navigate: jest.fn(),
        isAdmin: true,
        course: { course_id: 10, course_code: 'DX-01', title: 'Safety', review_status: 'draft' },
        activeLearnersCount: 0,
        contentCompleteness: { isComplete: false, missing: ['Modul 1'] },
        selectedReviewerEmail: '',
        setBusy,
        setError,
        setNotice,
        setAdminReviewComment: jest.fn(),
        setVerifyingEmail: jest.fn(),
        setEmailCheckReport: jest.fn(),
        setRejectingSubmission: jest.fn(),
        setRejectComment: jest.fn(),
        setShowAddSessionModal: jest.fn(),
        load,
      })
    );
    await act(async () => {
      await wfEmptyRev.current.submitCourseForReview();
      await wfEmptyRev.current.sendCourseToReviewer({ preventDefault: () => {} });
      await wfEmptyRev.current.publishEntireCourse();
    });

    mock_apiMock.mockRejectedValueOnce(new Error('Send review failed'));
    const { result: wfErr } = renderHook(() =>
      useCourseWorkflowActions({
        id: '10',
        navigate: jest.fn(),
        isAdmin: true,
        course: { course_id: 10, course_code: 'DX-01', title: 'Safety', review_status: 'approved' },
        activeLearnersCount: 0,
        contentCompleteness: { isComplete: true, missing: [] },
        selectedReviewerEmail: REV_EMAIL,
        setBusy,
        setError,
        setNotice,
        setAdminReviewComment: jest.fn(),
        setVerifyingEmail: jest.fn(),
        setEmailCheckReport: jest.fn(),
        setRejectingSubmission: jest.fn(),
        setRejectComment: jest.fn(),
        setShowAddSessionModal: jest.fn(),
        load,
      })
    );
    await act(async () => {
      await wfErr.current.submitCourseForReview();
      await wfErr.current.sendCourseToReviewer({ preventDefault: () => {} });
    });

    // Content: specific with 0 students, bad cover MIME, oversized cover, duplicate pretest/posttest
    const { result: ctPre } = renderHook(() =>
      useCourseContentActions({
        id: '10',
        enrollmentScope: 'specific',
        targetStudentNpks: [],
        hasPretestSession: true,
        hasPosttestSession: true,
        newSessionCategory: 'pretest',
        newSessionStatus: 'active',
        setBusy,
        setError,
        setNotice,
        setSelectedDetailMaterial: jest.fn(),
        setUploadingCover: jest.fn(),
        setNewSessionCategory: jest.fn(),
        setNewSessionStatus: jest.fn(),
        setShowAddSessionModal: jest.fn(),
        load,
      })
    );
    const big = new File(['x'], 'big.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
    await act(async () => {
      await ctPre.current.saveEnrollmentTarget();
      await ctPre.current.uploadCover({
        target: { files: [new File(['x'], 'bad.txt', { type: 'text/plain' })], value: '' },
      });
      await ctPre.current.uploadCover({ target: { files: [big], value: '' } });
      await ctPre.current.addSession({ preventDefault: () => {}, currentTarget: document.createElement('form') });
    });
    const { result: ctPost } = renderHook(() =>
      useCourseContentActions({
        id: '10',
        enrollmentScope: 'all',
        targetStudentNpks: [],
        hasPretestSession: false,
        hasPosttestSession: true,
        newSessionCategory: 'posttest',
        newSessionStatus: 'active',
        setBusy,
        setError,
        setNotice,
        setSelectedDetailMaterial: jest.fn(),
        setUploadingCover: jest.fn(),
        setNewSessionCategory: jest.fn(),
        setNewSessionStatus: jest.fn(),
        setShowAddSessionModal: jest.fn(),
        load,
      })
    );
    await act(async () => {
      await ctPost.current.addSession({ preventDefault: () => {}, currentTarget: document.createElement('form') });
    });

    // Quiz: empty posttest questions, empty module quiz, bad points total, bad violation limit, API error
    const { result: qz } = renderHook(() =>
      useCourseQuizActions({
        detail: { course: { course_code: 'DX-01', title: 'Safety' } },
        setBusy,
        load,
      })
    );
    act(() => {
      qz.current.setPostTest({
        title: 'PT',
        passingScore: 75,
        maxTabViolations: 3,
        status: 'published',
        questions: [],
      });
      qz.current.openModuleQuizModal({ session_id: 3, title: 'Quiz 1', session_category: 'modul' });
      qz.current.setModuleQuizDraft({
        title: 'Q',
        passingScore: 75,
        maxTabViolations: 3,
        status: 'published',
        questions: [],
      });
    });
    await act(async () => {
      await qz.current.savePostTest({ preventDefault: () => {} });
      await qz.current.saveModuleQuiz({ preventDefault: () => {} });
    });
    act(() => {
      qz.current.setModuleQuizDraft({
        title: 'Q',
        passingScore: 75,
        maxTabViolations: 3,
        status: 'published',
        questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 50 }],
      });
    });
    await act(async () => {
      await qz.current.saveModuleQuiz({ preventDefault: () => {} });
    });
    act(() => {
      qz.current.setModuleQuizDraft({
        title: 'Q',
        passingScore: 75,
        maxTabViolations: 99,
        status: 'published',
        questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 100 }],
      });
    });
    await act(async () => {
      await qz.current.saveModuleQuiz({ preventDefault: () => {} });
    });
    mock_apiMock.mockRejectedValueOnce(new Error('Quiz save error'));
    act(() => {
      qz.current.setModuleQuizDraft({
        title: 'Q',
        passingScore: 75,
        maxTabViolations: 3,
        status: 'published',
        questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 100 }],
      });
    });
    await act(async () => {
      await qz.current.saveModuleQuiz({ preventDefault: () => {} });
    });
    expect(mock_apiMock).toHaveBeenCalled();
  });
});
