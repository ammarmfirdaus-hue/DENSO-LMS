import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { mock_apiMock, mock_fetchApiMock, mock_alertMock, mock_xlsxMock } = {
  mock_apiMock: jest.fn(async (url) => {
    if (url === '/courses') return { course: { course_id: 10, course_code: 'DX-NEW', public_id: 'pub-10' } };
    if (url.includes('/sessions') && !url.includes('/materials')) return { session: { session_id: 21 } };
    return { ok: true };
  }),
  mock_fetchApiMock: jest.fn(async () => ({
    ok: true,
    headers: { get: () => 'image/png' },
    blob: async () => new Blob(['png-bytes'], { type: 'image/png' }),
  })),
  mock_alertMock: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() },
  mock_xlsxMock: jest.fn(),
};

jest.mock('../../src/api/client', () => ({ api: mock_apiMock, fetchApi: mock_fetchApiMock }));
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: mock_xlsxMock,
  formatNpkAndName: (n, f) => `${n} / ${f}`,
}));
jest.mock('../../src/features/materials/PdfCanvasViewer', () => ({
  __esModule: true,
  default: ({ title }) => require('react').createElement('div', { 'data-testid': 'pdf-canvas-stub' }, title),
}));

const { lookupDict, translateRaw } = require('../../src/utils/i18n/translator');
const { default: MediaCover, externalPreview } = require('../../src/features/materials/submission-card/MediaCover');
const DashboardRecentLists = require('../../src/features/dashboard/components/DashboardRecentLists').default;
const {
  prepareCourseSessionsForSubmit,
  executeCreateCourseSequence,
} = require('../../src/features/courses/services/submitCreateCourse');
const StudentAnswerFilePreview =
  require('../../src/features/grades/components/quiz-answers/StudentAnswerFilePreview').default;
const { normalizeRole, getRoleLabel, buildPageConfig } = require('../../src/utils/user-guide/tourConfigs');
const { MENU_GROUPS, isSubmenuMatch, isParentRouteActive, getChildBadge } = require('../../src/config/menuConfig');
const UserDetailModal = require('../../src/features/users/components/users-page/UserDetailModal').default;
const { formatActivityType, exportUsersExcel } = require('../../src/features/users/utils/usersUtils');

describe('frontend translator, components, and helpers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-preview-url');
    globalThis.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    cleanup();
  });

  // covers i18n translator lookupDict and translateRaw regex rules.
  it('covers i18n translator lookupDict and translateRaw regex rules', () => {
    expect(lookupDict('Semua')).toBeTruthy();
    expect(translateRaw('')).toBeNull();
    expect(translateRaw('123 — %')).toBeNull();
    const samples = [
      'Halo, Hendra Wijaya',
      'Menampilkan 1-10 dari 45 data',
      'Menampilkan 3 item',
      'Total 12 peserta',
      '10 Course',
      '5 Sesi',
      '4 Materi',
      '8 Soal',
      '3 Tugas',
      '20 Peserta',
      '15 Menit',
      '09.30 WIB',
      'Target: Produksi',
      'Teacher: Raka',
      'Oleh: Admin',
      'Dari: HRD',
      'Sesi 2: K3 LOTO',
      'Pertemuan 1: Pembukaan',
      'Modul 3: Quality',
      'Halaman 2 dari 6',
      '10/20',
      '3/5 selesai',
      '80% selesai',
      'Buka File',
      'Unduh PDF',
      'Hapus Sesi',
      'Edit Akun',
      'Detail Nilai',
      'Kelola Quiz',
      'Buat Course',
      'Tambah Materi',
      'Simpan Nilai',
      'Kirim Email',
      'Pilih Role',
      'Cari nama',
      'Ketik NPK',
      'Daftar Student',
      'Ringkasan Progres',
      'Manajemen Course',
      'Kursus untuk Produksi',
      'Materi pada Sesi 1',
      'Panduan tentang Safety',
      'Grafik dengan Data',
      'Belum ada data',
      'Sudah terbit',
      'Wajib diisi',
      'Opsional saja',
      'Semua peserta',
      'Lihat Detail',
      'Tutup Modal',
      'Batal Simpan',
      'Aktif sekarang',
      'Nonaktif sementara',
    ];
    for (const s of samples) {
      const out = translateRaw(s);
      expect(out === null || typeof out === 'string').toBe(true);
    }
  });

  // covers MediaCover externalPreview variants and all media types.
  it('covers MediaCover externalPreview variants and all media types', () => {
    expect(externalPreview('https://youtu.be/dQw4w9WgXcQ')).toBeTruthy();
    expect(externalPreview('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeTruthy();
    expect(externalPreview('https://www.tiktok.com/@denso/video/123456')).toBeTruthy();
    expect(externalPreview('https://www.instagram.com/reel/Cxyz123/')).toBeTruthy();
    expect(externalPreview('https://example.com/docs')).toBeTruthy();
    expect(externalPreview('not-a-url')).toBeNull();

    const onPreview = jest.fn();
    const items = [
      { material_type: 'video', file_path: '/uploads/a.mp4', title: 'Video MP4' },
      { material_type: 'image', file_url: '/img/a.png', title: 'Diagram PNG' },
      { material_type: 'link', content: 'https://youtu.be/dQw4w9WgXcQ', title: 'YT Link' },
      { material_type: 'link', content: 'https://docs.example.com', title: 'Doc Link' },
      { material_type: 'pdf', title: 'SOP PDF' },
      { material_type: 'document', title: 'Docx' },
      { material_type: 'audio', title: 'Audio Briefing' },
      { material_type: 'text', content: 'Ringkasan teks keselamatan kerja', title: 'Bacaan' },
    ];
    for (const item of items) {
      const { unmount } = render(<MediaCover item={item} onPreview={onPreview} />);
      fireEvent.click(screen.getByRole('button'));
      unmount();
    }
    expect(onPreview).toHaveBeenCalledTimes(items.length);
  });

  // covers DashboardRecentLists loading, empty, and populated views.
  it('covers DashboardRecentLists loading, empty, and populated views', () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <DashboardRecentLists loading courses={[]} activities={[]} />
      </MemoryRouter>
    );
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);

    rerender(
      <MemoryRouter>
        <DashboardRecentLists loading={false} courses={[]} activities={[]} />
      </MemoryRouter>
    );
    expect(screen.getByText(/Belum ada kursus/i)).toBeTruthy();

    rerender(
      <MemoryRouter>
        <DashboardRecentLists
          loading={false}
          courses={[
            {
              course_id: 1,
              public_id: 'c1',
              course_code: 'DX-01',
              category: 'Wajib',
              title: 'LOTO',
              trainer_name: 'Raka',
              total_sessions: 3,
              total_materials: 5,
            },
          ]}
          activities={[
            {
              activity_id: 1,
              activity_type: 'COURSE_CREATED',
              job_id: 'JOB-99',
              description: 'Course dibuat',
              status: 'success',
              actor_name: 'Admin',
              actor_npk: '100001',
            },
            { activity_id: 2, activity_type: 'LOGIN', description: 'Login staf', status: 'failed', actor_name: 'Budi' },
          ]}
        />
      </MemoryRouter>
    );
    expect(screen.getByText(/DX-01/)).toBeTruthy();
    expect(screen.getByText(/Course dibuat/i)).toBeTruthy();
  });

  // covers prepareCourseSessionsForSubmit validations.
  it('covers prepareCourseSessionsForSubmit validations', async () => {
    const warnTitle = prepareCourseSessionsForSubmit(
      [{ sessionCategory: 'modul', title: 'A', materials: [{ key: 'm1', title: 'Mat' }] }],
      {}
    );
    expect(warnTitle.warning?.title).toContain('Judul Sesi');

    const warnViol = prepareCourseSessionsForSubmit(
      [
        {
          sessionCategory: 'modul',
          title: 'Sesi 1',
          materials: [],
          quiz: {
            maxTabViolations: 25,
            questions: [{ text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 100 }],
          },
        },
      ],
      {}
    );
    expect(warnViol.warning?.title).toContain('Batas Peringatan');

    const warnPts = prepareCourseSessionsForSubmit(
      [
        {
          sessionCategory: 'pretest',
          title: 'Pretest',
          materials: [],
          quiz: { maxTabViolations: 2, questions: [{ text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 50 }] },
        },
      ],
      {}
    );
    expect(warnPts.warning?.title).toContain('Total Skor');

    const { preparedSessions } = prepareCourseSessionsForSubmit(
      [
        {
          sessionCategory: 'pretest',
          title: 'Pretest Awal',
          status: 'active',
          hasQuiz: true,
          quiz: {
            title: 'Pretest',
            passingScore: 70,
            maxTabViolations: 2,
            questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 100 }],
          },
        },
        {
          sessionCategory: 'modul',
          title: 'Modul Inti',
          status: 'active',
          hasQuiz: true,
          materials: [
            {
              key: 'k1',
              title: 'Bacaan 1',
              type: 'text',
              content: 'Materi lengkap keselamatan kerja di lini perakitan.',
            },
          ],
          quiz: {
            title: 'Quiz Modul',
            passingScore: 75,
            maxTabViolations: 3,
            questions: [{ questionType: 'pg', text: 'Q2', options: ['A', 'B'], correctOption: 0, points: 100 }],
          },
        },
        {
          sessionCategory: 'posttest',
          title: 'Post Test',
          status: 'active',
          hasQuiz: true,
          quiz: {
            title: 'Post Test',
            passingScore: 80,
            maxTabViolations: 2,
            questions: [{ questionType: 'pg', text: 'Q3', options: ['A', 'B'], correctOption: 0, points: 100 }],
          },
        },
      ],
      {}
    );
    expect(preparedSessions).toHaveLength(3);

    const coverFile = new File(['img'], 'cover.png', { type: 'image/png' });
    const res1 = await executeCreateCourseSequence({
      courseCode: 'DX-NEW',
      title: 'New Course',
      category: 'Wajib',
      targetDivision: 'Produksi',
      trainerNpk: '300001',
      description: 'Desc',
      enrollmentScope: 'all',
      targetStudentNpks: [],
      coverFile,
      preparedSessions,
      materialFiles: {},
      effectivePublishMode: 'submit_review',
      reviewerEmail: 'rev@denso.co.id',
      reviewComment: 'Tolong cek',
    });
    expect(res1.publicId).toBe('pub-10');

    await executeCreateCourseSequence({
      courseCode: 'DX-NEW',
      title: 'New Course',
      category: 'Opsional',
      targetDivision: '',
      trainerNpk: '300001',
      description: 'Desc',
      enrollmentScope: 'all',
      targetStudentNpks: [],
      coverFile: null,
      preparedSessions: [],
      materialFiles: {},
      effectivePublishMode: 'publish_now',
    });
    expect(mock_apiMock).toHaveBeenCalledWith('/courses/10/publish', expect.any(Object));
  });

  // covers StudentAnswerFilePreview for empty, image, and edge cases.
  it('covers StudentAnswerFilePreview for empty, image, and edge cases', async () => {
    const emptyView = render(<StudentAnswerFilePreview answer={{}} />);
    expect(screen.getByText(/belum mengunggah/i)).toBeTruthy();
    emptyView.unmount();

    const anchorClick = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const imgView = render(
      <StudentAnswerFilePreview
        answer={{ fileUrl: '/ans/1.png', originalName: 'ans.png', mimeType: 'image/png', size: 2048 }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Pratinjau Canvas/i }));
    await waitFor(() => expect(mock_fetchApiMock).toHaveBeenCalledWith('/ans/1.png'));
    fireEvent.click(screen.getByRole('button', { name: /Unduh/i }));
    await waitFor(() => expect(anchorClick).toHaveBeenCalled());
    imgView.unmount();

    mock_fetchApiMock.mockResolvedValueOnce({
      ok: true,
      headers: { get: () => 'application/pdf' },
      blob: async () => new Blob(['%PDF'], { type: 'application/pdf' }),
    });
    const pdfView = render(
      <StudentAnswerFilePreview
        answer={{ fileUrl: '/ans/2.pdf', originalName: 'ans.pdf', mimeType: 'application/pdf', size: 4096 }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Pratinjau Canvas/i }));
    expect(await screen.findByTestId('pdf-canvas-stub')).toBeTruthy();
    pdfView.unmount();

    mock_fetchApiMock.mockResolvedValue({ ok: false, headers: { get: () => '' } });
    const errView = render(
      <StudentAnswerFilePreview
        answer={{ fileUrl: '/ans/err.pdf', originalName: 'err.pdf', mimeType: 'application/pdf' }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Pratinjau Canvas/i }));
    expect(await screen.findByText(/Gagal memuat file/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Unduh/i }));
    await waitFor(() => expect(mock_alertMock.error).toHaveBeenCalled());
    errView.unmount();
    anchorClick.mockRestore();
  });

  // covers tourConfigs, menuConfig, users utils, and UserDetailModal.
  it('covers tourConfigs, menuConfig, users utils, and UserDetailModal', () => {
    expect(normalizeRole('Administrator')).toBe('admin');
    expect(normalizeRole('Trainer')).toBe('teacher');
    expect(normalizeRole('Reviewer')).toBe('reviewer');
    expect(normalizeRole('guest')).toBe('staff');
    expect(getRoleLabel('admin')).toContain('Administrator');
    expect(getRoleLabel('teacher')).toContain('Teacher');
    expect(getRoleLabel('reviewer')).toContain('Reviewer');
    expect(getRoleLabel('guest')).toContain('Pengguna Portal');

    const paths = [
      '/',
      '/courses',
      '/courses/new',
      '/courses/view/1',
      '/materials',
      '/quizzes',
      '/grades',
      '/certificates',
      '/users',
      '/enrollments',
      '/reviewers',
      '/forum',
      '/notifications',
      '/activity',
      '/roles',
      '/settings/api',
      '/settings/backup',
      '/settings/backup/restore',
      '/support-chat',
      '/help',
      '/unknown',
    ];
    for (const p of paths) {
      expect(buildPageConfig(p, 'admin').pageName).toBeTruthy();
      expect(buildPageConfig(p, 'teacher').roleSummary).toBeTruthy();
    }

    expect(isSubmenuMatch('/', { pathname: '/', search: '', hash: '' }, MENU_GROUPS[0].links)).toBe(true);
    expect(
      isSubmenuMatch(
        '/courses?category=Wajib#courses-list',
        { pathname: '/courses', search: '?category=Wajib', hash: '' },
        MENU_GROUPS[1].links[0].children
      )
    ).toBe(true);
    expect(
      isSubmenuMatch(
        '/courses#courses-list',
        { pathname: '/courses', search: '?category=Wajib', hash: '' },
        MENU_GROUPS[1].links[0].children
      )
    ).toBe(false);
    expect(isSubmenuMatch('/users#add-user', { pathname: '/users', search: '', hash: '#add-user' }, [])).toBe(true);
    expect(isParentRouteActive(MENU_GROUPS[1].links[0], { pathname: '/courses', search: '', hash: '' })).toBe(true);
    expect(getChildBadge('materials', '/materials?status=pending_admin', { materials: 3 })).toBe(3);
    expect(getChildBadge('enrollments', '/enrollments?status=pending', { enrollments: 2 })).toBe(2);
    expect(getChildBadge('notifications', '/notifications?filter=unread', { notifications: 5 })).toBe(5);
    expect(getChildBadge('courses', '/courses', null)).toBeNull();

    expect(formatActivityType('')).toBe('Aktivitas');
    expect(formatActivityType('course_completed')).toBe('Kursus Selesai');
    expect(formatActivityType('custom_event')).toBe('Custom Event');
    exportUsersExcel([
      {
        employee_npk: '400001',
        fullname: 'Dina',
        email: 'd@d.co',
        role: 'student',
        status: 'active',
        department: 'Produksi',
        birth_date: '2000-01-01',
      },
      { employee_npk: '200001', fullname: 'Rini', role: 'reviewer', status: 'inactive', active_reviews: 2 },
    ]);
    expect(mock_xlsxMock).toHaveBeenCalledTimes(1);

    const onClose = jest.fn();
    const onEdit = jest.fn();
    const onEmail = jest.fn();
    render(
      <UserDetailModal
        viewingUser={{ employee_npk: '400001', fullname: 'Dina', role: 'student', status: 'active', email: 'd@d.co' }}
        userDetailData={{
          user: {
            employee_npk: '400001',
            fullname: 'Dina',
            role: 'student',
            status: 'active',
            email: 'd@d.co',
            profileComplete: true,
            created_at: '2026-12-01',
          },
          stats: { totalCourses: 2, completedCourses: 1, avgProgress: 75, avgScore: 88 },
          courses: [{ course_code: 'DX-01', title: 'LOTO', progress: 100, score: 90 }],
          activities: [{ activity_id: 1, activity_type: 'login', description: 'Login', created_at: '2026-12-01' }],
        }}
        loadingUserDetail={false}
        canManageUsers
        isAdmin
        onClose={onClose}
        onEdit={onEdit}
        onEmail={onEmail}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Edit Akun/i }));
    fireEvent.click(screen.getByRole('button', { name: /Kirim Email/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Tutup/i })[0]);
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEmail).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
  });
});
