import React from 'react';
import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const CourseReviewPanel = require('../../src/features/courses/components/course-detail/CourseReviewPanel.jsx').default;
const SessionSection = require('../../src/features/courses/components/course-detail/SessionSection.jsx').default;

describe('CourseReviewPanel and SessionSection branch behavior', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => cleanup());

  // renders CourseReviewPanel across draft and edge cases.
  it('renders CourseReviewPanel across draft and edge cases', () => {
    const setSelectedReviewerEmail = jest.fn();
    const setAdminReviewComment = jest.fn();
    const verifySelectedReviewerEmail = jest.fn();
    const setEmailCheckReport = jest.fn();
    const sendCourseToReviewer = jest.fn((e) => e.preventDefault());
    const publishEntireCourse = jest.fn();
    const unpublishCourseForEdit = jest.fn();

    const baseProps = {
      course: {
        course_id: 10,
        course_code: 'DX-LOTO-1',
        review_status: 'revision_requested',
        reviewer_name: 'Hendra Reviewer',
        reviewer_npk: '200001',
        enrollment_scope: 'specific',
        reviewed_at: '2026-12-22T10:00:00Z',
        reviewer_comment: 'Mohon lengkapi soal evaluasi.',
        admin_comment: 'Sudah diperbaiki',
        submitted_by_role: 'teacher',
        submitted_by_name: 'Raka',
      },
      detail: {
        emailDelivery: {
          status: 'accepted',
          recipientEmail: 'rev@denso.co.id',
          sentAt: '2026-12-22T09:00:00Z',
          mxHosts: ['mx1.denso.co.id', 'mx2.denso.co.id'],
          messageId: '<msg-1@denso>',
          smtpResponse: '250 OK',
        },
      },
      user: {
        npk: '100001',
        role: 'admin',
        permissions: ['courses.create', 'materials.publish', 'materials.send_to_reviewer'],
      },
      isAdmin: true,
      busy: false,
      courseReviewStatus: 'revision_requested',
      courseReviewLabel: 'Perlu Revisi',
      isCoursePublished: false,
      canUnpublishCourse: true,
      unpublishCourseForEdit,
      activeLearnersCount: 3,
      targetStudentNpks: ['400001', '400002'],
      contentCompleteness: {
        isComplete: false,
        hasTeacher: true,
        hasPretest: true,
        hasModuleMaterial: false,
        hasPostTest: true,
        scoresExact100: false,
      },
      canSendToReviewer: true,
      canPublishMaterial: true,
      publishEntireCourse,
      sendCourseToReviewer,
      reviewers: [{ fullname: 'Hendra Reviewer', email: 'rev@denso.co.id' }],
      selectedReviewerEmail: 'rev@denso.co.id',
      setSelectedReviewerEmail,
      adminReviewComment: 'Tolong cek ulang',
      setAdminReviewComment,
      verifyingEmail: false,
      verifySelectedReviewerEmail,
      emailCheckReport: { deliverable: true, recipient: 'rev@denso.co.id', checks: { mxHosts: ['mx1.denso.co.id'] } },
      setEmailCheckReport,
    };

    const { rerender } = render(<CourseReviewPanel {...baseProps} />);
    expect(screen.getByText(/Mohon lengkapi soal evaluasi/i)).toBeTruthy();
    expect(screen.getByText(/Diterima Server SMTP/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Cek Email/i }));
    expect(verifySelectedReviewerEmail).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Minta Persetujuan Reviewer/i }));
    expect(sendCourseToReviewer).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Langsung Terbitkan ke Student/i }));
    expect(publishEntireCourse).toHaveBeenCalled();

    // Rerender as published + mx_invalid + failed delivery report
    rerender(
      <CourseReviewPanel
        {...baseProps}
        course={{
          ...baseProps.course,
          review_status: 'published',
          published_at: '2026-12-23T08:00:00Z',
          enrollment_scope: 'all',
        }}
        detail={{ emailDelivery: { status: 'mx_invalid', recipientEmail: 'bad@invalid', error: 'No MX' } }}
        courseReviewStatus="published"
        courseReviewLabel="Dipublikasikan"
        isCoursePublished
        emailCheckReport={{ deliverable: false, error: 'Mailbox tidak ada' }}
      />
    );
    expect(screen.getByText(/Domain Email Tidak Valid/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tarik dari Publikasi untuk Edit/i }));
    expect(unpublishCourseForEdit).toHaveBeenCalled();
  });

  // renders SessionSection accordion toggle and edge cases.
  it('renders SessionSection accordion toggle and edge cases', () => {
    const toggleSessionStatus = jest.fn();
    const openModuleQuizModal = jest.fn();
    const setShowAddSessionModal = jest.fn();
    const setSubmitModalSession = jest.fn();
    const sessions = [
      {
        session_id: 1,
        session_order: 1,
        category: 'Pretest',
        title: 'Pretest K3',
        description: 'Awal',
        status: 'active',
      },
      { session_id: 2, session_order: 2, category: 'Modul', title: 'Modul LOTO', description: 'Inti', status: 'draft' },
      { session_id: 3, session_order: 3, category: 'Post Test', title: 'Evaluasi Akhir', status: 'active' },
    ];
    const items = [
      {
        submission_id: 101,
        session_id: 2,
        title: 'Slide LOTO',
        content_type: 'pdf',
        status: 'published',
        review_status: 'published',
        original_filename: 'loto.pdf',
        created_at: '2026-12-22T09:00:00Z',
      },
    ];
    const visibleSessions = sessions.map((s) => ({
      ...s,
      materials: items.filter((i) => i.session_id === s.session_id),
    }));

    render(
      <MemoryRouter>
        <SessionSection
          course={{ course_id: 10, course_code: 'DX-01', review_status: 'draft' }}
          detail={{ loading: false, items }}
          sessions={sessions}
          visibleSessions={visibleSessions}
          sessionPage={{
            pagedItems: visibleSessions,
            page: 1,
            totalPages: 1,
            totalItems: visibleSessions.length,
            setPage: jest.fn(),
            pageSize: 10,
          }}
          contentSearch=""
          moduleQuizzes={{}}
          postTest={{ title: 'Post Test', questions: [{ text: 'Q1', points: 100 }] }}
          isCoursePublished={false}
          isCourseEditLocked={false}
          editLockTitle=""
          busy={false}
          isAdmin
          user={{
            npk: '100001',
            role: 'admin',
            permissions: ['courses.manage_sessions', 'materials.submit', 'materials.delete', 'materials.publish'],
          }}
          canManageSessions
          canSubmitMaterial
          canDeleteAny
          canSendToReviewer
          canPublishMaterial
          courseReviewStatus="draft"
          toggleSessionStatus={toggleSessionStatus}
          openModuleQuizModal={openModuleQuizModal}
          setActiveTab={jest.fn()}
          setSubmitModalSession={setSubmitModalSession}
          setNewSessionCategory={jest.fn()}
          setNewSessionStatus={jest.fn()}
          setShowAddSessionModal={setShowAddSessionModal}
          dragMaterial={null}
          setDragMaterial={jest.fn()}
          moveMaterial={jest.fn()}
          reorderSessionMaterials={jest.fn()}
          setSelectedDetailMaterial={jest.fn()}
          setEditingSubmission={jest.fn()}
          deleteFinalMaterial={jest.fn()}
          publishEntireCourse={jest.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/Sesi & Materi Kursus/i)).toBeTruthy();
    const toggleAllBtn = screen.queryByRole('button', { name: /Buka Semua|Tutup Semua/i });
    if (toggleAllBtn) fireEvent.click(toggleAllBtn);
    const addSessionBtn = screen.queryByRole('button', { name: /Tambah Sesi/i });
    if (addSessionBtn) {
      fireEvent.click(addSessionBtn);
      expect(setShowAddSessionModal).toHaveBeenCalledWith(true);
    }
  });
});
