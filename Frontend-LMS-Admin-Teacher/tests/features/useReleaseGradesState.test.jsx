import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { renderHook, act, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { mock_apiMock, mock_alertMock, mock_compressMock } = {
  mock_apiMock: jest.fn(async (url) => {
    if (url.startsWith('/notifications/members')) {
      return { members: [{ npk: '400001', name: 'Dina', department: 'Produksi', role: 'student' }] };
    }
    if (url.startsWith('/notifications')) {
      return {
        notifications: [
          {
            notification_id: 1,
            title: 'Info Penting',
            message: 'Baca ini',
            sender_name: 'Admin',
            category: 'announcement',
            priority: 'important',
            is_read: 0,
          },
          {
            notification_id: 2,
            title: 'Info Umum',
            message: 'Biasa',
            sender_name: 'Guru',
            category: 'system',
            priority: 'normal',
            is_read: 1,
          },
        ],
        unreadCount: 1,
      };
    }
    return { releasedAttempts: 1, releasedCourses: 1, releasedStudents: 1 };
  }),
  mock_alertMock: { error: jest.fn(), success: jest.fn(), warning: jest.fn(), confirm: jest.fn(async () => true) },
  mock_compressMock: jest.fn(async () => new File(['webp'], 'out.webp', { type: 'image/webp' })),
};

jest.mock('../../src/api/client', () => ({ api: mock_apiMock }));
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/utils/compress-forum-image', () => ({ compressImageToWebP: mock_compressMock }));

const { useReleaseGradesState } = require('../../src/features/grades/hooks/useReleaseGradesState');
const { useCreateCourseState } = require('../../src/features/courses/hooks/useCreateCourseState');
const { useNotificationsState } = require('../../src/features/notifications/hooks/useNotificationsState');

describe('release grades, create course, and notifications hooks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-webp');
    globalThis.URL.revokeObjectURL = jest.fn();
  });
  afterEach(() => cleanup());

  // covers useReleaseGradesState blocking validations and edge cases.
  it('covers useReleaseGradesState blocking validations and edge cases', async () => {
    const onReleased = jest.fn(async () => {});
    const { result, rerender } = renderHook(
      ({ rows }) => useReleaseGradesState({ rows, courseFilter: 'DX-01', onReleased }),
      { initialProps: { rows: [] } }
    );
    await act(async () => {
      await result.current.submitReleaseGrades({ preventDefault() {} });
    });
    expect(mock_alertMock.warning).toHaveBeenCalled();

    const baseRow = {
      course_code: 'DX-01',
      course_title: 'LOTO',
      student_npk: '400001',
      student_name: 'Dina',
      department: 'Produksi',
      ready_for_release: true,
      pending_release_attempts: 1,
      total_attempts: 1,
      ungraded_manual_count: 0,
      invalid_weight_quiz_count: 0,
    };
    rerender({ rows: [{ ...baseRow, invalid_weight_quiz_count: 1 }] });
    act(() => result.current.openReleaseModal());
    await act(async () => {
      await result.current.submitReleaseGrades({ preventDefault() {} });
    });
    expect(mock_alertMock.warning).toHaveBeenCalled();

    rerender({ rows: [{ ...baseRow, ungraded_manual_count: 2 }] });
    await act(async () => {
      await result.current.submitReleaseGrades({ preventDefault() {} });
    });
    expect(mock_alertMock.warning).toHaveBeenCalled();

    rerender({ rows: [{ ...baseRow, pending_release_attempts: 0, total_attempts: 1 }] });
    await act(async () => {
      await result.current.submitReleaseGrades({ preventDefault() {} });
    });
    expect(mock_alertMock.confirm).toHaveBeenCalled();
    expect(onReleased).toHaveBeenCalled();

    rerender({ rows: [baseRow] });
    await act(async () => {
      await result.current.submitReleaseGrades({ preventDefault() {} });
    });
    expect(mock_apiMock).toHaveBeenCalledWith('/grades/release', expect.any(Object));
  });

  // covers useCreateCourseState sessions and edge cases.
  it('covers useCreateCourseState sessions and edge cases', () => {
    let draftState = { sessions: [] };
    const setDraft = jest.fn((patch) => {
      draftState = { ...draftState, ...patch };
    });

    const { result, rerender } = renderHook(
      ({ draft }) => useCreateCourseState({ draft, setDraft, trainerNpk: '300001', canAssignTrainer: true }),
      { initialProps: { draft: draftState } }
    );

    act(() => result.current.openAddSessionModal('pretest'));
    act(() => {
      result.current.setNewSessionTitle('Pretest 1');
    });
    act(() => result.current.handleConfirmAddSession({ preventDefault() {}, stopPropagation() {} }));
    rerender({ draft: draftState });
    expect(draftState.sessions).toHaveLength(1);

    act(() => result.current.openAddSessionModal('modul'));
    act(() => {
      result.current.setNewSessionTitle('Modul Inti');
    });
    act(() => result.current.handleConfirmAddSession({ preventDefault() {}, stopPropagation() {} }));
    rerender({ draft: draftState });
    expect(draftState.sessions).toHaveLength(2);

    const modKey = draftState.sessions[1].key;
    act(() => result.current.openEditSessionModal(draftState.sessions[1]));
    act(() => {
      result.current.setNewSessionTitle('Modul Inti Rev');
    });
    act(() => result.current.handleConfirmAddSession({ preventDefault() {}, stopPropagation() {} }));
    rerender({ draft: draftState });

    act(() => result.current.openMaterialModal(modKey));
    act(() => result.current.handleSaveMaterialModal({ preventDefault() {}, stopPropagation() {} }));
    expect(mock_alertMock.warning).toHaveBeenCalled();

    act(() => {
      result.current.setMaterialModalState((prev) => ({
        ...prev,
        form: { title: 'Bacaan LOTO', type: 'text', minReadMinutes: 2, content: 'Panduan lengkap penguncian energi.' },
      }));
    });
    act(() => result.current.handleSaveMaterialModal({ preventDefault() {}, stopPropagation() {} }));
    rerender({ draft: draftState });
    expect(draftState.sessions[1].materials).toHaveLength(1);

    act(() => {
      result.current.openMaterialModal(modKey, draftState.sessions[1].materials[0]);
      result.current.moveMaterialRow(modKey, 0, 1);
      result.current.removeMaterialRow(modKey, draftState.sessions[1].materials[0].key);
      result.current.removeSessionRow(draftState.sessions[0].key);
    });
    expect(result.current.contentCompleteness).toBeTruthy();
  });

  // covers useNotificationsState members, filtering, and edge cases.
  it('covers useNotificationsState members, filtering, and edge cases', async () => {
    const wrapper = ({ children }) => (
      <MemoryRouter initialEntries={['/notifications#send-notification']}>{children}</MemoryRouter>
    );
    const { result } = renderHook(() => useNotificationsState({ isAdmin: true, canSendNotifications: true }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.items).toHaveLength(2));

    act(() => {
      result.current.setTargetMode('members');
      result.current.setMemberSearch('Dina');
      result.current.setSearch('Penting');
      result.current.toggleAudience('teacher');
      result.current.toggleNotificationExpand(1);
      result.current.toggleNotificationExpand(1);
      result.current.toggleAllNotifications();
    });
    expect(result.current.items.find((n) => n.notification_id === 1)?.is_read).toBe(true);
    await act(async () => {
      await result.current.markRead(2);
    });
    await waitFor(() => expect(result.current.membersList).toHaveLength(1));

    act(() => {
      result.current.selectAllFilteredMembers();
      result.current.toggleMember(result.current.membersList[0]);
      result.current.deselectAllMembers();
    });

    await act(async () => {
      await result.current.handleImageSelect({
        target: { files: [new File(['bad'], 'a.txt', { type: 'text/plain' })] },
      });
      await result.current.handleImageSelect({
        target: { files: [new File(['img'], 'a.png', { type: 'image/png' })] },
      });
    });
    expect(result.current.imagePreview).toBe('blob:mock-webp');
    act(() => result.current.removeImage());
    expect(result.current.imagePreview).toBeNull();
  });
});
