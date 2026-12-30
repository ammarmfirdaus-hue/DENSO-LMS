import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, act, waitFor, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { mock_apiMock, mock_alertMock, mock_compressMock } = {
  mock_apiMock: jest.fn(async (url) => {
    const u = String(url);
    if (u.includes('/notifications/members'))
      return { members: [{ npk: '400001', name: 'Dina', role: 'student', email: 'd@d.co' }] };
    if (u.includes('/notifications/upload-image')) return { imageUrl: '/uploads/img.webp' };
    if (u.includes('/notifications')) {
      return {
        recipients: [{ npk: '400001' }],
        emailQueued: 1,
        notifications: [{ notification_id: 1, title: 'Hi', message: 'Body', category: 'system', is_read: 0 }],
      };
    }
    if (u.includes('/all-quiz-attempts')) {
      return {
        student: { npk: '400001', fullname: 'Dina' },
        attempts: [
          {
            attempt_id: 1,
            course_code: 'C1',
            course_title: 'LOTO',
            exam_label: 'Post Test',
            quiz_type: 'post_test',
            score: 80,
            score_released: false,
            invalid_weight: true,
            ungraded_manual_count: 1,
            passing_score: 75,
          },
          {
            attempt_id: 2,
            course_code: 'C1',
            course_title: 'LOTO',
            exam_label: 'Quiz Modul',
            quiz_type: 'module_quiz',
            score: 90,
            score_released: false,
            invalid_weight: false,
            ungraded_manual_count: 0,
            passing_score: 75,
          },
        ],
      };
    }
    return { ok: true };
  }),
  mock_alertMock: {
    error: jest.fn(),
    success: jest.fn(),
    info: jest.fn(),
    warning: jest.fn(),
    confirm: jest.fn(async () => true),
  },
  mock_compressMock: jest.fn(async () => new File(['webp'], 'out.webp', { type: 'image/webp' })),
};

jest.mock('../../src/api/client', () => ({ api: mock_apiMock, fetchApi: jest.fn() }));
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/utils/compress-forum-image', () => ({ compressImageToWebP: mock_compressMock }));

const { translateRaw } = require('../../src/utils/i18n/translator');
const { syncDocumentTitle } = require('../../src/utils/i18n/domTranslator');
const { useNotificationsState } = require('../../src/features/notifications/hooks/useNotificationsState');
const { useOverallGradingState } = require('../../src/features/grades/hooks/useOverallGradingState');
const { useCreateCourseState } = require('../../src/features/courses/hooks/useCreateCourseState');
const QuizEditorModal = require('../../src/features/quizzes/components/quizzes-page/QuizEditorModal').default;

describe('i18n rules, hooks, and QuizEditorModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock');
    globalThis.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    cleanup();
  });

  // covers all PATTERN_RULES in translator.js and syncDocumentTitle.
  it('covers all PATTERN_RULES in translator.js and syncDocumentTitle', () => {
    const patternSamples = [
      'Menampilkan 1-10 dari 25 data',
      'Total 15 peserta terdaftar',
      'Total 8 course',
      '4 pesan belum dibaca',
      'Menampilkan sampai 100 notifikasi terakhir.',
      'Departemen (8)',
      'Jabatan / Posisi (17)',
      'Penempatan Plant (3)',
      'Selesai / 10 Peserta',
      '5 soal Post Test',
      '5 soal',
      '3 konten materi',
      '2 topik diskusi',
      '4 balasan',
      '3 sesi aktif',
      '6 materi terbit',
      '12 peserta aktif',
      'UBAH TEACHER',
      'Semua (5)',
      '2 menunggu',
      '3 ujian dipilih',
      '1/2 dipilih',
      'Publikasikan (4)',
      'Kelola Post Test (5 soal)',
      'Target: Semua Student',
      'Teacher: Raka',
      'Dari Hendra Wijaya',
      'Halaman 1 dari 3',
      '10 / hal',
      'Sesi 2',
      'Menunggu Reviewer: Rini',
      'Draft · Belum diajukan ke Reviewer',
      '2 hari yang lalu',
      '3 jam yang lalu',
      '5 menit yang lalu',
      'Daftar Course (6)',
      'Ujian (2)',
      'Total 9 course',
      '4 Course',
      'Sesi 1 · Pengenalan',
      'LOTO (3 berjalan)',
      '2 Wajib · 1 Pilihan',
      '5 materi terpublikasi',
      'Nilai 88,5',
      '3 selesai dari 5 Aktivitas',
      '7 kejadian',
      '2 course menunggu persetujuan reviewer',
      '3 permintaan akses course →',
      '4 permintaan',
      '1 hari lalu',
      '2 hari lalu',
      '1 jam lalu',
      '2 jam lalu',
      '1 menit lalu',
      '2 menit lalu',
      '3 selesai dari 4',
      '12 Des 2026 10.00',
      '4 Terbit',
      '3 dinilai',
      '4/5 benar',
      '10 menit baca',
      '5 soal Pretest',
      'Kelola Soal Pretest (5)',
      'Pretest aktif dengan 5 soal (KKM 75).',
      '3 konten materi · 5 soal Quiz Modul',
      'Quiz Modul (5 soal)',
      'Sesi & Materi (4 sesi)',
      'Student Mengerjakan (2 aktif · 10 peserta)',
      'Post Test (10 soal)',
      'Target Peserta (Semua)',
      'Review & Publikasi (Dipublikasikan)',
      '2 selesai · 1 belum mulai · 3 terdaftar',
      'Aktif di portal Student · Wajib · 20 student aktif',
      'Target: Specific (3 student)',
      '2 ujian siap dipublikasikan',
      'DX-K3-001 · UJIAN (2)',
      'Student Selesai 100% (4)',
      'Semua Dokumen Terkirim (2)',
      'DX-K3-001 — 4 course selesai',
      'Semua Modul (6)',
      'Menampilkan 5 dari 10 izin sistem.',
      'PERCAKAPAN SISWA (3)',
      'Semua Catatan (12)',
      'Menampilkan 5 dari 12 catatan aktivitas terbaru.',
      'Unduh Data Pilihan (2)',
      '2 dari 4 jenis data dipilih secara manual.',
      'Daftar Sesi (4)',
      'Perbarui foto profil, identitas, peran, organisasi, dan kredensial Dina (400001)',
      'Kelola diskusi peserta untuk DX-K3-001',
      'Halaman 2',
      'Ketik nomor halaman (1-5) lalu tekan Enter',
      'Sampul LOTO',
      'Hapus course DX-01',
      'Hapus akun Dina',
      'Nonaktifkan Dina',
      'Pilih akun Raka',
      'Kirim sertifikat untuk Dina',
      'Ekspor nilai Dina',
      'Masuk forum DX-01',
      'Showing 1 of 5 course yang tersedia.',
      '2 of 10 akun',
      'course yang tersedia.',
      'akun',
      'Status: Dipublikasikan',
      'Ringkasan untuk Admin',
    ];
    for (const s of patternSamples) {
      const out = translateRaw(s);
      expect(typeof out).toBe('string');
      expect(out.length).toBeGreaterThan(0);
    }
    document.title = 'Dashboard | Portal Pengelola & Pengajar';
    syncDocumentTitle('en');
    expect(document.title).toContain('Dashboard');
  });

  // covers useNotificationsState send, markRead, and edge cases.
  it('covers useNotificationsState send, markRead, and edge cases', async () => {
    const wrapper = ({ children }) => <MemoryRouter initialEntries={['/notifications']}>{children}</MemoryRouter>;
    const { result } = renderHook(() => useNotificationsState({ isAdmin: true, canSendNotifications: true }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    const form = document.createElement('form');
    form.innerHTML =
      '<input name="title" value="Info"/><input name="message" value="Pesan"/><input name="category" value="system"/><input name="priority" value="normal"/>';

    act(() => result.current.setTargetMode('members'));
    await act(async () => {
      await result.current.sendNotification({ preventDefault() {}, currentTarget: form });
    });
    expect(mock_alertMock.warning).toHaveBeenCalled();

    const initialRoles = [...result.current.targetRoles];
    act(() => {
      result.current.setTargetMode('role');
      for (const r of initialRoles) result.current.toggleAudience(r);
    });
    await act(async () => {
      await result.current.sendNotification({ preventDefault() {}, currentTarget: form });
    });
    expect(result.current.targetRoles).toHaveLength(0);

    act(() => {
      result.current.toggleAudience('student');
      result.current.setSendEmail(true);
    });
    await act(async () => {
      await result.current.sendNotification({ preventDefault() {}, currentTarget: form });
      await result.current.markRead(1);
      await result.current.markAllRead();
      await result.current.deleteNotification({ notification_id: 1, title: 'Hi' });
      await result.current.clearNotificationHistory();
    });
    expect(mock_alertMock.success).toHaveBeenCalled();
  });

  // covers useOverallGradingState blocking guards and toggleAttempt.
  it('covers useOverallGradingState blocking guards and toggleAttempt', async () => {
    const { result } = renderHook(() =>
      useOverallGradingState({
        studentRow: {
          student_npk: '400001',
          student_name: 'Dina',
          courses: [{ course_code: 'C1', course_title: 'LOTO', progress: 100 }],
        },
        canEditGrades: true,
        refreshNonce: 0,
        onOpenQuizAnswers: jest.fn(),
        onPublished: jest.fn(),
      })
    );
    await waitFor(() => expect(result.current.attempts).toHaveLength(2));

    act(() => {
      result.current.toggleAttempt(1);
      result.current.toggleAttempt(2);
    });
    await act(async () => {
      await result.current.handleSubmit({ preventDefault() {} });
    });
    expect(result.current.readyCount).toBe(1);
    expect(result.current.validation).toBeTruthy();
  });

  // covers useCreateCourseState duplicate pretest alert.
  it('covers useCreateCourseState duplicate pretest alert', () => {
    let draft = { sessions: [{ key: 's1', sessionCategory: 'pretest', title: 'Pretest', materials: [] }] };
    const setDraft = jest.fn((p) => {
      draft = typeof p === 'function' ? p(draft) : { ...draft, ...p };
    });
    const { result } = renderHook(() =>
      useCreateCourseState({ draft, setDraft, trainerNpk: '300001', canAssignTrainer: true })
    );

    act(() => result.current.openAddSessionModal('pretest'));
    act(() => result.current.setNewSessionTitle('Pretest Kedua'));
    act(() => result.current.handleConfirmAddSession({ preventDefault() {}, stopPropagation() {} }));
    expect(draft.sessions.filter((s) => s.sessionCategory === 'pretest')).toHaveLength(1);
  });

  // covers QuizEditorModal inputs, question/option edits, and submit.
  it('covers QuizEditorModal inputs, question/option edits, and submit', () => {
    const setEditor = jest.fn();
    const onSave = jest.fn((e) => e.preventDefault());
    const editor = {
      course: { course_code: 'DX-01', title: 'LOTO' },
      sessionNumber: 1,
      title: 'Quiz 1',
      passingScore: 75,
      maxTabViolations: 3,
      description: 'Aturan',
      status: 'draft',
      questions: [
        { text: 'Pertanyaan 1?', options: ['A', 'B', 'C'], correctOption: 0 },
        { text: 'Pertanyaan 2?', options: ['X', 'Y'], correctOption: 1 },
      ],
    };

    render(<QuizEditorModal editor={editor} setEditor={setEditor} onSave={onSave} onClose={jest.fn()} busy={false} />);
    const numInput = screen.getByRole('spinbutton', { name: /Maks\. Peringatan Pelanggaran/i });
    fireEvent.change(numInput, { target: { value: '' } });
    fireEvent.blur(numInput);
    fireEvent.click(screen.getByRole('button', { name: /Tambah Pertanyaan/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Tambah Opsi/i })[0]);
    fireEvent.click(screen.getAllByLabelText(/Hapus opsi 1/i)[0]);
    fireEvent.change(screen.getAllByPlaceholderText('Opsi 1')[0], { target: { value: 'Opsi Baru' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Quiz/i }));
    expect(
      translateRaw(
        'Platform pembelajaran digital terintegrasi untuk meningkatkan kompetensi, produktivitas, dan standar kualitas operasional secara berkelanjutan.'
      )
    ).toContain('Integrated digital learning platform');
    expect(translateRaw('Kalimat acak yang tidak ada kamus untuk pengujian ini')).toBeNull();
    expect(setEditor).toHaveBeenCalled();
    expect(onSave).toHaveBeenCalled();
  });
});
