import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

const { mock_apiMock } = {
  mock_apiMock: jest.fn(async (url) => {
    if (url === '/jobs') {
      return {
        jobs: [
          {
            job_id: 42,
            job_type: 'user_import',
            status: 'running',
            total_items: 2,
            processed_items: 1,
            current_item: 'Dina',
          },
        ],
      };
    }
    if (url.includes('/events')) {
      return {
        job: { job_id: 42, status: 'completed', total_items: 2, processed_items: 2 },
        events: [{ event_id: 1, item_label: 'Dina', item_status: 'completed' }],
      };
    }
    return { ok: true };
  }),
};

jest.mock('../../src/api/client', () => ({
  api: mock_apiMock,
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  authToken: { get: () => 'tok-1' },
}));
jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="tiny-stub" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
jest.mock('../../src/features/materials/VideoPreviewBox', () => ({
  __esModule: true,
  default: () => <div data-testid="video-box" />,
}));
jest.mock('../../src/features/quizzes/components/PostTestEditor', () => ({
  __esModule: true,
  default: () => <div data-testid="post-test-ed" />,
}));

const AttemptsReviewPanel = require('../../src/features/grades/components/overall-grading/AttemptsReviewPanel').default;
const GradesReleaseModal = require('../../src/features/grades/components/grades-page/GradesReleaseModal').default;
const NotificationComposeModal =
  require('../../src/features/notifications/components/NotificationComposeModal').default;
const {
  SessionFormModal,
  MaterialFormModal,
} = require('../../src/features/courses/components/create-course/CourseCreateModals');
const JobsCenter = require('../../src/components/JobsCenter').default;

describe('overall grading panel, modals, and JobsCenter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });
  afterEach(() => cleanup());

  // covers AttemptsReviewPanel loading, empty, and edge cases.
  it('covers AttemptsReviewPanel loading, empty, and edge cases', () => {
    const setSelectedIds = jest.fn();
    const setSearch = jest.fn();
    const setTypeFilter = jest.fn();
    const setReleaseFilter = jest.fn();
    const setFeedback = jest.fn();
    const onToggleAttempt = jest.fn();
    const onOpenDetail = jest.fn();

    const baseProps = {
      activeCourseCode: 'DX-01',
      activeCourseObj: { course_code: 'DX-01', totalExams: 0 },
      attempts: [],
      scopedAttempts: [],
      filteredAttempts: [],
      validSelectedIds: [],
      validSelectedSet: new Set(),
      setSelectedIds,
      readyCount: 0,
      search: '',
      setSearch,
      typeFilter: 'all',
      setTypeFilter,
      releaseFilter: 'all',
      setReleaseFilter,
      loading: true,
      submitAttempted: false,
      hasSelection: false,
      canEditGrades: true,
      feedback: '',
      setFeedback,
      onToggleAttempt,
      onOpenDetail,
    };

    const { rerender } = render(<AttemptsReviewPanel {...baseProps} />);
    expect(screen.getByText(/Memuat daftar ujian/i)).toBeTruthy();

    rerender(<AttemptsReviewPanel {...baseProps} loading={false} submitAttempted />);
    expect(screen.getByText(/Belum ada ujian yang dikerjakan pada DX-01/i)).toBeTruthy();

    const items = [
      {
        attempt_id: 1,
        course_code: 'DX-01',
        quiz_title: 'Pretest K3',
        exam_label: 'Pretest',
        score: 60,
        passing_score: 75,
        correct_count: 3,
        total_questions: 5,
        is_auto_submit: true,
        violation_count: 2,
        score_released: false,
        ungraded_manual_count: 1,
        invalid_weight: false,
      },
      {
        attempt_id: 2,
        course_code: 'DX-01',
        quiz_title: 'Post Test K3',
        exam_label: 'Post Test',
        score: 90,
        passing_score: 75,
        correct_count: 9,
        total_questions: 10,
        is_auto_submit: false,
        violation_count: 0,
        score_released: true,
        ungraded_manual_count: 0,
        invalid_weight: false,
      },
    ];
    rerender(
      <AttemptsReviewPanel
        {...baseProps}
        activeCourseCode="__ALL__"
        attempts={items}
        scopedAttempts={items}
        filteredAttempts={items}
        validSelectedIds={[1]}
        validSelectedSet={new Set([1])}
        hasSelection
        readyCount={1}
        loading={false}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Pilih Semua' }));
    fireEvent.click(screen.getByRole('button', { name: 'Belum Rilis' }));
    fireEvent.click(screen.getByRole('button', { name: 'Siap' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    fireEvent.change(screen.getByLabelText('Filter tipe ujian'), { target: { value: 'pretest' } });
    fireEvent.change(screen.getByLabelText('Filter status publikasi'), { target: { value: 'released' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Koreksi/i })[0]);
    expect(setSelectedIds).toHaveBeenCalled();
    expect(onOpenDetail).toHaveBeenCalled();
  });

  // covers GradesReleaseModal scopes, search, and validation UI.
  it('covers GradesReleaseModal scopes, search, and validation UI', () => {
    const setReleaseCourseScope = jest.fn();
    const setReleaseMode = jest.fn();
    const submitReleaseGrades = jest.fn((e) => e.preventDefault());
    const state = {
      releaseModalOpen: true,
      setReleaseModalOpen: jest.fn(),
      releaseCourseScope: 'selected_courses',
      setReleaseCourseScope,
      setReleaseSelectedCourses: jest.fn(),
      releaseCourseSearch: '',
      setReleaseCourseSearch: jest.fn(),
      releaseMode: 'selected',
      setReleaseMode,
      setReleaseSelectedNpks: jest.fn(),
      releaseSearch: '',
      setReleaseSearch: jest.fn(),
      releaseBusy: false,
      releaseSubmitAttempted: true,
      allEligibleReleaseCourses: [
        {
          code: 'DX-01',
          title: 'LOTO',
          readyStudents: 2,
          pendingStudents: 1,
          ungradedManualQuestions: 1,
          invalidWeightQuizCount: 0,
        },
      ],
      eligibleReleaseCourses: [
        {
          code: 'DX-01',
          title: 'LOTO',
          readyStudents: 2,
          pendingStudents: 1,
          ungradedManualQuestions: 1,
          invalidWeightQuizCount: 0,
        },
      ],
      validSelectedCourses: ['DX-01'],
      activeReleaseCourseCodes: ['DX-01'],
      allReleaseCourseStudents: [
        {
          student_npk: '400001',
          student_name: 'Dina',
          department: 'Produksi',
          pending_release_attempts: 1,
          total_attempts: 1,
          ungraded_manual_count: 1,
          ungradedCourses: ['DX-01 (1)'],
        },
      ],
      releaseCourseStudents: [
        {
          student_npk: '400001',
          student_name: 'Dina',
          department: 'Produksi',
          pending_release_attempts: 1,
          total_attempts: 1,
          ungraded_manual_count: 1,
          ungradedCourses: ['DX-01 (1)'],
        },
      ],
      validSelectedNpks: ['400001'],
      releaseValidation: {
        hasEligibleCourses: true,
        hasCourseSelection: true,
        hasStudentSelection: true,
        targetRows: [],
        uniqueTargetStudents: 1,
        invalidWeightRows: [],
        ungradedManualRows: [],
        totalUngradedManual: 1,
        pendingAttemptTotal: 1,
        totalAttemptCount: 1,
        allAlreadyReleased: false,
        blockingError: 'Masih ada soal belum dikoreksi',
      },
      submitReleaseGrades,
    };
    render(<GradesReleaseModal state={state} />);
    fireEvent.click(screen.getByText(/Semua Course/i));
    fireEvent.click(screen.getByText(/Semua Student/i));
    fireEvent.submit(screen.getByText(/1\. Cakupan Course/i).closest('form'));
    expect(setReleaseCourseScope).toHaveBeenCalledWith('all_courses');
    expect(setReleaseMode).toHaveBeenCalledWith('all');
    expect(submitReleaseGrades).toHaveBeenCalled();
  });

  // covers NotificationComposeModal role & member modes and edge cases.
  it('covers NotificationComposeModal role & member modes and edge cases', () => {
    const member = { npk: '400001', name: 'Dina', department: 'Produksi', role: 'student', email: 'd@d.co' };
    const setTargetMode = jest.fn();
    const setViewingMemberDetail = jest.fn();
    const onSubmit = jest.fn((e) => e.preventDefault());

    render(
      <NotificationComposeModal
        isOpen
        onClose={jest.fn()}
        isAdmin
        busy={false}
        onSubmit={onSubmit}
        targetMode="members"
        setTargetMode={setTargetMode}
        targetRoles={['student']}
        toggleAudience={jest.fn()}
        selectedMembers={[member]}
        membersList={[member]}
        filteredMembers={[member]}
        membersLoading={false}
        memberSearch=""
        setMemberSearch={jest.fn()}
        selectAllFilteredMembers={jest.fn()}
        deselectAllMembers={jest.fn()}
        toggleMember={jest.fn()}
        viewingMemberDetail={member}
        setViewingMemberDetail={setViewingMemberDetail}
        imageFile={{ name: 'pic.webp', size: 1024 }}
        imagePreview="blob:img"
        imageCompressing={false}
        handleImageSelect={jest.fn()}
        removeImage={jest.fn()}
        sendEmail
        setSendEmail={jest.fn()}
        showPopup
        setShowPopup={jest.fn()}
      />
    );
    expect(screen.getAllByText('Dina').length).toBeGreaterThan(0);
    fireEvent.submit(document.getElementById('send-notification-form'));
    expect(onSubmit).toHaveBeenCalled();
  });

  // covers CourseCreateModals and JobsCenter SSE/polling.
  it('covers CourseCreateModals and JobsCenter SSE/polling', async () => {
    const setMaterialModalState = jest.fn();
    render(
      <>
        <SessionFormModal
          isOpen
          editingSessionKey={null}
          newSessionCategory="modul"
          newSessionTitle="Modul 1"
          newSessionStatus="active"
          hasOtherPretestSession
          hasOtherPosttestSession={false}
          onClose={jest.fn()}
          onChangeCategory={jest.fn()}
          onChangeTitle={jest.fn()}
          onChangeStatus={jest.fn()}
          onSubmit={jest.fn((e) => e.preventDefault())}
        />
        <MaterialFormModal
          materialModalState={{
            sessionKey: 's1',
            matKey: null,
            form: { title: 'Video', type: 'text', minReadMinutes: 2, content: 'Isi' },
            file: null,
          }}
          setMaterialModalState={setMaterialModalState}
          onClose={jest.fn()}
          onSave={jest.fn((e) => e.preventDefault())}
        />
      </>
    );
    expect(screen.getByText(/Sudah ada/i)).toBeTruthy();

    class MockEventSource {
      constructor() {
        this.listeners = {};
        MockEventSource.last = this;
      }
      addEventListener(k, fn) {
        this.listeners[k] = fn;
      }
      close() {}
    }
    globalThis.EventSource = MockEventSource;
    localStorage.setItem('dls_jobs_center_hidden', 'false');
    render(<JobsCenter />);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalledWith('/jobs'));
    MockEventSource.last?.listeners?.progress?.({
      data: JSON.stringify({ status: 'completed', total_items: 2, processed_items: 2 }),
    });
    MockEventSource.last?.listeners?.item?.({
      data: JSON.stringify({ event_id: 2, item_label: 'Eko', item_status: 'failed' }),
    });
    MockEventSource.last?.listeners?.settled?.({});
  });
});
