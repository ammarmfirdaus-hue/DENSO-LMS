import { beforeEach, describe, jest, test } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SwipeToDeleteRow from '../../src/components/SwipeToDeleteRow';
import ActivityPage from '../../src/features/activity/DX_LMS_T_Activity';
import NotificationsPage from '../../src/features/notifications/DX_LMS_T_Notifications';

const mockApi = jest.fn();
const mockOutletUser = { role: 'admin', sub: '100001', fullname: 'Admin Denso', permissions: ['activity.view', 'notifications.view'] };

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

  test('ActivityPage supports hide/show toggle persisted in localStorage and admin row deletion', async () => {
    mockApi.mockImplementation(async (url, opts) => {
      if (opts?.method === 'DELETE') return { deleted: true };
      return {
        activities: [
          {
            activity_id: 'employee-55',
            activity_type: 'login',
            description: 'Admin login berhasil',
            actor_name: 'Raka',
            actor_role: 'admin',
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

    await screen.findByText('Admin login berhasil');

    const toggleBtn = screen.getByRole('button', { name: /Sembunyikan List/i });
    fireEvent.click(toggleBtn);
    expect(localStorage.getItem('dls_activity_list_hidden')).toBe('true');
    expect(screen.getByText('Daftar Log Aktivitas Disembunyikan')).toBeTruthy();

    await new Promise((resolve) => setTimeout(resolve, 350));
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan List/i }));
    expect(localStorage.getItem('dls_activity_list_hidden')).toBe('false');
    await screen.findByText('Admin login berhasil');

    fireEvent.click(screen.getByRole('button', { name: 'Hapus log employee-55' }));
    await waitFor(() => {
      expect(mockApi).toHaveBeenCalledWith('/dashboard/activity/employee-55', { method: 'DELETE' });
    });
  });

  test('NotificationsPage supports hide/show list toggle persisted in localStorage', async () => {
    mockApi.mockResolvedValue({
      notifications: [
        {
          notification_id: 91,
          title: 'Pengumuman Pelatihan',
          message: 'Mulai besok pukul 08.00',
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
    fireEvent.click(screen.getByRole('button', { name: /Sembunyikan List/i }));
    expect(localStorage.getItem('dls_notif_list_hidden')).toBe('true');
    expect(screen.getByText('Daftar Notifikasi Disembunyikan')).toBeTruthy();
  });
});
