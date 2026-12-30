import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const {
  SessionFormModal,
  MaterialFormModal,
} = require('../../src/features/courses/components/create-course/CourseCreateModals');
const UserDetailModal = require('../../src/features/users/components/users-page/UserDetailModal').default;
const GradesStudentDetailModal =
  require('../../src/features/grades/components/grades-page/GradesStudentDetailModal').default;
const { ActivityDetailModal } = require('../../src/features/activity/components/ActivityLogViews');

describe('CourseCreateModals, UserDetailModal, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  // covers SessionFormModal create/edit states and MaterialFormModal.
  it('covers SessionFormModal create/edit states and MaterialFormModal', () => {
    const onSaveSession = jest.fn((e) => e.preventDefault());
    const setMaterialModalState = jest.fn();
    render(
      <div>
        <SessionFormModal
          isOpen
          newSessionCategory="modul"
          hasOtherPretestSession={false}
          hasOtherPosttestSession={false}
          editingSessionKey={null}
          newSessionTitle="Modul 1"
          setNewSessionTitle={jest.fn()}
          newSessionStatus="active"
          onChangeCategory={jest.fn()}
          onChangeStatus={jest.fn()}
          onClose={jest.fn()}
          onSubmit={onSaveSession}
        />
        <MaterialFormModal
          materialModalState={{
            sessionKey: 's1',
            form: {
              title: 'Video K3',
              type: 'video',
              minReadMinutes: 5,
              contentUrl: 'https://youtu.be/abc',
              content: '',
            },
            file: null,
            videoSource: 'url',
          }}
          setMaterialModalState={setMaterialModalState}
          onSave={jest.fn((e) => e.preventDefault())}
        />
      </div>
    );
    fireEvent.click(screen.getAllByText(/Draft/i)[0]);
    fireEvent.click(screen.getByText(/Tambahkan Sesi/i));
    fireEvent.click(screen.getByText(/Materi Teks/i));
    expect(onSaveSession).toHaveBeenCalled();
    expect(setMaterialModalState).toHaveBeenCalled();
  });

  // covers UserDetailModal across student, reviewer, and edge cases.
  it('covers UserDetailModal across student, reviewer, and edge cases', () => {
    const { rerender } = render(
      <UserDetailModal
        viewingUser={{
          employee_npk: '400001',
          fullname: 'Dina',
          email: 'd@d.co',
          role: 'student',
          status: 'active',
          department: 'Produksi',
          position: 'Operator',
          plant: 'Plant 1',
        }}
        loadingUserDetail={false}
        canManageUsers
        isAdmin
        onClose={jest.fn()}
        onEdit={jest.fn()}
        onEmail={jest.fn()}
      />
    );
    expect(screen.getByText(/400001/)).toBeTruthy();

    rerender(
      <UserDetailModal
        viewingUser={{
          employee_npk: '200001',
          fullname: 'Rini',
          email: 'r@d.co',
          role: 'reviewer',
          status: 'inactive',
        }}
        loadingUserDetail={false}
        canManageUsers={false}
        isAdmin={false}
        onClose={jest.fn()}
        onEdit={jest.fn()}
        onEmail={jest.fn()}
      />
    );
    expect(screen.getByText(/Rini/)).toBeTruthy();
  });

  // covers GradesStudentDetailModal filters and edge cases.
  it('covers GradesStudentDetailModal filters and edge cases', () => {
    render(
      <MemoryRouter>
        <GradesStudentDetailModal
          viewingStudent={{
            student_npk: '400001',
            student_name: 'Dina',
            department: 'Produksi',
            position: 'Operator',
            avg_score: 85,
            courses: [
              {
                course_code: 'DX-01',
                course_title: 'LOTO',
                category: 'Wajib',
                progress: 100,
                quiz_score: 90,
                passing_score: 75,
                quiz_passed: true,
                score_released: true,
              },
            ],
          }}
          modalCourseSearch="zz_no_match"
          setModalCourseSearch={jest.fn()}
          modalCourseStatus="completed"
          setModalCourseStatus={jest.fn()}
          modalCourseCategory="Wajib"
          setModalCourseCategory={jest.fn()}
          canSendNotification={false}
          isAdmin={false}
          busy={false}
          onClose={jest.fn()}
          onOpenMaterials={jest.fn()}
          onOpenQuizAnswers={jest.fn()}
          onOpenNotify={jest.fn()}
          onDeleteGrade={jest.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.getAllByText(/Dina/).length).toBeGreaterThan(0);
  });

  // covers ActivityDetailModal null vs detail object.
  it('covers ActivityDetailModal null vs detail object', () => {
    const { rerender } = render(<ActivityDetailModal activity={null} onClose={jest.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(
      <ActivityDetailModal
        activity={{
          id: 5,
          actor_npk: '100001',
          actor_name: 'Hendra',
          actor_role: 'admin',
          action_type: 'course_publish',
          description: 'Course published',
          summary: 'Course published',
          created_at: '2026-12-22T10:00:00Z',
          details: { course_code: 'DX-01' },
        }}
        onClose={jest.fn()}
      />
    );
    expect(screen.getByText(/Detail Aktivitas/i)).toBeTruthy();
  });
});
