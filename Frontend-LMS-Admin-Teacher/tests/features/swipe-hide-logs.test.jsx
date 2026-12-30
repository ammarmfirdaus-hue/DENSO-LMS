import { beforeEach, describe, jest, test } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SwipeToDeleteRow from '../../src/components/SwipeToDeleteRow';
import ActivityPage from '../../src/features/activity/DX_LMS_T_Activity';
import NotificationsPage from '../../src/features/notifications/DX_LMS_T_Notifications';

const mockApi = jest.fn();
const mockOutletUser = {
  role: 'admin',
  sub: '100001',
  fullname: 'Admin Denso',
  permissions: ['activity.view', 'notifications.view'],
};

jest.mock('react-router-dom', () => {
  const actual = jest.requireActual('react-router-dom');
  return {
    ...actual,
    useOutletContext: () => mockOutletUser,
  };
});

jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
  resolveNotificationImageUrl: (url) => url,
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    success: jest.fn(async () => {}),
    error: jest.fn(async () => {}),
    warning: jest.fn(async () => {}),
    confirm: jest.fn(async () => true),
  },
}));

describe('SwipeToDeleteRow and Hide/Show for Activity & Notifications', () => {
  beforeEach(() => {
    localStorage.clear();
    mockApi.mockReset();
  });

  test('SwipeToDeleteRow reveals Hapus on left swipe and triggers onDelete on click or deep swipe', () => {
    const onDelete = jest.fn();
    render(
      <SwipeToDeleteRow ariaLabel="Hapus item uji" onDelete={onDelete}>
        <div>Baris Uji</div>
      </SwipeToDeleteRow>
    );

    const wrapper = screen.getByTestId('swipe-to-delete-row');
    fireEvent.pointerDown(wrapper, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 20 });
    fireEvent.pointerMove(wrapper, { pointerId: 1, pointerType: 'touch', clientX: 120, clientY: 20 });
    fireEvent.pointerUp(wrapper, { pointerId: 1, pointerType: 'touch', clientX: 120, clientY: 20 });

    const deleteBtn = screen.getByRole('button', { name: 'Hapus item uji' });
    fireEvent.click(deleteBtn);
    expect(onDelete).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(wrapper, { pointerId: 2, pointerType: 'touch', clientX: 260, clientY: 20 });
    fireEvent.pointerMove(wrapper, { pointerId: 2, pointerType: 'touch', clientX: 90, clientY: 20 });
    fireEvent.pointerUp(wrapper, { pointerId: 2, pointerType: 'touch', clientX: 90, clientY: 20 });
    expect(onDelete).toHaveBeenCalledTimes(2);
  });

  test('ActivityPage starts collapsed by default, expands clicked row inline, supports bulk toggle & row delete', async () => {
    mockApi.mockImplementation(async (url, opts) => {
      if (opts?.method === 'DELETE') return { deleted: true };
      return {
        activities: [
          {
            activity_id: 'employee-55',
            activity_type: 'course_created',
            description: 'Membuat course TST-QC-99 (draft)',
            actor_name: 'Hendra Wijaya',
            actor_role: 'admin',
            employee_npk: '100001',
            created_at: new Date().toISOString(),
          },
          {
            activity_id: 'job-event-77',
            activity_source: 'job',
            job_id: 18,
            item_label: 'LOAD-1998',
            item_status: 'completed',
            activity_type: 'Job Berhasil',
            description: 'Antrean #18 (Kelola Pengguna) selesai',
            message: 'Akun dihapus permanen',
            actor_name: 'Hendra Wijaya',
            actor_role: 'admin',
            employee_npk: '100001',
            created_at: new Date().toISOString(),
          },
        ],
      };
    });

    render(
      <MemoryRouter>
        <ActivityPage />
      </MemoryRouter>
    );

    // Starts collapsed showing only titles (middle bodies hidden)
    await screen.findByText('Course Dibuat');
    expect(screen.getByText('Antrean #18')).toBeTruthy();
    expect(screen.queryByText('Membuat course TST-QC-99 (draft)')).toBeNull();
    expect(screen.queryByText('Antrean #18 (Kelola Pengguna) selesai')).toBeNull();

    // Clicking the first collapsed row expands ONLY that clicked item's middle content
    fireEvent.click(screen.getByText('Course Dibuat'));
    expect(screen.getByText('Membuat course TST-QC-99 (draft)')).toBeTruthy();
    expect(screen.queryByText('Antrean #18 (Kelola Pengguna) selesai')).toBeNull();

    // Bulk "Tampilkan Isi" reveals all rows and persists preference
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan Isi' }));
    expect(localStorage.getItem('dls_activity_content_hidden')).toBe('false');
    await screen.findByText('Antrean #18 (Kelola Pengguna) selesai');

    // Bulk "Sembunyikan Isi" collapses all rows back to title-only
    await new Promise((resolve) => setTimeout(resolve, 350));
    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan Isi' }));
    expect(localStorage.getItem('dls_activity_content_hidden')).toBe('true');
    expect(screen.queryByText('Membuat course TST-QC-99 (draft)')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Hapus log employee-55' }));
    await waitFor(() => {
      expect(mockApi).toHaveBeenCalledWith('/dashboard/activity/employee-55', { method: 'DELETE' });
    });
  });

  test('NotificationsPage expands and collapses notification body content via Buka Semua / Tutup Semua', async () => {
    mockApi.mockResolvedValue({
      notifications: [
        {
          notification_id: 91,
          title: 'Pengumuman Pelatihan',
          message: 'Mulai besok pukul 08.00 WIB di Ruang Auditorium',
          category: 'announcement',
          is_read: false,
          created_at: new Date().toISOString(),
        },
      ],
      unreadCount: 1,
    });

    render(
      <MemoryRouter>
        <NotificationsPage />
      </MemoryRouter>
    );

    await screen.findByText('Pengumuman Pelatihan');
    fireEvent.click(screen.getByRole('button', { name: /Buka Semua/i }));
    expect(screen.getByText('Mulai besok pukul 08.00 WIB di Ruang Auditorium')).toBeTruthy();

    await new Promise((resolve) => setTimeout(resolve, 350));
    fireEvent.click(screen.getByRole('button', { name: /Tutup Semua/i }));
    expect(screen.getByText('Pengumuman Pelatihan')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Buka Semua/i })).toBeTruthy();
  });
});
