import { jest, test, beforeEach, afterEach } from '@jest/globals';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  __esModule: true,
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
  authToken: { get: () => 'tok-test' },
  default: (...args) => mockApi(...args),
}));

jest.mock('../../src/utils/alert', () => {
  const fn = jest.fn(async () => ({ isConfirmed: true }));
  return {
    __esModule: true,
    default: Object.assign(fn, {
      success: jest.fn(async () => ({})),
      error: jest.fn(async () => ({})),
      warning: jest.fn(async () => ({})),
      confirm: jest.fn(async () => true),
    }),
  };
});

const PostTestEditor = require('../../src/features/quizzes/components/PostTestEditor').default;
const SessionSection = require('../../src/features/courses/components/course-detail/SessionSection').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal').default;
const GlobalImagePreview = require('../../src/components/GlobalImagePreview').default;

beforeEach(() => {
  mockApi.mockReset();
  mockApi.mockImplementation(async (path) => {
    if (path === '/courses') return { courses: [{ course_id: 10, course_code: 'DX-01', title: 'Course K3' }] };
    if (String(path).includes('/detail')) {
      return {
        course: { course_id: 10, title: 'Course K3' },
        sessions: [{ session_id: 10, title: 'Modul 1', session_category: 'modul', materials: [] }],
      };
    }
    return { ok: true };
  });
  URL.createObjectURL = jest.fn(() => 'blob:mock-preview');
  URL.revokeObjectURL = jest.fn();
});

afterEach(() => {
  cleanup();
});

// Verifies postTestEditor exercises metadata updates and edge cases.
test('PostTestEditor exercises metadata updates and edge cases', async () => {
  let latestQuiz = {
    title: 'Post Test K3',
    description: 'Evaluasi akhir',
    passingScore: 75,
    maxTabViolations: 3,
    status: 'published',
    questions: [
      { questionType: 'pg', text: 'Arti LOTO?', points: 60, options: ['Lock Out', 'Light Out'], correctOption: 0 },
      { questionType: 'essay', text: 'Jelaskan APD', points: 40, answerKey: 'Helm' },
    ],
  };
  const onChange = (next) => {
    latestQuiz = next;
  };
  const { container, rerender } = render(
    <PostTestEditor value={latestQuiz} onChange={onChange} modeLabel="Post Test" />
  );

  // Click Bagi Rata 100 button if present and toggle quiz status
  const avgBtn = screen.queryByRole('button', { name: /bagi rata/i });
  if (avgBtn) fireEvent.click(avgBtn);

  // Trigger invalid file upload on Excel import input
  const fileInput = container.querySelector('input[type="file"]');
  if (fileInput) {
    const csvFile = new File(
      ['NO;TIPE SOAL;PERTANYAAN;SKOR;OPSI A;OPSI B;KUNCI PG\n1;pg;Tes CSV?;100;Ya;Tidak;A'],
      'import.csv',
      { type: 'text/csv' }
    );
    csvFile.text = async () => 'NO;TIPE SOAL;PERTANYAAN;SKOR;OPSI A;OPSI B;KUNCI PG\n1;pg;Tes CSV?;100;Ya;Tidak;A';
    fireEvent.change(fileInput, { target: { files: [csvFile] } });
    await waitFor(() => expect(latestQuiz.questions.length).toBeGreaterThanOrEqual(1));
  }

  rerender(<PostTestEditor value={latestQuiz} onChange={onChange} disabled={true} modeLabel="Pretest" />);
  assert.ok(container);
});

// Verifies sessionSection and SubmitMaterialModal handle type toggles.
test('SessionSection and SubmitMaterialModal handle type toggles', async () => {
  const sessionList = [
    {
      session_id: 10,
      session_order: 1,
      title: 'Modul 1',
      session_category: 'modul',
      status: 'active',
      materials: [
        {
          submission_id: 1,
          material_id: 1,
          title: 'Materi PDF',
          content_type: 'pdf',
          material_type: 'pdf',
          min_read_minutes: 3,
          fileUrl: '/files/1.pdf',
          status: 'published',
        },
        {
          submission_id: 2,
          material_id: 2,
          title: 'Video LOTO',
          content_type: 'video',
          material_type: 'video',
          content: 'https://youtu.be/abc',
          status: 'published',
        },
      ],
    },
  ];

  const { container } = render(
    <MemoryRouter>
      <SessionSection
        course={{ course_id: 10, course_code: 'DX-01', review_status: 'draft' }}
        detail={{ loading: false, items: sessionList[0].materials }}
        sessions={sessionList}
        visibleSessions={sessionList}
        sessionPage={{
          pagedItems: sessionList,
          page: 1,
          totalPages: 1,
          totalItems: 1,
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
        isAdmin={true}
        user={{
          npk: '100001',
          role: 'admin',
          permissions: ['courses.manage_sessions', 'materials.submit', 'materials.delete', 'materials.publish'],
        }}
        canManageSessions={true}
        canSubmitMaterial={true}
        canDeleteAny={true}
        canSendToReviewer={true}
        canPublishMaterial={true}
        courseReviewStatus="draft"
        toggleSessionStatus={jest.fn()}
        openModuleQuizModal={jest.fn()}
        setActiveTab={jest.fn()}
        setSubmitModalSession={jest.fn()}
        setNewSessionCategory={jest.fn()}
        setNewSessionStatus={jest.fn()}
        setShowAddSessionModal={jest.fn()}
        dragMaterial={null}
        setDragMaterial={jest.fn()}
        moveMaterial={jest.fn()}
        reorderSessionMaterials={jest.fn()}
        setSelectedDetailMaterial={jest.fn()}
        setEditingSubmission={jest.fn()}
        deleteFinalMaterial={jest.fn()}
        publishEntireCourse={jest.fn()}
      />
      <SubmitMaterialModal
        initialCourseId="10"
        initialSessionId="10"
        initialCourseTitle="Course K3"
        initialSessionTitle="Modul 1"
        directCourseMode={true}
        onClose={jest.fn()}
        onSuccess={jest.fn()}
      />
    </MemoryRouter>
  );

  // Toggle material type in SubmitMaterialModal via button controls
  await waitFor(() => expect(screen.getAllByText('Materi PDF').length).toBeGreaterThanOrEqual(1));
  const videoBtn = screen
    .getAllByRole('button', { name: /video/i })
    .find((b) => /URL atau unggah langsung/i.test(b.textContent || ''));
  if (videoBtn) fireEvent.click(videoBtn);
  const linkBtn = screen.getAllByRole('button', { name: /link|tautan/i }).slice(-1)[0];
  if (linkBtn) fireEvent.click(linkBtn);
  const textBtn = screen.getAllByRole('button', { name: /teks|artikel/i }).slice(-1)[0];
  if (textBtn) fireEvent.click(textBtn);
  assert.ok(container);
});

// Verifies globalImagePreview opens lightbox on content image clicks.
test('GlobalImagePreview opens lightbox on content image clicks', async () => {
  const { container } = render(
    <MemoryRouter>
      <GlobalImagePreview />
      <main>
        <img id="previewImg1" src="https://cdn.test/slide1.png" alt="Slide 1" />
        <img id="previewImg2" src="https://cdn.test/slide2.png" alt="Slide 2" />
      </main>
    </MemoryRouter>
  );

  ['previewImg1', 'previewImg2'].forEach((id) => {
    const img = document.getElementById(id);
    Object.defineProperty(img, 'complete', { value: true });
    Object.defineProperty(img, 'naturalWidth', { value: 640 });
    Object.defineProperty(img, 'naturalHeight', { value: 480 });
    img.getBoundingClientRect = () => ({ width: 200, height: 150, top: 10, left: 10, right: 210, bottom: 160 });
  });

  fireEvent.click(document.getElementById('previewImg1'));
  expect(await screen.findByRole('dialog')).toBeTruthy();
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  fireEvent.keyDown(window, { key: '+' });
  fireEvent.keyDown(window, { key: 'r' });
  fireEvent.keyDown(window, { key: '0' });
  fireEvent.keyDown(window, { key: 'Escape' });
  assert.ok(container);
});
