/** @jest-environment jsdom */
import { jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ListFilterBar from '../../src/components/ListFilterBar';
import GlobalImagePreview from '../../src/components/GlobalImagePreview';
import PostTestEditor, {
  emptyPostTestQuestion,
  resolveQuizImageUrl,
} from '../../src/features/quizzes/components/PostTestEditor';

jest.mock('../../src/utils/alert', () => {
  const fn = jest.fn(async () => true);
  fn.error = jest.fn(async () => {});
  fn.warning = jest.fn(async () => {});
  fn.success = jest.fn(async () => {});
  fn.confirm = jest.fn(async () => true);
  return { __esModule: true, default: fn };
});

jest.mock('../../src/utils/userGuide', () => ({
  getPageGuideInfo: jest.fn(() => ({
    roleLabel: 'Admin',
    pageName: 'Courses',
    roleSummary: 'Kelola course.',
    sections: [{ label: 'Daftar Course', index: 0 }],
  })),
  startUserGuide: jest.fn(),
}));

import showAlert from '../../src/utils/alert';
import FloatingGuideBubble from '../../src/components/FloatingGuideBubble';
import { startUserGuide } from '../../src/utils/userGuide';

beforeEach(() => {
  jest.clearAllMocks();
});

// Verifies ListFilterBar covers auto-collection from table and edge cases.
test('ListFilterBar covers auto-collection from table and edge cases', () => {
  const onSearch = jest.fn();
  const onFilter = jest.fn();
  const onReset = jest.fn();
  const { rerender } = render(
    <main>
      <table>
        <thead>
          <tr>
            <th>Kursus</th>
            <th>Kategori</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Safety LOTO Dasar</td>
            <td>Wajib</td>
          </tr>
          <tr>
            <td>Ergonomi Kerja</td>
            <td>Pilihan</td>
          </tr>
        </tbody>
      </table>
      <ListFilterBar
        search=""
        onSearch={onSearch}
        filter="all"
        onFilter={onFilter}
        options={[
          { value: 'all', label: 'Semua' },
          { value: 'Wajib', label: 'Wajib' },
        ]}
        onReset={onReset}
      />
    </main>
  );

  const input = screen.getByRole('searchbox');
  fireEvent.focus(input);
  rerender(
    <main>
      <table>
        <thead>
          <tr>
            <th>Kursus</th>
            <th>Kategori</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Safety LOTO Dasar</td>
            <td>Wajib</td>
          </tr>
          <tr>
            <td>Ergonomi Kerja</td>
            <td>Pilihan</td>
          </tr>
        </tbody>
      </table>
      <ListFilterBar
        search="Safety"
        onSearch={onSearch}
        filter="Wajib"
        onFilter={onFilter}
        options={[
          { value: 'all', label: 'Semua' },
          { value: 'Wajib', label: 'Wajib' },
        ]}
        onReset={onReset}
      />
    </main>
  );
  fireEvent.focus(input);
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'ArrowUp' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onSearch).toHaveBeenCalledWith('Safety LOTO Dasar');

  fireEvent.keyDown(input, { key: 'Escape' });
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(onSearch).toHaveBeenCalledWith('');

  fireEvent.mouseDown(document.body);
  fireEvent.click(screen.getByTitle('Reset pencarian dan filter'));
  expect(onReset).toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText('Hapus kata kunci pencarian'));
  expect(onSearch).toHaveBeenCalled();
});

// Verifies floatingGuideBubble renders mobile & desktop menu and edge cases.
test('FloatingGuideBubble renders mobile & desktop menu and edge cases', async () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Element.prototype.animate = jest.fn(() => {
    const anim = { onfinish: null, oncancel: null };
    queueMicrotask(() => anim.onfinish && anim.onfinish());
    return anim;
  });

  render(
    <MemoryRouter initialEntries={['/courses']}>
      <FloatingGuideBubble role="admin" />
    </MemoryRouter>
  );

  const launcher = screen.getByRole('button', { name: /panduan/i });
  fireEvent.click(launcher);
  expect(await screen.findByText('Daftar Course')).toBeTruthy();

  fireEvent.click(screen.getByText('Daftar Course'));
  await waitFor(() => expect(startUserGuide).toHaveBeenCalledWith('/courses', 'admin', 0, false));

  fireEvent.click(launcher);
  fireEvent.click(await screen.findByLabelText('Tutup panduan'));
  expect(Element.prototype.animate).toHaveBeenCalled();
});

// Verifies globalImagePreview opens gallery via custom event and edge cases.
test('GlobalImagePreview opens gallery via custom event and edge cases', async () => {
  globalThis.fetch = jest.fn(async () => ({ ok: true, blob: async () => new Blob(['png'], { type: 'image/png' }) }));
  globalThis.URL.createObjectURL = jest.fn(() => 'blob:img-dl');
  globalThis.URL.revokeObjectURL = jest.fn();

  render(<GlobalImagePreview />);
  act(() => {
    window.dispatchEvent(
      new CustomEvent('dls:open-image-preview', {
        detail: {
          src: '/uploads/a.png',
          alt: 'Foto A',
          items: [
            { src: '/uploads/a.png', alt: 'Foto A' },
            { src: '/uploads/b.png', alt: 'Foto B' },
          ],
          index: 0,
        },
      })
    );
  });

  expect(screen.getByRole('dialog')).toBeTruthy();
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  fireEvent.keyDown(window, { key: '+' });
  fireEvent.keyDown(window, { key: '-' });
  fireEvent.keyDown(window, { key: 'r' });
  fireEvent.keyDown(window, { key: '0' });

  fireEvent.click(screen.getByLabelText('Perbesar gambar'));
  fireEvent.click(screen.getByLabelText('Perkecil gambar'));
  fireEvent.click(screen.getByLabelText('Putar gambar 90 derajat'));
  fireEvent.click(screen.getByLabelText('Reset zoom'));
  fireEvent.click(screen.getByLabelText('Unduh gambar'));
  await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());

  const img = screen.getByAltText('Foto A');
  fireEvent.load(img);
  fireEvent.doubleClick(img);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});

// Verifies postTestEditor distributes points and edge cases.
test('PostTestEditor distributes points and edge cases', async () => {
  expect(resolveQuizImageUrl('uploads/q.png')).toContain('/uploads/q.png');
  expect(emptyPostTestQuestion().questionType).toBe('pg');

  const onChange = jest.fn();
  const initialQuiz = {
    title: 'Post Test K3',
    description: '',
    passingScore: 75,
    maxTabViolations: 3,
    status: 'published',
    questions: [
      { questionType: 'pg', text: 'Soal 1?', options: ['A', 'B', 'C', 'D'], correctOption: 0, points: 40 },
      { questionType: 'pg', text: 'Soal 2?', options: ['A', 'B', 'C', 'D'], correctOption: 1, points: 40 },
    ],
  };

  render(<PostTestEditor value={initialQuiz} onChange={onChange} modeLabel="Post Test" />);

  // Passing score & distribute evenly to 100
  fireEvent.change(screen.getByLabelText(/KKM \/ Passing Score/i), { target: { value: '80' } });
  expect(onChange).toHaveBeenCalled();

  fireEvent.click(screen.getByText('Bagi Rata 100'));
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({
      questions: expect.arrayContaining([expect.objectContaining({ points: 50 })]),
    })
  );

  globalThis.URL.createObjectURL = jest.fn(() => 'blob:xlsx');
  globalThis.URL.revokeObjectURL = jest.fn();
  fireEvent.click(screen.getByText('Template'));
  fireEvent.click(screen.getByText('Export'));

  // Import valid 100-pt CSV -> exceeds 100 combined with existing 80 -> triggers replace confirm
  const csvContent =
    'No,Tipe Soal,Pertanyaan,Poin,Opsi A,Opsi B,Opsi C,Opsi D,Opsi E,Opsi F,Kunci,Ket\n1,PG,Soal CSV?,60,Opt A,Opt B,Opt C,Opt D,,,A,\n2,ESSAY,Uraian CSV?,40,,,,,,,,Kunci B';
  const csvFile = {
    name: 'soal.csv',
    text: async () => csvContent,
    arrayBuffer: async () => new TextEncoder().encode(csvContent).buffer,
  };
  const fileInput = document.querySelector('input[type="file"][accept=".xlsx,.csv"]');
  fireEvent.change(fileInput, { target: { files: [csvFile] } });
  await waitFor(() => expect(showAlert.confirm).toHaveBeenCalled());
  expect(onChange).toHaveBeenCalled();
});
