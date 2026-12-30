import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  resolveCourseThumbnailUrl: (p) => (p ? `/thumb/${p}` : ''),
}));

const CourseCatalogCard = require('../../src/features/courses/components/courses-page/CourseCatalogCard').default;
const UserEditModal = require('../../src/features/users/components/users-page/UserEditModal').default;

describe('CourseCatalogCard and UserEditModal', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => cleanup());

  // covers CourseCatalogCard review statuses and edge cases.
  it('covers CourseCatalogCard review statuses and edge cases', () => {
    const onAssignTrainer = jest.fn();
    const onDeleteCourse = jest.fn();
    const setAssignments = jest.fn();
    const trainers = [{ employee_npk: '300001', fullname: 'Raka' }];

    for (const review_status of ['published', 'pending_review', 'approved', 'revision_requested', 'draft']) {
      const course = {
        course_id: 1,
        public_id: 'pub-1',
        course_code: `DX-${review_status}`,
        title: `Course ${review_status}`,
        category: review_status === 'draft' ? 'Opsional' : 'Wajib',
        review_status,
        enrollment_scope: review_status === 'approved' ? 'specific' : 'all',
        target_student_count: 5,
        reviewer_name: 'Rini',
        thumbnail_path: review_status === 'published' ? 'cover.jpg' : '',
        session_count: 3,
        material_count: 4,
      };
      const { unmount } = render(
        <MemoryRouter>
          <CourseCatalogCard
            course={course}
            trainers={trainers}
            assignments={{ 1: '300001' }}
            setAssignments={setAssignments}
            canAssignTrainer
            isAdmin
            busy={false}
            onAssignTrainer={onAssignTrainer}
            onDeleteCourse={onDeleteCourse}
          />
        </MemoryRouter>
      );
      expect(screen.getByText(`Course ${review_status}`)).toBeTruthy();
      if (review_status === 'published') {
        const img = document.querySelector('img');
        if (img) fireEvent.error(img);
      }
      fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
      fireEvent.click(screen.getByLabelText(`Hapus course Course ${review_status}`));
      unmount();
    }
    expect(onAssignTrainer).toHaveBeenCalledTimes(5);
    expect(onDeleteCourse).toHaveBeenCalledTimes(5);
  });

  // covers UserEditModal reviewer warning and edge cases.
  it('covers UserEditModal reviewer warning and edge cases', () => {
    const onSubmit = jest.fn((e) => e.preventDefault());
    const onUploadAvatar = jest.fn();
    const onRemoveAvatar = jest.fn();
    const setEditTarget = jest.fn();

    render(
      <UserEditModal
        editTarget={{
          employee_npk: '200001',
          fullname: 'Rini',
          email: 'r@d.co',
          role: 'reviewer',
          status: 'inactive',
          active_reviews: 2,
          avatar_path: '/av.webp',
          department: 'CustomDept',
          position: 'CustomPos',
          plant: 'CustomPlant',
          birth_date: '1995-05-05',
        }}
        setEditTarget={setEditTarget}
        editRole="reviewer"
        setEditRole={jest.fn()}
        editStatus="inactive"
        setEditStatus={jest.fn()}
        editDept="CustomDept"
        setEditDept={jest.fn()}
        currentUser={{ npk: '100001', role: 'admin' }}
        isAdmin
        activeReviewers={[{ employee_npk: '200002', fullname: 'Budi', active_reviews: 0 }]}
        departments={[{ department_id: 1, name: 'Produksi' }]}
        getPositionsForDepartment={() => [{ position_id: 1, name: 'Operator' }]}
        plants={[{ plant_id: 1, name: 'Plant 1' }]}
        busy={false}
        uploadingTargetAvatar={false}
        onUploadAvatar={onUploadAvatar}
        onRemoveAvatar={onRemoveAvatar}
        onSubmit={onSubmit}
      />
    );
    expect(screen.getByText(/tugas review aktif/i)).toBeTruthy();
    const fileInput = document.querySelector('input[type="file"]');
    fireEvent.change(fileInput, { target: { files: [new File(['png'], 'av.png', { type: 'image/png' })] } });
    fireEvent.click(screen.getByTitle('Hapus foto profil'));
    fireEvent.submit(document.getElementById('edit-user-account-form'));
    expect(onUploadAvatar).toHaveBeenCalled();
    expect(onRemoveAvatar).toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalled();
  });
});
