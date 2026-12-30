import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  CreateReviewerModal,
  EditReviewerModal,
  EmailReviewerModal,
} from '../../src/features/reviewers/components/ReviewerAccountModals';
import SubmissionRow from '../../src/features/courses/components/course-detail/SubmissionRow';
import { I18nProvider, LangSwitcher } from '../../src/context/i18n';

describe('reviewer modals, submission row, LangSwitcher, and action-controls', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  // Verifies createReviewerModal and edge cases.
  test('CreateReviewerModal and edge cases', () => {
    const createSubmit = jest.fn((e) => e.preventDefault());
    const editSubmit = jest.fn((e) => e.preventDefault());
    const emailSubmit = jest.fn((e) => e.preventDefault());
    const setEditStatus = jest.fn();

    render(
      <>
        <CreateReviewerModal isOpen busy={false} onClose={jest.fn()} onSubmit={createSubmit} />
        <EditReviewerModal
          editTarget={{
            employee_npk: 'REV-01',
            fullname: 'Reviewer Satu',
            email: 'rev1@denso.co.id',
            status: 'active',
            active_reviews: 2,
            position: 'HRD',
            department: 'HRGA',
            phone_number: '08111',
          }}
          editStatus="inactive"
          setEditStatus={setEditStatus}
          reviewers={[
            { employee_npk: 'REV-01', fullname: 'Reviewer Satu', status: 'active', active_reviews: 2 },
            { employee_npk: 'REV-02', fullname: 'Reviewer Dua', status: 'active', active_reviews: 1 },
          ]}
          busy={false}
          onClose={jest.fn()}
          onSubmit={editSubmit}
        />
        <EmailReviewerModal
          emailTarget={{ employee_npk: 'REV-01', fullname: 'Reviewer Satu', email: 'rev1@denso.co.id' }}
          busy={false}
          onClose={jest.fn()}
          onSubmit={emailSubmit}
        />
      </>
    );

    expect(screen.getByText(/memiliki 2 tugas review aktif/i)).toBeTruthy();
    fireEvent.submit(screen.getByText('Simpan Akun Reviewer').closest('form'));
    expect(createSubmit).toHaveBeenCalledTimes(1);
    fireEvent.submit(screen.getByText('Perbarui Akun').closest('form'));
    expect(editSubmit).toHaveBeenCalledTimes(1);
    fireEvent.submit(screen.getByText('Ganti & Kirim Email').closest('form'));
    expect(emailSubmit).toHaveBeenCalledTimes(1);
  });

  // Verifies submissionRow covers teacher locked/rejected/approved states.
  test('SubmissionRow covers teacher locked/rejected/approved states', () => {
    const onFile = jest.fn();
    const onSendReview = jest.fn((e) => e.preventDefault());
    const onPublish = jest.fn();
    const onEdit = jest.fn();
    const onReject = jest.fn();

    const { rerender } = render(
      <SubmissionRow
        item={{
          submission_id: 1,
          title: 'Materi Teks',
          material_type: 'text',
          content: '<p>Konten</p>',
          status: 'pending_admin',
          submitted_by: 'TCH01',
          submitter_name: 'Teacher 1',
          reviewer_name: 'Rev 1',
          original_file_name: 'doc.pdf',
          admin_comment: 'Perlu reviewer',
          reviewer_comment: 'OK',
        }}
        currentUser={{ npk: 'ADM01' }}
        isAdmin
        canSendToReviewer
        canPublishMaterial
        busy={false}
        onFile={onFile}
        onSendReview={onSendReview}
        onPublish={onPublish}
        onEdit={onEdit}
        onReject={onReject}
      />
    );

    fireEvent.click(screen.getByText('Pratinjau'));
    expect(onFile).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByText('Edit Materi'));
    expect(onEdit).toHaveBeenCalled();
    fireEvent.click(screen.getByText('Tolak'));
    expect(onReject).toHaveBeenCalled();
    fireEvent.submit(screen.getByLabelText('Email reviewer untuk Materi Teks').closest('form'));
    expect(onSendReview).toHaveBeenCalled();

    rerender(
      <SubmissionRow
        item={{
          submission_id: 2,
          title: 'Materi Approved',
          material_type: 'video',
          content: 'https://youtu.be/abc',
          status: 'approved',
          submitted_by: 'TCH01',
          submitter_name: 'Teacher 1',
        }}
        currentUser={{ npk: 'ADM01' }}
        isAdmin
        canPublishMaterial
        onPublish={onPublish}
      />
    );
    fireEvent.click(screen.getByText('Terbitkan ke Student'));
    expect(onPublish).toHaveBeenCalledWith(2);

    rerender(
      <SubmissionRow
        item={{
          submission_id: 3,
          title: 'Materi Locked',
          material_type: 'link',
          content: 'https://example.com',
          status: 'pending_admin',
          submitted_by: 'TCH01',
          submitter_name: 'Teacher 1',
        }}
        currentUser={{ npk: 'TCH01' }}
        isAdmin={false}
        canSendToReviewer={false}
      />
    );
    expect(screen.getByText(/Terkunci: Menunggu persetujuan Admin/i)).toBeTruthy();
  });

  // Verifies langSwitcher toggles locale and action-controls decorates plain.
  test('LangSwitcher toggles locale and action-controls decorates plain', async () => {
    require('../../src/utils/action-controls');

    const wrap = document.createElement('div');
    wrap.className = 'dls-action-row';
    const b1 = document.createElement('button');
    b1.textContent = 'Edit';
    const b2 = document.createElement('button');
    b2.textContent = 'Hapus';
    const b3 = document.createElement('button');
    b3.textContent = 'Lihat';
    const b4 = document.createElement('button');
    b4.textContent = 'Simpan';
    wrap.append(b1, b2, b3, b4);
    document.body.appendChild(wrap);

    await waitFor(() => expect(b1.classList.contains('dls-action-control')).toBe(true));

    render(
      <I18nProvider>
        <LangSwitcher />
      </I18nProvider>
    );
    fireEvent.click(screen.getByLabelText('English'));
    expect(screen.getByLabelText('English').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByLabelText('Bahasa Indonesia'));
    expect(screen.getByLabelText('Bahasa Indonesia').getAttribute('aria-pressed')).toBe('true');
  });
});
