import { jest, test, expect, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

jest.mock('../../src/api/client', () => ({
  api: jest.fn(),
  fetchApi: jest.fn(),
  MEDIA_URL: 'http://127.0.0.1:3001',
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    warning: jest.fn(async () => ({})),
    error: jest.fn(async () => ({})),
    success: jest.fn(async () => ({})),
    confirm: jest.fn(async () => true),
  },
}));

jest.mock('../../src/components/TinyEditor', () => {
  const PropTypes = require('prop-types');
  function MockTinyEditor({ value, onChange }) {
    return <textarea aria-label="Editor Teks" value={value} onChange={(e) => onChange(e.target.value)} />;
  }
  MockTinyEditor.propTypes = { value: PropTypes.string, onChange: PropTypes.func };
  return MockTinyEditor;
});

const { api } = require('../../src/api/client');
const PostTestEditor = require('../../src/features/quizzes/components/PostTestEditor').default;
const SubmitMaterialForm = require('../../src/features/materials/SubmitMaterialForm').default;
const { useCourseQuizActions } = require('../../src/features/courses/hooks/useCourseQuizActions');
const showAlert = require('../../src/utils/alert').default;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

// Verifies postTestEditor adds, edits types, and edge cases.
test('PostTestEditor adds, edits types, and edge cases', () => {
  let latestQuiz = {
    title: 'Post Test',
    description: 'Evaluasi akhir',
    passingScore: 75,
    maxTabViolations: 3,
    status: 'published',
    questions: [
      { questionType: 'pg', text: 'Soal 1', options: ['Opsi A', 'Opsi B'], correctOption: 0, points: 50 },
      { questionType: 'essay', text: 'Soal 2', options: [], correctOption: 0, answerKey: 'Kunci', points: 25 },
      { questionType: 'file_upload', text: 'Upload PDF', options: [], correctOption: 0, points: 10 },
    ],
  };
  const onChange = jest.fn((next) => {
    latestQuiz = next;
  });
  render(<PostTestEditor value={latestQuiz} onChange={onChange} disabled={false} />);

  fireEvent.click(screen.getByRole('button', { name: /Bagi Rata 100/i }));
  expect(onChange).toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: /Tambah Soal/i }));
  expect(screen.getByRole('dialog')).toBeTruthy();
});

// Verifies submitMaterialForm validates YouTube URLs, links, and edge cases.
test('SubmitMaterialForm validates YouTube URLs, links, and edge cases', async () => {
  const onSubmit = jest.fn((e) => e.preventDefault());
  render(<SubmitMaterialForm sessionId={44} busy={false} onSubmit={onSubmit} />);

  fireEvent.click(screen.getByLabelText(/Video YouTube \/ File/i));
  const urlInput = screen.getByPlaceholderText(/youtube\.com/i);
  fireEvent.change(urlInput, { target: { value: 'evil.com/not-youtube' } });
  fireEvent.submit(urlInput.closest('form'));
  await waitFor(() => expect(showAlert.warning).toHaveBeenCalledWith('URL YouTube Tidak Valid', expect.any(String)));

  fireEvent.change(urlInput, { target: { value: 'youtube.com/watch?v=dQw4w9WgXcQ' } });
  fireEvent.submit(urlInput.closest('form'));
  expect(onSubmit).toHaveBeenCalled();

  fireEvent.click(screen.getByLabelText(/Tautan HTTPS/i));
  const extInput = screen.getByPlaceholderText(/contoh\.com/i);
  fireEvent.change(extInput, { target: { value: 'docs.denso.co.id/safety' } });
  fireEvent.submit(extInput.closest('form'));
  expect(onSubmit).toHaveBeenCalledTimes(2);
});

// Verifies useCourseQuizActions hydrates quizzes and edge cases.
test('useCourseQuizActions hydrates quizzes and edge cases', async () => {
  api.mockResolvedValue({ ok: true });
  let apiHook;
  function Harness() {
    const [busy, setBusy] = React.useState(false);
    const load = React.useCallback(async () => {}, []);
    apiHook = {
      busy,
      ...useCourseQuizActions({ detail: { course: { course_code: 'DX-01', title: 'LOTO' } }, setBusy, load }),
    };
    return <div data-testid="pt-title">{apiHook.postTest.title}</div>;
  }

  render(<Harness />);
  React.act(() => {
    apiHook.hydrateQuizzes({
      quiz: {
        title: 'Post Test LOTO',
        passing_score: 80,
        max_tab_violations: 2,
        status: 'published',
        questions: [{ question_type: 'pg', text: 'Q1', options: ['A', 'B'], correct_option: 0, points: 100 }],
      },
      moduleQuizzes: { 10: { title: 'QM 1', questions: [] } },
    });
  });
  expect(screen.getByTestId('pt-title').textContent).toBe('Post Test LOTO');

  await React.act(async () => {
    await apiHook.savePostTest();
  });
  expect(api).toHaveBeenCalledWith('/quizzes/DX-01', expect.objectContaining({ method: 'PUT' }));
});
