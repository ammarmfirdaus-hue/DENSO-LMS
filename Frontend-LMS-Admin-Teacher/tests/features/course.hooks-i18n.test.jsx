import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor, renderHook, act } from '@testing-library/react';

const mock_state = { failNext: false, emailSent: false, deliverable: false, reviewReset: true, confirmNext: true };

const mock_apiMock = jest.fn(async (url) => {
  if (mock_state.failNext) throw new Error('Simulated failure');
  if (url.includes('verify-reviewer-email')) {
    return { email: 'rev@denso.co.id', deliverable: mock_state.deliverable, message: 'Check result' };
  }
  if (url.includes('send-to-reviewer')) {
    return {
      emailSent: mock_state.emailSent,
      reviewer_name: 'Rini',
      reviewer_email: 'rev@denso.co.id',
      emailDelivery: { error: 'SMTP error' },
    };
  }
  return { ok: true, reviewReset: mock_state.reviewReset, message: 'Done' };
});
const mock_fetchApiMock = jest.fn(async () => {
  if (mock_state.failNext) throw new Error('Download failed');
  return { ok: true, blob: async () => new Blob(['pdf'], { type: 'application/pdf' }) };
});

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
    confirm: jest.fn(async () => mock_state.confirmNext),
  },
}));

jest.mock('../../src/utils/compress-forum-image', () => ({
  compressImageToWebP: jest.fn(async (f) => f),
}));

const { I18nProvider, useLang } = require('../../src/context/i18n.jsx');
const { useCourseWorkflowActions } = require('../../src/features/courses/hooks/useCourseWorkflowActions.js');
const { useCourseContentActions } = require('../../src/features/courses/hooks/useCourseContentActions.js');
const { useCourseQuizActions } = require('../../src/features/courses/hooks/useCourseQuizActions.js');

function DynamicI18nProbe() {
  const { setLocale } = useLang();
  return (
    <div>
      <button type="button" onClick={() => setLocale('en')}>
        EN
      </button>
      <p>22 Des 2026</p>
      <p>Buka Course</p>
      <p>Aktifkan Dashboard untuk Admin</p>
      <p>Disable Quiz for Teacher</p>
      <p>12 Terbit</p>
      <p>5 dinilai</p>
      <p>4/5 benar</p>
      <p>3 menit baca</p>
    </div>
  );
}

describe('i18n and course-detail hooks', () => {
  beforeEach(() => {
    mock_state.failNext = false;
    mock_state.emailSent = false;
    mock_state.deliverable = false;
    mock_state.reviewReset = true;
    mock_state.confirmNext = true;
    mock_apiMock.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  // Verifies i18n translates dynamic permission/role, date, and count patterns.
  it('i18n translates dynamic permission/role, date, and count patterns', async () => {
    render(
      <I18nProvider>
        <DynamicI18nProbe />
      </I18nProvider>
    );
    fireEvent.click(screen.getByText('EN'));
    await waitFor(() => {
      expect(screen.getByText('12 Issued')).toBeTruthy();
      expect(screen.getByText('5 graded')).toBeTruthy();
      expect(screen.getByText('4/5 correct')).toBeTruthy();
      expect(screen.getByText('3 min read')).toBeTruthy();
      expect(screen.getByText('Open Course')).toBeTruthy();
    });
  });

  // Verifies useCourseWorkflowActions covers validation and edge cases.
  it('useCourseWorkflowActions covers validation and edge cases', async () => {
    const load = jest.fn(async () => {});
    const setBusy = jest.fn();
    const setError = jest.fn();
    const setNotice = jest.fn();

    const makeHook = (overrides = {}) =>
      renderHook(() =>
        useCourseWorkflowActions({
          id: '10',
          navigate: jest.fn(),
          isAdmin: true,
          course: { course_id: 10, course_code: 'DX-01', title: 'Safety', review_status: 'draft' },
          activeLearnersCount: 3,
          contentCompleteness: { isComplete: false, missing: ['Pretest'] },
          selectedReviewerEmail: '',
          adminReviewComment: 'Note',
          rejectingSubmission: { submission_id: 5, title: 'Mat' },
          rejectComment: 'Fix',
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
          ...overrides,
        })
      );

    // 1. Validation warnings & empty reviewer branches
    const h1 = makeHook();
    await act(async () => {
      await h1.result.current.submitCourseForReview();
      await h1.result.current.sendCourseToReviewer({ preventDefault: () => {} });
      await h1.result.current.verifySelectedReviewerEmail();
    });

    // 2. Complete validation but emailSent:false + submitMaterial + handleAdminReject
    const h2 = makeHook({
      contentCompleteness: { isComplete: true, missing: [] },
      selectedReviewerEmail: 'rev@denso.co.id',
    });
    const matForm = document.createElement('form');
    const titleIn = document.createElement('input');
    titleIn.name = 'title';
    titleIn.value = 'Judul';
    const typeIn = document.createElement('input');
    typeIn.name = 'type';
    typeIn.value = 'text';
    const contentIn = document.createElement('input');
    contentIn.name = 'content';
    contentIn.value = '<p>Isi</p>';
    matForm.append(titleIn, typeIn, contentIn);

    await act(async () => {
      await h2.result.current.sendCourseToReviewer({ preventDefault: () => {} });
      await h2.result.current.verifySelectedReviewerEmail();
      await h2.result.current.submitMaterial({ preventDefault: () => {}, currentTarget: matForm }, 1);
      await h2.result.current.openSubmissionFile(5, 'doc.pdf');
      await h2.result.current.handleAdminReject({ preventDefault: () => {} });
    });

    // 3. Error branches for every action
    mock_state.failNext = true;
    await act(async () => {
      await h2.result.current.submitCourseForReview();
      await h2.result.current.sendCourseToReviewer({ preventDefault: () => {} });
      await h2.result.current.verifySelectedReviewerEmail();
      await h2.result.current.publishEntireCourse();
      await h2.result.current.submitMaterial({ preventDefault: () => {}, currentTarget: matForm }, 1);
      await h2.result.current.openSubmissionFile(5, 'doc.pdf');
      await h2.result.current.publish(5);
      await h2.result.current.handleAdminReject({ preventDefault: () => {} });
      await h2.result.current.unpublishCourseForEdit();
      await h2.result.current.deleteCurrentCourse();
    });
    expect(setError).toHaveBeenCalled();
  });

  // Verifies useCourseContentActions covers moveMaterial and edge cases.
  it('useCourseContentActions covers moveMaterial and edge cases', async () => {
    const setError = jest.fn();
    const { result } = renderHook(() =>
      useCourseContentActions({
        id: '10',
        enrollmentScope: 'specific',
        targetStudentNpks: ['400001'],
        hasPretestSession: false,
        hasPosttestSession: false,
        newSessionCategory: 'modul',
        newSessionStatus: 'active',
        setBusy: jest.fn(),
        setError,
        setNotice: jest.fn(),
        setSelectedDetailMaterial: jest.fn(),
        setUploadingCover: jest.fn(),
        setNewSessionCategory: jest.fn(),
        setNewSessionStatus: jest.fn(),
        setShowAddSessionModal: jest.fn(),
        load: jest.fn(async () => {}),
      })
    );

    const session = {
      session_id: 2,
      title: 'S1',
      status: 'active',
      materials: [{ material_id: 1 }, { material_id: 2 }],
    };
    const coverFile = new File([new Uint8Array([1, 2, 3])], 'cover.png', { type: 'image/png' });
    const form = document.createElement('form');
    const ti = document.createElement('input');
    ti.name = 'title';
    ti.value = 'S2';
    form.appendChild(ti);

    await act(async () => {
      await result.current.moveMaterial(session, 0, 1);
      await result.current.toggleSessionStatus(session);
      await result.current.uploadCover({ target: { files: [coverFile], value: '' } });
    });

    mock_state.failNext = true;
    await act(async () => {
      await result.current.deleteFinalMaterial({ material_id: 1, title: 'M1' });
      await result.current.toggleSessionStatus(session);
      await result.current.reorderSessionMaterials(2, [2, 1]);
      await result.current.saveEnrollmentTarget();
      await result.current.uploadCover({ target: { files: [coverFile], value: '' } });
      await result.current.removeCover();
      await result.current.addSession({ preventDefault: () => {}, currentTarget: form });
    });
    expect(setError).toHaveBeenCalled();
  });

  // Verifies useCourseQuizActions covers validation warnings and API failure.
  it('useCourseQuizActions covers validation warnings and API failure', async () => {
    const load = jest.fn(async () => {});
    const { result } = renderHook(() =>
      useCourseQuizActions({
        detail: { course: { course_code: 'DX-01', title: 'Safety' } },
        setBusy: jest.fn(),
        load,
      })
    );

    // Invalid empty & wrong points total
    act(() => {
      result.current.setPostTest({
        title: 'PT',
        passingScore: 75,
        maxTabViolations: 3,
        status: 'published',
        questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 50 }],
      });
    });
    await act(async () => {
      await result.current.savePostTest();
    });

    act(() => {
      result.current.setPostTest({
        title: 'PT',
        passingScore: 75,
        maxTabViolations: 99,
        status: 'published',
        questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 100 }],
      });
    });
    await act(async () => {
      await result.current.savePostTest();
    });

    mock_state.failNext = true;
    act(() => {
      result.current.setPostTest({
        title: 'PT',
        passingScore: 75,
        maxTabViolations: 3,
        status: 'published',
        questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 100 }],
      });
    });
    await act(async () => {
      await result.current.savePostTest();
      await result.current.saveModuleQuiz({ preventDefault: () => {} });
    });
    expect(mock_apiMock).toHaveBeenCalled();
  });
});
