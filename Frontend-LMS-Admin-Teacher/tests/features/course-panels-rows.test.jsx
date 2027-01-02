import React from 'react';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
const CourseHeaderCard = require('../../src/features/courses/components/course-detail/CourseHeaderCard').default;
const CourseReviewPanel = require('../../src/features/courses/components/course-detail/CourseReviewPanel').default;
const ParticipantsPanel = require('../../src/features/courses/components/course-detail/ParticipantsPanel').default;
const SessionSection = require('../../src/features/courses/components/course-detail/SessionSection').default;
const MaterialRow = require('../../src/features/courses/components/course-detail/MaterialRow').default;
const SubmissionRow = require('../../src/features/courses/components/course-detail/SubmissionRow').default;

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: { error: jest.fn(), success: jest.fn(), confirm: jest.fn(async () => true), warning: jest.fn() },
}));
jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  resolveCourseThumbnailUrl: (p) => (p ? `http://127.0.0.1:3001${p}` : ''),
  getAssetUrl: (p) => p || '',
  api: jest.fn(async () => ({})),
}));

const sampleCourse = {
  course_id: 10,
  course_code: 'DX-K3-001',
  title: 'Keselamatan Kerja LOTO',
  description: 'Standar isolasi energi berbahaya.',
  category: 'Wajib',
  assigned_trainer_name: 'Budi Teacher',
  reviewer_name: 'Rini Reviewer',
  reviewer_npk: '200001',
  enrollment_scope: 'specific',
  review_status: 'published',
  reviewer_comment: 'Tambahkan contoh kasus mesin press.',
  published_at: '2026-12-20T08:00:00Z',
  thumbnail_path: '/thumb.webp',
};

const sampleMaterials = [
  {
    material_id: 1,
    title: 'Artikel LOTO',
    material_type: 'text',
    content: '<p>Panduan dasar isolasi energi</p>',
    min_read_minutes: 3,
  },
  {
    material_id: 2,
    title: 'Video Demo',
    material_type: 'video',
    content: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    min_read_minutes: 0,
  },
  {
    material_id: 3,
    title: 'Dokumen External',
    material_type: 'link',
    content: 'https://denso.co.id/loto',
    min_read_minutes: 2,
  },
];

const sampleSession = {
  session_id: 101,
  title: 'Pengenalan LOTO',
  session_category: 'modul',
  status: 'active',
  sort_order: 1,
  materials: sampleMaterials,
};

const samplePretestSession = {
  session_id: 100,
  title: 'Pretest Awal',
  session_category: 'pretest',
  status: 'active',
  sort_order: 0,
  materials: [],
};

describe('CourseHeaderCard, CourseReviewPanel & ParticipantsPanel', () => {
  afterEach(() => cleanup());

  // renders header banners, cover actions, and KPI cards.
  it('renders header banners, cover actions, and KPI cards', () => {
    const coverInputRef = { current: { click: jest.fn() } };
    const setActiveTab = jest.fn();
    const unpublishCourseForEdit = jest.fn();
    const removeCover = jest.fn();

    render(
      <MemoryRouter>
        <CourseHeaderCard
          course={sampleCourse}
          sessions={[samplePretestSession, sampleSession]}
          busy={false}
          error="Gagal sinkronisasi"
          notice="Tersimpan"
          coverImgFailed={false}
          setCoverImgFailed={jest.fn()}
          coverInputRef={coverInputRef}
          canManageCover
          uploadingCover={false}
          uploadCover={jest.fn()}
          removeCover={removeCover}
          isCourseEditLocked={false}
          isCoursePendingReview
          isCoursePublished
          editLockTitle="Terkunci"
          canUnpublishCourse
          unpublishCourseForEdit={unpublishCourseForEdit}
          activeLearnersCount={4}
          publishedCount={3}
          participantsSummary={{ total: 5, in_progress: 2, completed: 2, not_started: 1 }}
          courseReviewStatus="published"
          courseReviewLabel="Dipublikasikan"
          targetStudentNpks={['400001']}
          setActiveTab={setActiveTab}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('alert').textContent).toContain('Gagal sinkronisasi');
    expect(screen.getByRole('status').textContent).toContain('Tersimpan');
    expect(screen.getByText(/Keselamatan Kerja LOTO/)).toBeTruthy();
    fireEvent.click(screen.getByText('Hapus'));
    expect(removeCover).toHaveBeenCalled();
    fireEvent.click(screen.getByText('Tarik dari Publikasi untuk Edit'));
    expect(unpublishCourseForEdit).toHaveBeenCalled();
  });

  // renders CourseReviewPanel status cards and edge cases.
  it('renders CourseReviewPanel status cards and edge cases', () => {
    const publishEntireCourse = jest.fn();
    const sendCourseToReviewer = jest.fn((e) => e.preventDefault());
    const verifySelectedReviewerEmail = jest.fn();

    render(
      <CourseReviewPanel
        course={{ ...sampleCourse, review_status: 'approved' }}
        detail={{
          course: sampleCourse,
          reviewLinks: [
            {
              link_id: 1,
              recipient_email: 'rini@denso.co.id',
              email_delivery_status: 'accepted',
              expires_at: '2026-12-25T10:00:00Z',
            },
          ],
        }}
        user={{
          npk: '100001',
          role: 'admin',
          permissions: ['materials.review', 'materials.send_to_reviewer', 'materials.publish'],
        }}
        isAdmin
        busy={false}
        courseReviewStatus="approved"
        courseReviewLabel="Disetujui Reviewer"
        isCoursePublished={false}
        canUnpublishCourse={false}
        unpublishCourseForEdit={jest.fn()}
        activeLearnersCount={0}
        targetStudentNpks={['400001']}
        contentCompleteness={{
          ok: true,
          hasTeacher: true,
          hasPretest: true,
          hasModuleMaterial: true,
          hasPostTest: true,
          missing: [],
        }}
        canSendToReviewer
        canPublishMaterial
        publishEntireCourse={publishEntireCourse}
        sendCourseToReviewer={sendCourseToReviewer}
        reviewers={[{ employee_npk: '200001', fullname: 'Rini', email: 'rini@denso.co.id' }]}
        selectedReviewerEmail="rini@denso.co.id"
        setSelectedReviewerEmail={jest.fn()}
        adminReviewComment="Cek modul 1"
        setAdminReviewComment={jest.fn()}
        verifyingEmail={false}
        verifySelectedReviewerEmail={verifySelectedReviewerEmail}
        emailCheckReport={{
          deliverable: true,
          recipient: 'rini@denso.co.id',
          checks: { syntaxValid: true, mxValid: true, smtpConnected: true, mxHosts: ['mx.denso.co.id'] },
        }}
        setEmailCheckReport={jest.fn()}
      />
    );

    expect(screen.getByText(/Tambahkan contoh kasus mesin press/)).toBeTruthy();
    const pubBtn = screen.getByRole('button', { name: /Terbitkan Course ke Student/i });
    fireEvent.click(pubBtn);
    expect(publishEntireCourse).toHaveBeenCalled();
  });

  // renders ParticipantsPanel filters, search, and edge cases.
  it('renders ParticipantsPanel filters, search, and edge cases', () => {
    const setFilter = jest.fn();
    const setSearch = jest.fn();
    const participants = [
      {
        student_id: 1,
        npk: '400001',
        fullname: 'Dina Rahmawati',
        email: 'dina@denso.co.id',
        department: 'Produksi',
        progress: 75,
        enrollment_status: 'active',
        completed_materials: 3,
        total_materials: 4,
        score: 88,
        updated_at: '2026-12-22T09:00:00Z',
      },
    ];

    const { rerender } = render(
      <ParticipantsPanel
        participantsSummary={{ total: 1, in_progress: 1, completed: 0, not_started: 0 }}
        participantsState={{ participants, summary: {} }}
        participantsLoading={false}
        loadParticipants={jest.fn()}
        participantStatusFilter="all"
        setParticipantStatusFilter={setFilter}
        participantSearch=""
        setParticipantSearch={setSearch}
        filteredParticipants={participants}
        participantsPage={{
          pagedItems: participants,
          page: 1,
          totalPages: 1,
          setPage: jest.fn(),
          pageSize: 10,
          setPageSize: jest.fn(),
          total: 1,
        }}
      />
    );

    expect(screen.getByText('Dina Rahmawati')).toBeTruthy();
    fireEvent.click(screen.getByText('Sedang Mengerjakan'));
    expect(setFilter).toHaveBeenCalledWith('in_progress');

    rerender(
      <ParticipantsPanel
        participantsSummary={{ total: 1, in_progress: 1, completed: 0, not_started: 0 }}
        participantsState={{ participants, summary: {} }}
        participantsLoading={false}
        loadParticipants={jest.fn()}
        participantStatusFilter="completed"
        setParticipantStatusFilter={setFilter}
        participantSearch="zzzz"
        setParticipantSearch={setSearch}
        filteredParticipants={[]}
        participantsPage={{
          pagedItems: [],
          page: 1,
          totalPages: 1,
          setPage: jest.fn(),
          pageSize: 10,
          setPageSize: 10,
          total: 0,
        }}
      />
    );
    expect(screen.getByText(/Tidak ada student yang cocok/)).toBeTruthy();
  });
});

describe('SessionSection, MaterialRow & SubmissionRow', () => {
  afterEach(() => cleanup());

  // renders SessionSection accordion, tree branches, and edge cases.
  it('renders SessionSection accordion, tree branches, and edge cases', () => {
    const toggleStatus = jest.fn();
    const moveMaterial = jest.fn();
    const setSelectedDetailMaterial = jest.fn();

    render(
      <SessionSection
        course={sampleCourse}
        detail={{ submissions: [] }}
        sessions={[samplePretestSession, sampleSession]}
        visibleSessions={[samplePretestSession, sampleSession]}
        sessionPage={{
          pagedItems: [samplePretestSession, sampleSession],
          page: 1,
          totalPages: 1,
          setPage: jest.fn(),
          pageSize: 10,
          setPageSize: jest.fn(),
          total: 2,
        }}
        contentSearch=""
        moduleQuizzes={[{ quiz_id: 7, session_id: 101, title: 'Quiz LOTO', question_count: 2 }]}
        postTest={{ questions: [{ text: 'Q1', points: 100 }] }}
        isCoursePublished={false}
        isCourseEditLocked={false}
        editLockTitle=""
        busy={false}
        isAdmin
        user={{
          npk: '100001',
          role: 'admin',
          permissions: ['courses.manage_sessions', 'materials.submit', 'courses.delete'],
        }}
        canManageSessions
        canSubmitMaterial
        canDeleteAny
        canSendToReviewer
        canPublishMaterial
        courseReviewStatus="draft"
        toggleSessionStatus={toggleStatus}
        openModuleQuizModal={jest.fn()}
        setActiveTab={jest.fn()}
        setSubmitModalSession={jest.fn()}
        setNewSessionCategory={jest.fn()}
        setNewSessionStatus={jest.fn()}
        setShowAddSessionModal={jest.fn()}
        dragMaterial={null}
        setDragMaterial={jest.fn()}
        moveMaterial={moveMaterial}
        reorderSessionMaterials={jest.fn()}
        setSelectedDetailMaterial={setSelectedDetailMaterial}
        setEditingSubmission={jest.fn()}
        deleteFinalMaterial={jest.fn()}
        publishEntireCourse={jest.fn()}
      />
    );

    expect(screen.getByText('Pengenalan LOTO')).toBeTruthy();
    expect(screen.getByText('Pretest Awal')).toBeTruthy();
    fireEvent.click(screen.getByText('Buka Semua'));
    fireEvent.click(screen.getByText('Tambah Sesi Baru'));
  });

  // renders MaterialRow reorder/detail/etc and SubmissionRow.
  it('renders MaterialRow reorder/detail/etc and SubmissionRow', () => {
    const onDetail = jest.fn();
    const onEdit = jest.fn();
    const onDelete = jest.fn();
    const onMoveDown = jest.fn();

    render(
      <div>
        <MaterialRow
          material={sampleMaterials[0]}
          materialNumber={1}
          totalMaterials={2}
          canReorder
          onMoveUp={jest.fn()}
          onMoveDown={onMoveDown}
          onDragStart={jest.fn()}
          onDropOn={jest.fn()}
          onDetail={onDetail}
          onEdit={onEdit}
          onDelete={onDelete}
          canEdit
          canDelete
        />
        <SubmissionRow
          item={{
            submission_id: 55,
            title: 'SOP LOTO Rev 2',
            status: 'pending_admin',
            material_type: 'pdf',
            submitter_name: 'Budi Teacher',
            submitted_by: '300001',
            original_file_name: 'sop.pdf',
            admin_comment: 'Cek halaman 3',
          }}
          currentUser={{ npk: '100001', role: 'admin' }}
          isAdmin
          canSendToReviewer
          canPublishMaterial
          busy={false}
          onFile={jest.fn()}
          onSendReview={jest.fn()}
          onPublish={jest.fn()}
          onEdit={jest.fn()}
          onReject={jest.fn()}
        />
      </div>
    );

    fireEvent.click(screen.getByLabelText('Turunkan urutan'));
    expect(onMoveDown).toHaveBeenCalled();
    fireEvent.click(screen.getByText('Detail'));
    expect(onDetail).toHaveBeenCalled();
    expect(screen.getByText('SOP LOTO Rev 2')).toBeTruthy();
  });
});
