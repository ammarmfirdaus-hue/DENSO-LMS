import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { api } from '../../src/api/client';
import showAlert from '../../src/utils/alert';
import { downloadStyledXlsx } from '../../src/utils/xlsx-export';
import {
  getCategoryMeta,
  formatReadingDuration,
  formatRelativeTime,
  getRoleDisplayLabel,
  normalizeViolationEntries,
  exportUserDirectoryExcel,
  exportUserActivityDetailExcel,
} from '../../src/features/activity/utils/userActivityUtils';
import {
  TimelineEventItem,
  StudentExamsTab,
  StudentCoursesMaterialsTab,
  StudentExtrasTab,
  StaffCoursesReviewsTab,
  StaffSessionsTab,
  StaffJobsNotificationsTab,
} from '../../src/features/activity/components/UserActivitySections';
import UserActivityDirectory from '../../src/features/activity/components/UserActivityDirectory';
import UserActivityModal from '../../src/features/activity/components/UserActivityModal';

jest.mock('../../src/api/client', () => ({
  api: jest.fn(),
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: jest.fn(() => Promise.resolve()),
    success: jest.fn(() => Promise.resolve()),
  },
}));

jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: jest.fn(),
  formatNpkAndName: (npk, name) => `${npk} — ${name}`,
}));

const SAMPLE_STUDENT_USER = {
  npk: '400001',
  fullname: 'Dina Student',
  email: 'dina@denso.local',
  role: 'student',
  status: 'active',
  department: 'Quality',
  position: 'Operator',
  plant: 'Plant 1',
  last_activity_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
  metrics: {
    total_activities: 14,
    courses_count: 3,
    completed_courses: 1,
    exam_attempts: 2,
    avg_score: 86.5,
    violations_count: 2,
    reading_seconds: 185,
  },
};

const SAMPLE_STAFF_USER = {
  npk: '200001',
  fullname: 'Budi Teacher',
  email: 'budi@denso.local',
  role: 'teacher',
  status: 'inactive',
  department: 'Production',
  position: 'Instructor',
  plant: 'Plant 2',
  last_activity_at: '2025-01-15T10:00:00.000Z',
  metrics: {
    total_activities: 9,
    courses_count: 2,
    reviews_count: 3,
    submissions_count: 4,
    sessions_count: 2,
  },
};

function buildStudentDetail() {
  const now = new Date().toISOString();
  const timeline = Array.from({ length: 27 }, (_, idx) => ({
    id: `ev-${idx}`,
    category: idx % 2 === 0 ? 'exam' : 'course',
    status: idx === 0 ? 'warning' : 'completed',
    title: idx === 0 ? 'Pelanggaran Tab Ujian' : `Aktivitas ${idx}`,
    description: `Deskripsi event ${idx}`,
    source: 'course_quiz_attempts',
    occurred_at: now,
    meta:
      idx === 0
        ? {
            course_code: 'DX-ISO9-010',
            grader_feedback: 'Harap fokus',
            feedback: 'Perlu evaluasi',
            decision_note: 'Disetujui',
            reviewer_comment: 'OK',
            admin_comment: 'Tercatat',
            certificate_no: 'CERT-001',
            excerpt: 'Cuplikan diskusi',
            user_agent: 'Mozilla/5.0 Chrome',
            violation_logs: [{ reason: 'tab_switch', at: now }],
          }
        : { course_code: 'DX-ISO9-010' },
  }));

  return {
    kind: 'student',
    user: SAMPLE_STUDENT_USER,
    stats: {
      total_events: timeline.length,
      total_courses: 2,
      completed_courses: 1,
      materials_opened: 2,
      materials_completed: 1,
      total_reading_seconds: 3720,
      exam_attempts: 2,
      exam_sessions: 1,
      avg_score: 85,
      violations_count: 2,
      certificates_count: 1,
      forum_count: 1,
      chat_count: 1,
    },
    timeline,
    sections: {
      exams: {
        attempts: [
          {
            attempt_id: 1,
            quiz_title: 'Post-Test ISO',
            course_code: 'DX-ISO9-010',
            quiz_type: 'post_test',
            score: 90,
            passing_score: 75,
            correct_count: 18,
            total_questions: 20,
            is_auto_submit: false,
            violation_count: 0,
            submitted_at: now,
          },
          {
            attempt_id: 2,
            quiz_title: 'Pre-Test ISO',
            course_code: 'DX-ISO9-010',
            quiz_type: 'pre_test',
            score: 55,
            passing_score: 75,
            correct_count: 5,
            total_questions: 10,
            is_auto_submit: true,
            violation_count: 2,
            submitted_at: now,
          },
        ],
        sessions: [
          {
            session_token: 'tok-123456',
            quiz_title: 'Post-Test ISO',
            course_code: 'DX-ISO9-010',
            status: 'submitted',
            violation_count: 1,
            violation_logs: [{ reason: 'window_blur', time: now }],
            started_at: now,
            expires_at: now,
          },
        ],
      },
      courses: [
        {
          enrollment_id: 1,
          title: 'ISO 9001',
          course_code: 'DX-ISO9-010',
          category: 'Quality',
          progress: 100,
          score: 90,
          enrollment_status: 'completed',
          opened_at: now,
        },
      ],
      materials: [
        {
          progress_id: 1,
          material_title: 'Video Intro',
          course_code: 'DX-ISO9-010',
          session_title: 'Sesi 1',
          material_type: 'video',
          reading_seconds: 120,
          progress_status: 'completed',
          last_active_at: now,
        },
      ],
      certificates: [{ certificate_id: 1, course_title: 'ISO 9001', certificate_no: 'CERT-001', issued_at: now }],
      scorm: [
        {
          attempt_id: 1,
          package_title: 'SCORM Safety',
          lesson_status: 'passed',
          score_raw: 95,
          score_max: 100,
          total_time: '00:10:00',
          updated_at: now,
        },
      ],
      requests: [
        {
          request_id: 1,
          course_code: 'DX-ISO9-010',
          title: 'ISO 9001',
          request_type: 'enroll',
          decision_note: 'Disetujui',
          status: 'approved',
        },
      ],
      forum: [{ id: 't-1', title: 'Pertanyaan Klausul 4', excerpt: 'Mohon penjelasan', created_at: now }],
    },
  };
}

function buildStaffDetail() {
  const now = new Date().toISOString();
  return {
    kind: 'staff',
    user: SAMPLE_STAFF_USER,
    stats: {
      total_events: 2,
      courses_count: 1,
      published_courses: 1,
      submissions_count: 1,
      reviews_count: 1,
      sessions_count: 1,
      jobs_count: 1,
      notifications_sent: 1,
      forum_count: 1,
    },
    timeline: [
      {
        id: 'st-1',
        category: 'auth',
        status: 'in_progress',
        title: 'Sesi Login Aktif',
        description: 'Chrome dari 10.0.0.1',
        source: 'auth_refresh_sessions',
        occurred_at: now,
        meta: { user_agent: 'Chrome/120' },
      },
      {
        id: 'st-2',
        category: 'job',
        status: 'failed',
        title: 'Job Gagal',
        description: 'Import gagal',
        source: 'lms_admin_jobs',
        occurred_at: now,
        meta: {},
      },
    ],
    sections: {
      courses: [
        {
          course_id: 1,
          title: 'ISO 9001',
          course_code: 'DX-ISO9-010',
          category: 'Quality',
          review_status: 'published',
          updated_at: now,
        },
      ],
      submissions: [
        {
          id: 'sub-1',
          role_action: 'Pengajuan',
          title: 'SOP PDF',
          course_code: 'DX-ISO9-010',
          status: 'approved',
          note: 'OK',
          occurred_at: now,
        },
      ],
      sessions: [
        {
          session_id: 1,
          device: 'Google Chrome',
          ip_address: '10.0.0.1',
          created_at: now,
          last_used_at: now,
          revoked_at: null,
        },
        {
          session_id: 2,
          device: 'Firefox',
          ip_address: '10.0.0.2',
          created_at: now,
          last_used_at: now,
          revoked_at: now,
          revoked_reason: 'Logout',
        },
      ],
      jobs: [
        {
          job_id: 1,
          job_type: 'Email Akun Demo',
          processed_items: 5,
          total_items: 5,
          success_count: 5,
          failure_count: 0,
          status: 'completed',
        },
      ],
      notifications: [
        {
          notification_id: 1,
          title: 'Info Ujian',
          category: 'exam',
          audience_role: 'student',
          recipient_npk: '400001',
          created_at: now,
        },
      ],
      forum: [{ id: 'r-1', title: 'Balasan Thread #1', excerpt: 'Sudah diperjelas', created_at: now }],
    },
  };
}

describe('userActivity feature suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    jest.useRealTimers();
  });

  it('covers userActivityUtils formatting, normalization, and Excel exports', () => {
    expect(getCategoryMeta('exam').label).toBe('Ujian & Quiz');
    expect(getCategoryMeta('unknown').label).toBe('Sistem & Audit');

    expect(formatReadingDuration(0)).toBe('0 dtk');
    expect(formatReadingDuration(45)).toBe('45 dtk');
    expect(formatReadingDuration(120)).toBe('2 mnt');
    expect(formatReadingDuration(125)).toBe('2m 5d');
    expect(formatReadingDuration(3600)).toBe('1 jam');
    expect(formatReadingDuration(3900)).toBe('1j 5m');

    expect(formatRelativeTime(null)).toBe('Belum ada aktivitas');
    expect(formatRelativeTime('invalid')).toBe('Waktu tidak tersedia');
    expect(formatRelativeTime(new Date(Date.now() - 10 * 1000).toISOString())).toBe('Baru saja');
    expect(formatRelativeTime(new Date(Date.now() - 10 * 60 * 1000).toISOString())).toBe('10 menit lalu');
    expect(formatRelativeTime(new Date(Date.now() - 5 * 3600 * 1000).toISOString())).toBe('5 jam lalu');
    expect(formatRelativeTime(new Date(Date.now() - 4 * 86400 * 1000).toISOString())).toBe('4 hari lalu');
    expect(formatRelativeTime('2020-01-01T00:00:00.000Z')).toMatch(/2020/);

    expect(getRoleDisplayLabel('admin')).toBe('Admin');
    expect(getRoleDisplayLabel('reviewer')).toBe('Reviewer');
    expect(getRoleDisplayLabel('teacher')).toBe('Teacher');
    expect(getRoleDisplayLabel('other')).toBe('Student');

    expect(normalizeViolationEntries(null)).toEqual([]);
    expect(
      normalizeViolationEntries(['keluar tab', { type: 'blur', occurred_at: '2026-12-30T00:00:00Z' }, {}])
    ).toEqual([
      { id: 'v-0', label: 'keluar tab', time: null, reason: '' },
      { id: 'v-1', label: 'blur', time: '2026-12-30T00:00:00Z', reason: 'blur' },
      { id: 'v-2', label: 'Keluar tab / jendela ujian', time: null, reason: 'Keluar tab / jendela ujian' },
    ]);

    exportUserDirectoryExcel([SAMPLE_STUDENT_USER, SAMPLE_STAFF_USER]);
    exportUserActivityDetailExcel(buildStudentDetail(), buildStudentDetail().timeline);
    expect(downloadStyledXlsx).toHaveBeenCalledTimes(2);
  });

  it('renders UserActivitySections empty states and expandable timeline details', () => {
    const detail = buildStudentDetail();
    const staffDetail = buildStaffDetail();

    render(
      <div>
        <TimelineEventItem event={detail.timeline[0]} />
        <TimelineEventItem
          event={{
            id: 'p-1',
            category: 'system',
            status: 'pending',
            title: 'Pending Item',
            description: 'Menunggu',
            source: 'sys',
            occurred_at: null,
            meta: {},
          }}
        />
        <StudentExamsTab exams={{ attempts: [], sessions: [] }} />
        <StudentCoursesMaterialsTab courses={[]} materials={[]} />
        <StudentExtrasTab />
        <StaffCoursesReviewsTab />
        <StaffSessionsTab />
        <StaffJobsNotificationsTab />
        <StaffSessionsTab sessions={staffDetail.sections.sessions} />
      </div>
    );

    fireEvent.click(screen.getByRole('button', { name: /Lihat Detail Tambahan/i }));
    expect(screen.getByText(/Log Pelanggaran Proctoring \(1\)/i)).toBeTruthy();
    expect(screen.getByText(/CERT-001/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Sembunyikan Detail/i }));
    expect(screen.getByText(/Belum ada riwayat ujian/i)).toBeTruthy();
    expect(screen.getByText(/Google Chrome/)).toBeTruthy();
  });

  it('loads UserActivityDirectory, supports search/keyboard selection, and handles empty/error states', async () => {
    const onSelectUser = jest.fn();
    const onDataChange = jest.fn();

    api.mockResolvedValueOnce({
      users: [SAMPLE_STUDENT_USER, SAMPLE_STAFF_USER],
      summary: {
        total_users: 2,
        total_students: 1,
        total_staff: 1,
        total_teachers: 1,
        total_reviewers: 0,
        active_7d: 1,
        total_violations: 2,
      },
      departments: ['Quality', 'Production'],
      pagination: { page: 1, limit: 25, total: 2, totalPages: 1 },
    });

    render(<UserActivityDirectory isAdmin refreshSignal={0} onSelectUser={onSelectUser} onDataChange={onDataChange} />);

    await waitFor(() => {
      expect(screen.getAllByText('Dina Student').length).toBeGreaterThan(0);
    });
    expect(onDataChange).toHaveBeenCalledWith(expect.objectContaining({ loading: false }));

    // Trigger row keyboard selection and detail button.
    const row = screen.getByText('400001').closest('tr');
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onSelectUser).toHaveBeenCalledWith(SAMPLE_STUDENT_USER);

    fireEvent.click(screen.getByRole('button', { name: /Lihat log aktivitas Budi Teacher/i }));
    expect(onSelectUser).toHaveBeenCalledWith(SAMPLE_STAFF_USER);

    // Search debounce triggers refetch that returns empty result.
    api.mockResolvedValueOnce({
      users: [],
      summary: { total_users: 0, total_students: 0, total_staff: 0, total_violations: 0 },
      departments: [],
      pagination: { page: 1, limit: 25, total: 0, totalPages: 1 },
    });

    jest.useFakeTimers();
    fireEvent.change(screen.getByLabelText('Cari pengguna'), { target: { value: 'tidak-ada' } });
    act(() => {
      jest.advanceTimersByTime(300);
    });
    jest.useRealTimers();

    await waitFor(() => {
      expect(screen.getByText('Tidak ada pengguna ditemukan')).toBeTruthy();
    });

    // Trigger API error via clear search button.
    api.mockRejectedValueOnce(new Error('DB timeout'));
    jest.useFakeTimers();
    fireEvent.change(screen.getByLabelText('Cari pengguna'), { target: { value: 'err' } });
    act(() => {
      jest.advanceTimersByTime(300);
    });
    jest.useRealTimers();

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('DB timeout');
    });
    expect(showAlert.error).toHaveBeenCalled();
  });

  it('renders UserActivityModal for student and staff, filters timeline, loads more, exports, and handles error', async () => {
    const onClose = jest.fn();
    const { rerender } = render(<UserActivityModal selectedUser={null} onClose={onClose} />);
    expect(screen.queryByText(/Riwayat Aktivitas Lengkap Pengguna/i)).toBeNull();

    // Student modal flow.
    api.mockResolvedValueOnce(buildStudentDetail());
    rerender(<UserActivityModal selectedUser={SAMPLE_STUDENT_USER} onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByText(/27 dari 27 event sesuai filter/i)).toBeTruthy();
    });

    // Load more expands from 25 -> 27 items.
    fireEvent.click(screen.getByRole('button', { name: /Muat Lebih Banyak \(2 tersisa\)/i }));
    expect(screen.getByText('Aktivitas 26')).toBeTruthy();

    // Filter by category and search.
    fireEvent.click(screen.getByRole('button', { name: /Ujian & Quiz/i }));
    fireEvent.change(screen.getByLabelText('Cari dalam timeline'), { target: { value: 'Pelanggaran' } });
    expect(screen.getByText(/1 dari 27 event sesuai filter/i)).toBeTruthy();

    // Export Excel button.
    fireEvent.click(screen.getByRole('button', { name: /Export Excel User/i }));
    expect(downloadStyledXlsx).toHaveBeenCalled();

    // Empty filter state with date range.
    fireEvent.change(screen.getByLabelText('Dari tanggal'), { target: { value: '2099-01-01' } });
    expect(screen.getByText(/Tidak ada aktivitas yang cocok/i)).toBeTruthy();

    // Switch to staff user.
    api.mockResolvedValueOnce(buildStaffDetail());
    rerender(<UserActivityModal selectedUser={SAMPLE_STAFF_USER} onClose={onClose} />);
    await waitFor(() => {
      expect(screen.getByText(/Sesi Login Aktif/i)).toBeTruthy();
    });

    // Switch to error state for another user.
    api.mockRejectedValueOnce(new Error('Gagal fetch detail'));
    rerender(<UserActivityModal selectedUser={{ ...SAMPLE_STAFF_USER, npk: '200002' }} onClose={onClose} />);
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Gagal fetch detail');
    });
  });
});
