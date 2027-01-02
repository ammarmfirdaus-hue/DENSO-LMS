/** @jest-environment jsdom */
import { act, render, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../src/api/client', () => ({ api: jest.fn() }));
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: { confirm: jest.fn(async () => true), success: jest.fn(), error: jest.fn(), warning: jest.fn() },
}));

const { api } = require('../../src/api/client');
const showAlert = require('../../src/utils/alert').default;
const MobileTableScrollHint = require('../../src/components/MobileTableScrollHint').default;
const { useCreateCourseState } = require('../../src/features/courses/hooks/useCreateCourseState');
const { useCourseQuizActions } = require('../../src/features/courses/hooks/useCourseQuizActions');

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies mobileTableScrollHint detects overflowing mobile tables, nudges.
test('MobileTableScrollHint detects overflowing mobile tables, nudges', () => {
  window.matchMedia = jest.fn((q) => ({
    matches: q.includes('max-width'),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }));

  let nowMs = 0;
  jest.spyOn(performance, 'now').mockImplementation(() => nowMs);
  const rafQueue = [];
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    rafQueue.push(cb);
    return rafQueue.length;
  });
  jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

  globalThis.IntersectionObserver = class {
    constructor(cb) {
      this.cb = cb;
    }
    observe(target) {
      this.cb([{ isIntersecting: true, intersectionRatio: 0.5, target }]);
    }
    disconnect() {}
  };

  render(
    <MemoryRouter initialEntries={['/grades']}>
      <div id="scrollWrap" className="overflow-x-auto" aria-label="Tabel Nilai" style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Skor</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Dina</td>
              <td>90</td>
            </tr>
          </tbody>
        </table>
      </div>
      <MobileTableScrollHint />
    </MemoryRouter>
  );

  const wrap = document.getElementById('scrollWrap');
  let left = 0;
  Object.defineProperty(wrap, 'scrollWidth', { configurable: true, value: 900 });
  Object.defineProperty(wrap, 'clientWidth', { configurable: true, value: 320 });
  Object.defineProperty(wrap, 'scrollLeft', {
    configurable: true,
    get: () => left,
    set: (v) => {
      left = v;
    },
  });
  wrap.getBoundingClientRect = () => ({ width: 320, height: 180, top: 80, right: 320, left: 0, bottom: 260 });

  act(() => {
    jest.advanceTimersByTime(800);
  });
  // Advance frames through forward/pause/reverse animation
  [100, 350, 700, 950, 1400].forEach((t) => {
    nowMs = t;
    const cb = rafQueue.shift();
    if (cb) cb(t);
  });

  wrap.dispatchEvent(new Event('scroll'));
  wrap.dispatchEvent(new Event('touchstart', { bubbles: true }));
  expect(wrap.dataset.dlsTableNudged).toBe('1');
});

// Verifies useCreateCourseState manages sessions and edge cases.
test('useCreateCourseState manages sessions and edge cases', () => {
  let currentDraft = {
    sessions: [
      {
        key: 's1',
        title: 'Pretest',
        sessionCategory: 'pretest',
        status: 'active',
        quiz: { questions: [{ text: 'Q1', questionType: 'pg', options: ['A', 'B'], correctOption: 0, points: 50 }] },
        materials: [],
      },
      {
        key: 's2',
        title: 'Modul 1',
        sessionCategory: 'modul',
        status: 'active',
        materials: [
          { key: 'm1', title: 'Materi 1', type: 'text', content: 'Isi materi lengkap' },
          { key: 'm2', title: 'Materi 2', type: 'text', content: 'Isi kedua' },
        ],
      },
    ],
  };
  const setDraft = jest.fn((patch) => {
    currentDraft = { ...currentDraft, ...patch };
  });

  const { result, rerender } = renderHook(
    ({ draft }) => useCreateCourseState({ draft, setDraft, trainerNpk: '', canAssignTrainer: true }),
    { initialProps: { draft: currentDraft } }
  );

  // Incomplete check (missing teacher, posttest, quiz sum != 100)
  expect(result.current.contentCompleteness.isComplete).toBe(false);
  expect(result.current.filledMaterialCount).toBe(2);

  // Reorder & remove material row, open/confirm session & material modal
  act(() => {
    result.current.moveMaterialRow('s2', 0, 1);
    result.current.openAddSessionModal('pretest'); // should fallback to 'modul'
    result.current.handleConfirmAddSession({ preventDefault: jest.fn(), stopPropagation: jest.fn() }); // warns short title
  });
  expect(showAlert.warning).toHaveBeenCalled();

  act(() => {
    result.current.setNewSessionTitle('Post Test Akhir');
    result.current.setNewSessionCategory('posttest');
    result.current.handleConfirmAddSession({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
  });
  expect(setDraft).toHaveBeenCalled();

  act(() => {
    result.current.openMaterialModal('s2', currentDraft.sessions[1].materials[0]);
  });
  expect(result.current.materialModalState?.matKey).toBeTruthy();

  act(() => {
    result.current.handleSaveMaterialModal({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
  });
  rerender({ draft: currentDraft });
  expect(result.current.sessions.length).toBeGreaterThanOrEqual(2);
});

// Verifies useCourseQuizActions hydrates quizzes and edge cases.
test('useCourseQuizActions hydrates quizzes and edge cases', async () => {
  api.mockResolvedValue({ ok: true });
  const load = jest.fn(async () => {});
  const setBusy = jest.fn();
  const detail = { course: { course_code: 'CRS-1', title: 'Safety' } };

  const { result } = renderHook(() => useCourseQuizActions({ detail, setBusy, load }));

  act(() => {
    result.current.hydrateQuizzes({
      quiz: {
        quiz_id: 1,
        title: 'PT',
        passing_score: 75,
        max_tab_violations: 3,
        status: 'published',
        questions: [{ question_type: 'pg', text: 'Q1', options: ['A', 'B'], correct_option: 0, points: 50 }],
      },
      moduleQuizzes: {
        10: {
          quiz_id: 2,
          title: 'MQ',
          passing_score: 80,
          max_tab_violations: 2,
          status: 'published',
          questions: [{ question_type: 'essay', text: 'Essay', points: 100 }],
        },
      },
    });
  });
  expect(result.current.hasExistingQuiz).toBe(true);

  // Invalid total points != 100 -> warns and skips API
  await act(async () => {
    await result.current.savePostTest({ preventDefault: jest.fn() });
  });
  expect(showAlert.warning).toHaveBeenCalled();

  // Open & save module quiz (points == 100 -> saves)
  act(() => {
    result.current.openModuleQuizModal({ session_id: 10, title: 'Modul 1', session_category: 'modul' });
  });
  await act(async () => {
    await result.current.saveModuleQuiz();
  });
  expect(api).toHaveBeenCalledWith('/quizzes/CRS-1?sessionId=10', expect.objectContaining({ method: 'PUT' }));
});
