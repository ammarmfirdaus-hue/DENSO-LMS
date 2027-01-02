import React from 'react';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    api: jest.fn(async (path, opts) => {
      if (path.includes('/support-chat/conversations') && (!opts?.method || opts.method === 'GET')) {
        return {
          data: [
            {
              student_id: 1,
              student_npk: '400001',
              student_name: 'Dina Rahmawati',
              last_message: 'Butuh bantuan',
              last_sender_role: 'student',
              unread_count: 2,
              last_message_at: '2026-12-23T08:00:00Z',
            },
          ],
        };
      }
      if (path.includes('/support-chat/messages') && (!opts?.method || opts.method === 'GET')) {
        return {
          data: [
            {
              message_id: 11,
              student_id: 1,
              sender_role: 'student',
              sender_name: 'Dina',
              message_text: 'Halo admin',
              created_at: '2026-12-23T08:00:00Z',
            },
          ],
          presence: { online: true, online_count: 1 },
        };
      }
      if (path.includes('/support-chat/messages') && opts?.method === 'POST') {
        return {
          data: {
            message_id: 12,
            student_id: 1,
            sender_role: 'admin',
            sender_name: 'Admin',
            message_text: 'Siap dibantu',
            created_at: '2026-12-23T08:01:00Z',
          },
        };
      }
      if (opts?.method === 'DELETE') return { deleted: true };
      return {};
    }),
  };
});

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    confirm: jest.fn(async () => true),
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
  },
}));

jest.mock('../../src/utils/userGuide', () => ({
  getPageGuideInfo: jest.fn(() => ({
    pageName: 'Dashboard LMS',
    roleLabel: 'Admin',
    roleSummary: 'Ringkasan aktivitas LMS dan KPI utama.',
    sections: [
      { index: 1, label: 'Ringkasan KPI', description: 'Melihat statistik total course.' },
      { index: 2, label: 'Grafik Tren', description: 'Pantau tren harian.' },
    ],
  })),
  startUserGuide: jest.fn(),
}));

jest.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: jest.fn(() => ({
    promise: Promise.resolve({
      numPages: 2,
      destroy: jest.fn(),
      getPage: jest.fn(async () => ({
        getViewport: ({ scale }) => ({ width: 400 * scale, height: 600 * scale }),
        render: () => ({ promise: Promise.resolve() }),
      })),
    }),
  })),
}));

const FloatingGuideBubble = require('../../src/components/FloatingGuideBubble').default;
const PdfCanvasViewer = require('../../src/features/materials/PdfCanvasViewer').default;
const {
  default: PostTestEditor,
  emptyPostTestQuestion,
  resolveQuizImageUrl,
} = require('../../src/features/quizzes/components/PostTestEditor');
const DX_LMS_M_Support_Chat = require('../../src/features/support-chat/DX_LMS_M_Support_Chat').default;
const ProgressiveImage = require('../../src/components/ProgressiveImage').default;

describe('FloatingGuideBubble, PdfCanvasViewer, and edge cases', () => {
  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  // Opens and closes FloatingGuideBubble popover and starts guided.
  it('opens and closes FloatingGuideBubble popover and starts guided', async () => {
    localStorage.setItem('dls_guide_bubble_pos', JSON.stringify({ x: 80, y: 120 }));
    const { rerender } = render(
      <MemoryRouter initialEntries={['/']}>
        <FloatingGuideBubble role="admin" inlineHeader={false} />
      </MemoryRouter>
    );
    const btn = screen.getByRole('button');
    fireEvent.mouseEnter(btn);
    fireEvent.keyDown(btn, { key: 'Enter' });
    expect(await screen.findByText(/Dashboard LMS/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tutup panduan/i }));
    fireEvent.pointerDown(btn, { button: 0, pointerId: 1, clientX: 80, clientY: 120 });
    fireEvent.pointerMove(btn, { pointerId: 1, clientX: 120, clientY: 160 });
    fireEvent.pointerUp(btn, { pointerId: 1, clientX: 120, clientY: 160 });

    rerender(
      <MemoryRouter initialEntries={['/courses']}>
        <FloatingGuideBubble role="teacher" inlineHeader />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /Panduan Interaktif Halaman/i }));
    fireEvent.click(await screen.findByText(/Mulai Tur Lengkap Halaman Ini/i));
    expect(screen.queryByText(/Mulai Tur Lengkap Halaman Ini/i)).toBeNull();
  });

  // renders PdfCanvasViewer pages, zooms in/out, and edge cases.
  it('renders PdfCanvasViewer pages, zooms in/out, and edge cases', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = jest.fn(async (url) => {
      if (String(url).includes('fail.pdf')) return { ok: false, status: 404 };
      return { ok: true, arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer };
    });

    const { rerender } = render(<PdfCanvasViewer fileUrl="/uploads/panduan.pdf" fileName="panduan.pdf" />);
    await waitFor(() => {
      expect(screen.getByText('Halaman 1')).toBeTruthy();
    });
    expect(screen.getByText('Halaman 2')).toBeTruthy();

    const btns = screen.getAllByRole('button');
    btns.forEach((b) => fireEvent.click(b));

    rerender(<PdfCanvasViewer fileUrl="/uploads/fail.pdf" fileName="fail.pdf" />);
    await waitFor(() => {
      expect(screen.getByText(/Gagal memuat dokumen/i)).toBeTruthy();
    });
    globalThis.fetch = origFetch;
  });

  // Verifies manages PostTestEditor questions and edge cases.
  it('manages PostTestEditor questions and edge cases', () => {
    expect(emptyPostTestQuestion().questionType).toBe('pg');
    expect(resolveQuizImageUrl('/uploads/q.webp')).toContain('/uploads/q.webp');

    let latest = {
      title: 'Post Test K3',
      description: 'Evaluasi akhir',
      passingScore: 75,
      status: 'published',
      questions: [
        { questionType: 'pg', text: 'Soal 1', options: ['A', 'B'], correctOption: 0, points: 40 },
        { questionType: 'pg', text: 'Soal 2', options: ['C', 'D'], correctOption: 1, points: 40 },
      ],
    };
    const onChange = jest.fn((next) => {
      latest = next;
    });
    const { rerender } = render(<PostTestEditor value={latest} onChange={onChange} />);

    fireEvent.click(screen.getByText(/Bagi Rata 100/i));
    expect(onChange).toHaveBeenCalled();
    expect(latest.questions[0].points + latest.questions[1].points).toBe(100);

    rerender(<PostTestEditor value={latest} onChange={onChange} />);
    const addBtn = screen.getByRole('button', { name: /Tambah Soal/i });
    fireEvent.click(addBtn);
    expect(screen.getByText(/Soal 1/)).toBeTruthy();
  });

  // Loads Support Chat conversations and edge cases.
  it('loads Support Chat conversations and edge cases', async () => {
    class MockEventSource {
      constructor() {
        this.listeners = {};
      }
      addEventListener(name, fn) {
        this.listeners[name] = fn;
      }
      close() {}
    }
    globalThis.EventSource = MockEventSource;

    render(
      <MemoryRouter>
        <DX_LMS_M_Support_Chat />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/Dina Rahmawati/i).length).toBeGreaterThan(0);
    });
    await waitFor(() => {
      expect(screen.getAllByText(/Halo admin/i).length).toBeGreaterThan(0);
    });

    const input = screen.getByPlaceholderText(/Tulis balasan|Ketik pesan/i);
    fireEvent.change(input, { target: { value: 'Siap dibantu' } });
    const form = input.closest('form');
    if (form) fireEvent.submit(form);

    await waitFor(() => {
      expect(screen.getAllByText(/Siap dibantu/i).length).toBeGreaterThan(0);
    });
    const refreshBtn = screen.queryByRole('button', { name: /Muat Ulang/i });
    if (refreshBtn) fireEvent.click(refreshBtn);
    const delBtn = screen.queryByRole('button', { name: /Hapus/i });
    if (delBtn) fireEvent.click(delBtn);
  });

  // renders ProgressiveImage loading, loaded, and edge cases.
  it('renders ProgressiveImage loading, loaded, and edge cases', () => {
    const { container, rerender } = render(
      <ProgressiveImage src="/uploads/thumb.webp" alt="Cover Course" fallback={<span>No Image</span>} />
    );
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    fireEvent.load(img);
    fireEvent.error(img);

    rerender(<ProgressiveImage src="" alt="Empty Cover" />);
    expect(container.querySelector('.dls-img-skeleton')).not.toBeNull();
  });
});
