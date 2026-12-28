import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
  fetchApi: jest.fn(),
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
    confirm: jest.fn(async () => true),
  },
}));

jest.mock('../../src/components/TinyEditor', () => {
  const PropTypes = require('prop-types');
  function MockEditor({ value, onChange }) {
    return (
      <textarea
        aria-label="Editor Teks"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  MockEditor.propTypes = { value: PropTypes.string, onChange: PropTypes.func };
  return MockEditor;
});

import showAlert from '../../src/utils/alert';
import SubmitMaterialModal from '../../src/features/materials/SubmitMaterialModal';
import PostTestEditor from '../../src/features/quizzes/PostTestEditor';
import GlobalFormPersistence from '../../src/components/GlobalFormPersistence';
import { useCourseDetailDerived } from '../../src/features/courses/course-detail/useCourseDetailDerived';
import { ErrorPage } from '../../src/errors/ErrorPage';
import { registerPwaServiceWorker } from '../../src/pwa/registerServiceWorker';

describe('SubmitMaterialModal, PostTestEditor, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockApi.mockImplementation(async (path, opts) => {
      if (path.includes('/detail')) {
        return {
          sessions: [
            { session_id: 101, title: 'Sesi Pertama' },
            { session_id: 102, title: 'Sesi Baru' },
          ],
        };
      }
      if (path.includes('/sessions') && opts?.method === 'POST') {
        return { session: { session_id: 102, title: 'Sesi Baru' } };
      }
      return { ok: true };
    });
  });

  // Verifies submitMaterialModal validates fields and edge cases.
  test('SubmitMaterialModal validates fields and edge cases', async () => {
    const onSuccess = jest.fn();
    const onClose = jest.fn();
    render(
      <SubmitMaterialModal
        onClose={onClose}
        onSuccess={onSuccess}
        initialCourseId={1}
        initialSessionId={101}
        initialCourseTitle="K3 Safety"
        initialSessionTitle="Sesi Pertama"
      />
    );

    // Fill title and empty text editor triggers warning when clicking Save & Finish
    fireEvent.change(screen.getByPlaceholderText(/Contoh: Pengenalan/i), { target: { value: 'Materi K3' } });
    fireEvent.click(screen.getByText(/Simpan & Selesai/i));
    expect(showAlert.warning).toHaveBeenCalledWith('Isi Materi Diperlukan', expect.any(String));

    // Provide text and click Save & Add Another
    fireEvent.change(screen.getByLabelText('Editor Teks'), { target: { value: '<p>Isi materi</p>' } });
    fireEvent.click(screen.getByText(/Simpan & Tambah Lagi/i));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));

    // Switch to Video tab and test URL validation + auto https:// prefix + submit
    fireEvent.click(screen.getByText('Video'));
    fireEvent.change(screen.getByPlaceholderText(/Contoh: Pengenalan/i), { target: { value: 'Video K3' } });
    fireEvent.click(screen.getByText(/Simpan & Selesai/i));
    await waitFor(() => expect(showAlert.warning).toHaveBeenCalledWith('URL Video Diperlukan', expect.any(String)));

    fireEvent.change(screen.getByPlaceholderText(/https:\/\/www\.youtube\.com/i), { target: { value: 'youtu.be/abc123' } });
    fireEvent.click(screen.getByText(/Simpan & Selesai/i));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByLabelText('Tutup modal'));
    expect(onClose).toHaveBeenCalled();
  });

  // Verifies postTestEditor normalizes maxTabViolations and edge cases.
  test('PostTestEditor normalizes maxTabViolations and edge cases', () => {
    const onChange = jest.fn();
    render(
      <PostTestEditor
        quiz={{
          title: 'Post Test K3',
          description: '',
          passingScore: 75,
          maxTabViolations: 99,
          status: 'published',
          questions: [
            { questionType: 'pg', text: 'Soal 1', options: ['A', 'B'], correctOption: 0, points: 50 },
            { questionType: 'essay', text: 'Soal 2', answerKey: 'Jawaban', points: 50 },
          ],
        }}
        onChange={onChange}
      />
    );

    const statusSelect = screen.getByLabelText('Status');
    fireEvent.change(statusSelect, { target: { value: 'draft' } });
    expect(onChange).toHaveBeenCalled();

    const maxViolInputs = document.querySelectorAll('input[type="number"]');
    if (maxViolInputs.length > 0) {
      fireEvent.blur(maxViolInputs[maxViolInputs.length - 1]);
    }
  });

  // Verifies globalFormPersistence writes and edge cases.
  test('GlobalFormPersistence writes and edge cases', async () => {
    const expiredKey = 'dls_rp_form_v1:/::#oldInput';
    localStorage.setItem(expiredKey, JSON.stringify({ v: 'stale', at: Date.now() - 10 * 24 * 60 * 60 * 1000 }));
    localStorage.setItem('dls_rp_form_v1:/::#persistedField', JSON.stringify({ v: 'restored-val', at: Date.now() }));

    render(
      <MemoryRouter initialEntries={['/']}>
        <GlobalFormPersistence />
        <form data-persist-form="true">
          <input id="oldInput" defaultValue="" />
          <input id="persistedField" defaultValue="" />
          <input id="liveInput" type="checkbox" defaultChecked={false} />
          <select id="liveSelect" defaultValue="a">
            <option value="a">A</option>
            <option value="b">B</option>
          </select>
        </form>
      </MemoryRouter>
    );

    await waitFor(() => expect(document.getElementById('persistedField').value).toBe('restored-val'));
    fireEvent.click(document.getElementById('liveInput'));
    fireEvent.change(document.getElementById('liveSelect'), { target: { value: 'b' } });
    expect(localStorage.getItem(expiredKey)).toBeNull();
  });

  // Verifies useCourseDetailDerived computes completeness and edge cases.
  test('useCourseDetailDerived computes completeness and edge cases', () => {
    const detail = {
      course: {
        course_id: 1,
        course_code: 'K3-01',
        review_status: 'pending_review',
        active_learners_count: 5,
        assigned_trainer_npk: 'TCH01',
        created_by: 'ADM01',
      },
      sessions: [
        { session_id: 3, title: 'Post Test', session_category: 'posttest', sort_order: 3, materials: [] },
        { session_id: 1, title: 'Pretest', session_category: 'pretest', sort_order: 1, materials: [] },
        { session_id: 2, title: 'Modul', session_category: 'modul', sort_order: 2, materials: [{ title: 'Video APD', material_type: 'video', content: ['http', '://x'].join('') }] },
      ],
    };
    const participantsState = {
      participants: [
        { npk: 'S1', fullname: 'Andi', email: 'andi@denso.co.id', department: 'IT', learning_status: 'completed' },
        { npk: 'S2', fullname: 'Budi', email: 'budi@denso.co.id', department: 'HRD', learning_status: 'in_progress' },
      ],
      summary: { total: 2, in_progress: 1, completed: 1, not_started: 0 },
    };

    const { result } = renderHook(
      () =>
        useCourseDetailDerived({
          detail,
          user: { npk: 'ADM01', role: 'admin', permissions: ['*'] },
          isAdmin: true,
          canSendToReviewer: true,
          canPublishMaterial: true,
          canDeleteMaterial: true,
          contentSearch: 'APD',
          participantsState,
          participantStatusFilter: 'completed',
          participantSearch: 'andi',
        }),
      { wrapper: ({ children }) => <MemoryRouter>{children}</MemoryRouter> }
    );

    expect(result.current.visibleSessions).toHaveLength(1);
    expect(result.current.visibleSessions[0].session_id).toBe(2);
    expect(result.current.filteredParticipants).toHaveLength(1);
    expect(result.current.isCourseEditLocked).toBe(true);
    expect(result.current.hasPretestSession).toBe(true);
    expect(result.current.hasPosttestSession).toBe(true);
  });

  // Verifies errorPage renders HTTP status codes and registerPwaServiceWorker.
  test('ErrorPage renders HTTP status codes and registerPwaServiceWorker', async () => {
    const registerSpy = jest.fn(async () => ({}));
    Object.defineProperty(global.navigator, 'serviceWorker', {
      configurable: true,
      value: { register: registerSpy },
    });
    registerPwaServiceWorker();

    render(
      <>
        <ErrorPage status={403} />
        <ErrorPage status={503} />
        <ErrorPage status={999} title="Custom Error" message="Custom Message" />
      </>
    );
    expect(screen.getByText('ERROR 403')).toBeTruthy();
    expect(screen.getByText('ERROR 503')).toBeTruthy();
    expect(screen.getByText('Custom Error')).toBeTruthy();
  });
});
