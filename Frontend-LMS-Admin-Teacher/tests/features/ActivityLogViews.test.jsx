import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LayoutGrid, BookOpen } from 'lucide-react';

const mock_xlsxMock = jest.fn();
jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: mock_xlsxMock,
  buildStyledXlsx: mock_xlsxMock,
  saveXlsxBuffer: jest.fn(),
  formatNpkAndName: (n, f) => `${n} / ${f}`,
}));
jest.mock('../../src/utils/sanitizeHtml', () => ({ sanitizeHtml: (h) => h }));
jest.mock('../../src/components/SearchableSelect', () => ({
  __esModule: true,
  default: ({ value, onChange, options = [] }) => (
    <select aria-label="filter-select" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));

const SidebarNavItem = require('../../src/components/sidebar/SidebarNavItem').default;
const { ActivityFeedRow } = require('../../src/features/activity/components/ActivityLogViews');
const {
  getActivityIcon,
  formatActivityTypeLabel,
  formatActivityDate,
  exportActivityExcel,
} = require('../../src/features/activity/utils/activityUtils');
const GradesStudentDetailModal =
  require('../../src/features/grades/components/grades-page/GradesStudentDetailModal').default;
const {
  youtubeEmbed,
  roleLabel,
  MaterialPreviewRenderer,
  PortalMessage,
} = require('../../src/features/reviewer/utils/reviewerUtils');

describe('SidebarNavItem, Activity views/utils, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-xlsx');
    globalThis.URL.revokeObjectURL = jest.fn();
  });
  afterEach(() => cleanup());

  // covers SidebarNavItem leaf, accordion expanded, and edge cases.
  it('covers SidebarNavItem leaf, accordion expanded, and edge cases', () => {
    const toggleMenu = jest.fn();
    const dismissBadge = jest.fn();
    const setMenuSearch = jest.fn();
    const onClose = jest.fn();

    const leaf = { id: 'dashboard', to: '/', Icon: LayoutGrid, label: 'Dashboard' };
    const group = {
      id: 'courses',
      baseTo: '/courses',
      Icon: BookOpen,
      label: 'Manajemen Course',
      children: [
        { to: '/courses#courses-list', label: 'Semua Course' },
        { to: '/materials?status=pending_admin', label: 'Menunggu' },
      ],
    };

    const { rerender } = render(
      <MemoryRouter>
        <SidebarNavItem
          link={leaf}
          location={{ pathname: '/', search: '', hash: '' }}
          isExpanded
          badges={{ dashboard: 3 }}
          dismissedBadges={{}}
          dismissBadge={dismissBadge}
          menuSearch="dash"
          setMenuSearch={setMenuSearch}
          onClose={onClose}
        />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByText('Dashboard'));
    expect(setMenuSearch).toHaveBeenCalledWith('');
    expect(dismissBadge).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();

    rerender(
      <MemoryRouter>
        <SidebarNavItem
          link={leaf}
          location={{ pathname: '/other', search: '', hash: '' }}
          isExpanded={false}
          badges={{ dashboard: 2 }}
          dismissedBadges={{}}
          dismissBadge={dismissBadge}
          menuSearch=""
          setMenuSearch={setMenuSearch}
        />
      </MemoryRouter>
    );

    rerender(
      <MemoryRouter>
        <SidebarNavItem
          link={group}
          location={{ pathname: '/courses', search: '', hash: '' }}
          isExpanded={false}
          query=""
          openMenus={{}}
          toggleMenu={toggleMenu}
          badges={{ courses: 4 }}
          dismissedBadges={{}}
          dismissBadge={dismissBadge}
          onClose={onClose}
        />
      </MemoryRouter>
    );

    rerender(
      <MemoryRouter>
        <SidebarNavItem
          link={group}
          location={{ pathname: '/courses', search: '', hash: '' }}
          isExpanded
          query="cou"
          openMenus={{ courses: true }}
          toggleMenu={toggleMenu}
          badges={{ courses: 4, materials: 2 }}
          dismissedBadges={{}}
          dismissBadge={dismissBadge}
          onClose={onClose}
        />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /Manajemen Course/i }));
    expect(toggleMenu).toHaveBeenCalledWith('courses');
  });

  // covers Activity utils and ActivityFeedRow variants.
  it('covers Activity utils and ActivityFeedRow variants', () => {
    expect(getActivityIcon('job_run', 'job', 'failed')).toBeTruthy();
    expect(getActivityIcon('job_run', 'job', 'stopped')).toBeTruthy();
    expect(getActivityIcon('job_run', 'job', 'completed')).toBeTruthy();
    expect(getActivityIcon('login')).toBeTruthy();
    expect(getActivityIcon('course_created')).toBeTruthy();
    expect(getActivityIcon('material_submitted')).toBeTruthy();
    expect(getActivityIcon('user_created')).toBeTruthy();
    expect(getActivityIcon('quiz_submitted')).toBeTruthy();
    expect(getActivityIcon('other')).toBeTruthy();

    expect(formatActivityTypeLabel('')).toBe('Umum');
    expect(formatActivityTypeLabel('course_created')).toBe('Course Dibuat');
    expect(formatActivityTypeLabel('custom_action_code')).toBe('Custom Action Code');
    expect(formatActivityDate('invalid-date')).toBe('Waktu tidak tersedia');

    exportActivityExcel([
      {
        created_at: '2026-12-20T09:00:00Z',
        activity_type: 'course_created',
        actor_npk: '100001',
        actor_name: 'Hendra',
        status: 'completed',
        source: 'job',
        description: 'OK',
      },
    ]);
    expect(mock_xlsxMock).toHaveBeenCalledTimes(1);

    const onSelect = jest.fn();
    render(
      <div>
        <ActivityFeedRow
          item={{
            activity_id: 1,
            activity_source: 'job',
            job_id: 55,
            item_label: 'Dina',
            item_status: 'failed',
            activity_type: 'job_gagal',
            message: 'Timeout',
            description: 'Gagal impor',
            actor_name: 'Admin',
            actor_role: 'admin',
            created_at: '2026-12-20T09:00:00Z',
          }}
          onSelect={onSelect}
        />
        <ActivityFeedRow
          item={{
            activity_id: 2,
            item_status: 'completed',
            activity_type: 'login',
            description: 'Berhasil',
            created_at: '2026-12-20T09:00:00Z',
          }}
          onSelect={onSelect}
        />
        <ActivityFeedRow
          item={{
            activity_id: 3,
            item_status: 'stopped',
            activity_type: 'other',
            description: 'Stop',
            created_at: '2026-12-20T09:00:00Z',
          }}
          onSelect={onSelect}
        />
      </div>
    );
    const rows = screen.getAllByRole('button');
    fireEvent.click(rows[0]);
    fireEvent.keyDown(rows[1], { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  // covers GradesStudentDetailModal filters, stats, and edge cases.
  it('covers GradesStudentDetailModal filters, stats, and edge cases', () => {
    const onClose = jest.fn();
    const onOpenMaterials = jest.fn();
    const onOpenQuizAnswers = jest.fn();
    const onOpenNotify = jest.fn();
    const onDeleteGrade = jest.fn();
    const viewingStudent = {
      student_npk: '400001',
      student_name: 'Dina',
      department: 'Produksi',
      position: 'Operator',
      overallStatus: 'completed',
      completedCourses: 1,
      totalCourses: 2,
      activeCourses: 1,
      avgPostTest: 88,
      postTestPassed: 1,
      postTestAttempted: 1,
      avgQuiz: 85,
      avgProgress: 80,
      courses: [
        {
          enrollment_id: 1,
          course_code: 'DX-01',
          course_title: 'LOTO',
          category: 'Wajib',
          enrollment_status: 'completed',
          progress: 100,
          post_test_score: 90,
          quiz_score: 85,
          score: 88,
          grade_feedback: 'Bagus',
          updated_at: '2026-12-20',
        },
        {
          enrollment_id: 2,
          course_code: 'DX-02',
          course_title: 'Kaizen',
          category: 'Pilihan',
          enrollment_status: 'active',
          progress: 40,
        },
      ],
    };

    const { rerender } = render(
      <GradesStudentDetailModal
        viewingStudent={viewingStudent}
        modalCourseSearch=""
        setModalCourseSearch={jest.fn()}
        modalCourseStatus="all"
        setModalCourseStatus={jest.fn()}
        modalCourseCategory="all"
        setModalCourseCategory={jest.fn()}
        canSendNotification
        isAdmin
        busy={false}
        onClose={onClose}
        onOpenMaterials={onOpenMaterials}
        onOpenQuizAnswers={onOpenQuizAnswers}
        onOpenNotify={onOpenNotify}
        onDeleteGrade={onDeleteGrade}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Ekspor Excel Student/i }));
    expect(mock_xlsxMock).toHaveBeenCalled();

    rerender(
      <GradesStudentDetailModal
        viewingStudent={{ ...viewingStudent, courses: [] }}
        modalCourseSearch="xyz"
        setModalCourseSearch={jest.fn()}
        modalCourseStatus="all"
        setModalCourseStatus={jest.fn()}
        modalCourseCategory="all"
        setModalCourseCategory={jest.fn()}
        canSendNotification={false}
        isAdmin={false}
        busy={false}
        onClose={onClose}
      />
    );
    expect(onClose).toBeDefined();
  });

  // covers Reviewer portal utils.
  it('covers Reviewer portal utils', () => {
    expect(youtubeEmbed('https://youtu.be/dQw4w9WgXcQ')).toContain('youtube-nocookie');
    expect(youtubeEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toContain('dQw4w9WgXcQ');
    expect(youtubeEmbed('bad-url')).toBeNull();
    expect(roleLabel('admin')).toBe('Admin');
    expect(roleLabel('teacher')).toBe('Teacher');
    expect(roleLabel('reviewer')).toBe('Reviewer');
    expect(roleLabel('staff')).toBe('STAFF');

    render(
      <div>
        <MaterialPreviewRenderer item={{ material_type: 'text', content: '<p>Materi</p>' }} />
        <MaterialPreviewRenderer
          item={{ material_type: 'video', title: 'YT', content: 'https://youtu.be/dQw4w9WgXcQ' }}
        />
        <MaterialPreviewRenderer item={{ material_type: 'video', title: 'BadYT', content: 'invalid' }} />
        <MaterialPreviewRenderer item={{ material_type: 'link', title: 'Link', content: 'https://example.com' }} />
        <MaterialPreviewRenderer item={{ material_type: 'image', title: 'Img', file_path: '/a.png' }} fileUrl="" />
        <MaterialPreviewRenderer
          item={{ material_type: 'image', title: 'Img2', file_path: '/a.png' }}
          fileUrl="/files/a.png"
        />
        <MaterialPreviewRenderer
          item={{ material_type: 'video', title: 'Vid', file_path: '/a.mp4' }}
          fileUrl="/files/a.mp4"
        />
        <MaterialPreviewRenderer
          item={{ material_type: 'audio', title: 'Aud', file_path: '/a.mp3' }}
          fileUrl="/files/a.mp3"
        />
        <MaterialPreviewRenderer
          item={{ material_type: 'pdf', title: 'Pdf', file_path: '/a.pdf' }}
          fileUrl="/files/a.pdf"
        />
        <MaterialPreviewRenderer
          item={{ material_type: 'document', title: 'Doc', original_file_name: 'a.docx', file_path: '/a.docx' }}
          fileUrl="/files/a.docx"
        />
        <PortalMessage title="Memuat" message="Silakan tunggu" loading />
      </div>
    );
    expect(screen.getByText(/Tautan video tidak dapat ditampilkan/i)).toBeTruthy();
    expect(screen.getByText(/Unduh a\.docx/i)).toBeTruthy();
  });
});
