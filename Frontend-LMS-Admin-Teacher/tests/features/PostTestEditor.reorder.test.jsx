import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

jest.mock('../../src/api/client', () => ({
  api: jest.fn(),
  fetchApi: jest.fn(),
  MEDIA_URL: 'http://127.0.0.1:3001'
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    warning: jest.fn(async () => ({})),
    error: jest.fn(async () => ({})),
    success: jest.fn(async () => ({})),
    confirm: jest.fn(async () => true)
  }
}));

const PostTestEditor = require('../../src/features/quizzes/PostTestEditor').default;
const showAlert = require('../../src/utils/alert').default;

function EditorHarness({ initialQuiz }) {
  const [quiz, setQuiz] = React.useState(initialQuiz);
  return (
    <div>
      <div data-testid="question-order">{quiz.questions.map((q) => q.text).join('|')}</div>
      <div data-testid="question-points">{quiz.questions.map((q) => q.points).join(',')}</div>
      <PostTestEditor value={quiz} onChange={setQuiz} disabled={false} modeLabel="Quiz Modul" />
    </div>
  );
}

describe('PostTestEditor reordering, point auto-balance, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Verifies moves, removes, and edge cases.
  test('moves, removes, and edge cases', () => {
    render(
      <EditorHarness
        initialQuiz={{
          title: 'Quiz 1',
          description: '',
          passingScore: 75,
          maxTabViolations: 3,
          status: 'published',
          questions: [
            { questionType: 'pg', text: 'Pertanyaan A', options: ['1', '2', '3', '4'], correctOption: 0, points: 40 },
            { questionType: 'pg', text: 'Pertanyaan B', options: ['1', '2', '3', '4'], correctOption: 1, points: 40 }
          ]
        }}
      />
    );

    // Move first question down -> order flips
    const moveDownBtns = screen.getAllByTitle('Turunkan urutan');
    fireEvent.click(moveDownBtns[0]);
    expect(screen.getByTestId('question-order').textContent).toBe('Pertanyaan B|Pertanyaan A');

    // Open Add Question modal and save a 3rd PG question -> auto-balances to 33.33,33.33,33.34
    fireEvent.click(screen.getByRole('button', { name: /Tambah Soal/i }));
    const modalText = document.querySelector('[role="dialog"] textarea');
    fireEvent.change(modalText, { target: { value: 'Pertanyaan C' } });
    const optInputs = screen.getAllByPlaceholderText(/Ketik jawaban opsi/i);
    optInputs.forEach((inp, idx) => fireEvent.change(inp, { target: { value: `Opsi ${idx}` } }));
    fireEvent.click(screen.getByRole('button', { name: /Tambahkan Soal/i }));
    expect(screen.getByTestId('question-order').textContent).toBe('Pertanyaan B|Pertanyaan A|Pertanyaan C');
    expect(screen.getByTestId('question-points').textContent).toBe('33.33,33.33,33.34');

    // Remove second question -> remaining 2 PG auto-balance back to 50,50
    const deleteBtns = screen.getAllByTitle('Hapus soal');
    fireEvent.click(deleteBtns[1]);
    expect(screen.getByTestId('question-order').textContent).toBe('Pertanyaan B|Pertanyaan C');
    expect(screen.getByTestId('question-points').textContent).toBe('50,50');
  });

  // Verifies normalizes maxTabViolations on blur and validates CSV imports.
  test('normalizes maxTabViolations on blur and validates CSV imports', async () => {
    render(
      <EditorHarness
        initialQuiz={{
          title: 'Quiz 2',
          description: '',
          passingScore: 70,
          maxTabViolations: 3,
          status: 'published',
          questions: [
            { questionType: 'pg', text: 'Existing', options: ['A', 'B'], correctOption: 0, points: 0 }
          ]
        }}
      />
    );

    const violInput = document.getElementById('posttesteditor-f228');
    fireEvent.change(violInput, { target: { value: '' } });
    fireEvent.blur(violInput);
    expect(violInput.value).toBe('3');

    const fileInput = document.querySelector('input[type="file"][accept=".xlsx,.csv"]');
    const hdr = 'No,Tipe Soal,Pertanyaan / Instruksi,Skor,Opsi A,Opsi B,Opsi C,Opsi D,Opsi E,Opsi F,Kunci PG,Kunci Jawaban Essay / Petunjuk Upload File';

    // 1. > 6 validation errors triggers condensed preview list
    const badCsv = [
      hdr,
      ...Array.from({ length: 8 }, (_, idx) => `${idx + 1},pg,,10,A,B,,,,,Z,`)
    ].join('\n');
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [{ name: 'bad.csv', text: async () => badCsv }] } });
    });
    await waitFor(() => expect(showAlert.error).toHaveBeenCalledWith(expect.stringContaining('Validasi Import Gagal'), expect.stringContaining('error lainnya')));

    // 2. Valid 100-pt CSV over existing 0-pt question -> combinedTotal <= 100 -> append when user cancels replace
    showAlert.confirm.mockResolvedValueOnce(false);
    const appendCsv = [
      hdr,
      '1,pg,Soal Import Baru,100,Ya,Tidak,,,,,A,'
    ].join('\n');
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [{ name: 'ok.csv', text: async () => appendCsv }] } });
    });
    await waitFor(() => expect(showAlert.success).toHaveBeenCalledWith('Soal Ditambahkan', expect.stringContaining('100 / 100')));

    // 3. Valid 100-pt CSV over existing 100 -> exceeds 100 -> replace confirmed
    showAlert.confirm.mockResolvedValueOnce(true);
    const replaceCsv = [
      hdr,
      '1,essay,Jelaskan 5S,100,,,,,,,Kunci 5S'
    ].join('\n');
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [{ name: 'replace.csv', text: async () => replaceCsv }] } });
    });
    await waitFor(() => expect(screen.getByTestId('question-order').textContent).toBe('Jelaskan 5S'));
  });
});
