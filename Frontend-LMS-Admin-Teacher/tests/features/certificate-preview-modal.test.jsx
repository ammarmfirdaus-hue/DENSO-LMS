import { jest, test, beforeEach, afterEach } from '@jest/globals';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockSwalFire = jest.fn(async () => ({ isConfirmed: true, value: 'Catatan revisi' }));
jest.mock('sweetalert2', () => ({
  __esModule: true,
  default: {
    mixin: () => ({ fire: (...args) => mockSwalFire(...args) }),
    fire: (...args) => mockSwalFire(...args),
    showLoading: jest.fn(),
    close: jest.fn(),
  },
}));

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  __esModule: true,
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
  authToken: { get: () => 'tok', clear: jest.fn() },
  initializeApiBase: jest.fn(async () => 'http://127.0.0.1:3001/api/v1'),
  default: (...args) => mockApi(...args),
}));

const showAlert = require('../../src/utils/alert').default;
const CertificatePreviewModal = require('../../src/features/certificates/components/CertificatePreviewModal').default;
const FinalMaterialDetailModal = require('../../src/features/materials/FinalMaterialDetailModal').default;
const SubmissionPreviewModal = require('../../src/features/materials/SubmissionPreviewModal').default;
const SessionQuickPublishBar =
  require('../../src/features/courses/components/course-detail/SessionQuickPublishBar').default;
const PostTestEditor = require('../../src/features/quizzes/components/PostTestEditor').default;
const { emptyPostTestQuestion, resolveQuizImageUrl } = require('../../src/features/quizzes/components/PostTestEditor');
const { useCourseDetailDerived } = require('../../src/features/courses/hooks/useCourseDetailDerived');

beforeEach(() => {
  localStorage.clear();
  mockApi.mockReset();
  mockSwalFire.mockReset();
  mockSwalFire.mockResolvedValue({ isConfirmed: true, value: 'Alasan kuat' });
});

afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
});

// Verifies showAlert wrapper covers success, error, and edge cases.
test('showAlert wrapper covers success, error, and edge cases', async () => {
  await showAlert.success('OK', 'Saved');
  await showAlert.error('Err', new Error('Boom'));
  await showAlert.warning('Warn', 'Careful');
  await showAlert.info('Info', 'Note');
  const confirmed = await showAlert.confirm({ title: 'Delete?', danger: true });
  assert.equal(confirmed, true);
  const answer = await showAlert.prompt({ title: 'Reason', danger: true });
  assert.equal(answer, 'Alasan kuat');
  const callWithValidator = mockSwalFire.mock.calls.find(([opts]) => typeof opts?.inputValidator === 'function');
  assert.ok(callWithValidator);
  assert.ok(callWithValidator[0].inputValidator('   '));
  assert.equal(callWithValidator[0].inputValidator('valid'), undefined);
});

// Verifies certificatePreviewModal, FinalMaterialDetailModal, and edge cases.
test('CertificatePreviewModal, FinalMaterialDetailModal, and edge cases', async () => {
  const onCloseCert = jest.fn();
  const onDeleteCert = jest.fn();
  const { rerender } = render(
    <CertificatePreviewModal
      cert={{
        certificate_id: 1,
        title: 'Sertifikat K3',
        award_type: 'certificate',
        original_filename: 'cert.png',
        mime_type: 'image/png',
        recipient_name: 'Dina',
        recipient_npk: '400001',
      }}
      onClose={onCloseCert}
      canDelete
      onDelete={onDeleteCert}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /Hapus Dokumen/i }));
  assert.equal(onDeleteCert.mock.calls.length, 1);

  rerender(
    <FinalMaterialDetailModal
      material={{
        material_id: 2,
        material_type: 'pdf',
        title: 'SOP PDF',
        course_title: 'LOTO',
        session_title: 'Sesi 1',
        created_at: new Date().toISOString(),
      }}
      onClose={jest.fn()}
      canDelete
      onDelete={jest.fn()}
    />
  );
  assert.ok(screen.getByText(/Detail Materi Final/i));

  rerender(
    <SubmissionPreviewModal
      submission={{
        submission_id: 3,
        material_type: 'document',
        title: 'Doc Sub',
        status: 'pending_review',
        admin_comment: 'Cek',
        reviewer_comment: 'Oke',
      }}
      onClose={jest.fn()}
      onEdit={jest.fn()}
      onOpenReject={jest.fn()}
      onReviewerApprove={jest.fn()}
      onReviewerReject={jest.fn()}
      onPublish={jest.fn()}
      canEdit
      isAdmin
      canSendToReviewer
      canReviewMaterial
      canPublishMaterial
      busy={false}
    />
  );
  assert.ok(screen.getAllByText(/Doc Sub/i).length > 0);

  rerender(
    <CertificatePreviewModal
      cert={{
        certificate_id: 2,
        title: 'PDF Cert',
        award_type: 'award',
        original_filename: 'doc.pdf',
        mime_type: 'application/pdf',
        description: 'Juara 1',
      }}
      onClose={onCloseCert}
      canDelete={false}
      onDelete={onDeleteCert}
    />
  );
  assert.ok(document.querySelector('iframe'));

  rerender(
    <CertificatePreviewModal
      cert={{ certificate_id: 3, title: 'Zip Cert', original_filename: 'doc.zip', file_size: 2048 }}
      onClose={onCloseCert}
      canDelete={false}
      onDelete={onDeleteCert}
    />
  );
  assert.ok(screen.getByText(/doc\.zip/));

  const setActiveTab = jest.fn();
  const publishEntireCourse = jest.fn(async () => {});
  render(
    <SessionQuickPublishBar
      course={{ title: 'Course Test' }}
      sessions={[{ status: 'active' }, { status: 'draft' }]}
      isCoursePublished={false}
      isAdmin
      user={{ role: 'admin', permissions: ['courses.create'] }}
      busy={false}
      canSendToReviewer
      canPublishMaterial
      courseReviewStatus="pending_review"
      setActiveTab={setActiveTab}
      publishEntireCourse={publishEntireCourse}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: /Cek \/ Kirim Ulang ke Reviewer/i }));
  assert.equal(setActiveTab.mock.calls[0][0], 'review');
  fireEvent.click(screen.getByRole('button', { name: /Langsung Publikasi/i }));
  await waitFor(() => assert.equal(publishEntireCourse.mock.calls.length, 1));
});

// Verifies postTestEditor supports CSV import/export and edge cases.
test('PostTestEditor supports CSV import/export and edge cases', async () => {
  assert.equal(emptyPostTestQuestion().questionType, 'pg');
  assert.equal(resolveQuizImageUrl('uploads/q.png'), 'http://127.0.0.1:3001/api/v1/uploads/q.png');
  assert.equal(resolveQuizImageUrl('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png');

  const onChange = jest.fn();
  let derivedResult;
  function DerivedHarness() {
    derivedResult = useCourseDetailDerived({
      detail: {
        course: { course_id: 1, review_status: 'pending_review', active_learners_count: 2, created_by: '100001' },
        sessions: [
          {
            session_id: 10,
            session_category: 'pretest',
            sort_order: 1,
            title: 'Pre',
            materials: [{ title: 'M1', material_type: 'text' }],
          },
          { session_id: 11, session_category: 'modul', sort_order: 2, title: 'Mod', materials: [] },
          { session_id: 12, session_category: 'posttest', sort_order: 3, title: 'Post', materials: [] },
        ],
      },
      user: { npk: '100001', role: 'admin', permissions: ['courses.create'] },
      isAdmin: true,
      canSendToReviewer: true,
      canPublishMaterial: true,
      canDeleteMaterial: true,
      contentSearch: '',
      participantsState: {
        participants: [{ npk: '400001', fullname: 'Dina', learning_status: 'in_progress' }],
        summary: { total: 1 },
      },
      participantStatusFilter: 'in_progress',
      participantSearch: 'dina',
    });
    return null;
  }

  render(
    <MemoryRouter>
      <DerivedHarness />
      <PostTestEditor
        value={{
          title: 'Evaluasi Akhir',
          description: 'Desc',
          passingScore: 75,
          status: 'published',
          questions: [
            { questionType: 'pg', text: 'Q1?', points: 40, options: ['A', 'B'], correctOption: 0 },
            { questionType: 'pg', text: 'Q2?', points: 40, options: ['C', 'D'], correctOption: 1 },
          ],
        }}
        onChange={onChange}
      />
    </MemoryRouter>
  );

  assert.equal(derivedResult.hasPretestSession, true);
  assert.equal(derivedResult.hasPosttestSession, true);
  assert.equal(derivedResult.isCourseEditLocked, true);
  assert.equal(derivedResult.filteredParticipants.length, 1);

  const fileInput = document.querySelector('input[type="file"]');
  const validCsv = {
    name: 'import.csv',
    text: async () =>
      'NO,TIPE SOAL,PERTANYAAN / INSTRUKSI,SKOR (0-100),OPSI A,OPSI B,,,,,KUNCI PG (A-F),\n1,pg,Imported Q?,20,A,B,,,,,A,',
  };
  fireEvent.change(fileInput, { target: { files: [validCsv] } });
  await waitFor(() => assert.equal(mockSwalFire.mock.calls.length > 0, true));

  const badCsv = { name: 'bad.csv', text: async () => 'NO,TIPE SOAL,PERTANYAAN / INSTRUKSI,SKOR\n1,pg,Too short,200' };
  fireEvent.change(fileInput, { target: { files: [badCsv] } });
  await waitFor(() => assert.ok(mockSwalFire.mock.calls.some(([o]) => o?.icon === 'error')));
});
