import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { renderHook, act } from '@testing-library/react';

const { mock_apiMock, mock_alertMock, mock_compressMock } = {
  mock_apiMock: jest.fn(async (url) => {
    if (url.includes('/avatar')) return { avatarPath: '/uploads/avatars/u.webp' };
    return { ok: true };
  }),
  mock_alertMock: { error: jest.fn(), success: jest.fn(), warning: jest.fn(), confirm: jest.fn(async () => true) },
  mock_compressMock: jest.fn(async () => new File(['webp'], 'av.webp', { type: 'image/webp' })),
};

jest.mock('../../src/api/client', () => ({ api: mock_apiMock }));
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/utils/compress-forum-image', () => ({ compressImageToWebP: mock_compressMock }));

const { useUsersActions } = require('../../src/features/users/hooks/useUsersActions');

function makeForm(entries) {
  const form = document.createElement('form');
  for (const [k, v] of Object.entries(entries)) {
    const inp = document.createElement('input');
    inp.name = k;
    if (v === true) {
      inp.type = 'checkbox';
      inp.checked = true;
      inp.value = 'on';
    } else inp.value = String(v);
    form.appendChild(inp);
  }
  return form;
}

describe('useUsersActions handlers', () => {
  beforeEach(() => jest.clearAllMocks());

  // covers create, reviewer create, and edge cases.
  it('covers create, reviewer create, and edge cases', async () => {
    const load = jest.fn(async () => {});
    const setUsers = jest.fn();
    const setSelectedUsers = jest.fn();
    const setEditTarget = jest.fn();
    const setEmailTarget = jest.fn();
    const setTransferTarget = jest.fn();
    const baseOpts = {
      currentUser: { npk: '100001' },
      isAdmin: true,
      load,
      setUsers,
      setSelectedUsers,
      selectedEligibleUsers: [{ employee_npk: '400002', fullname: 'Ali', email: 'a@d.co', role: 'student' }],
      setError: jest.fn(),
      setNotice: jest.fn(),
      createUserRole: 'student',
      editTarget: { employee_npk: '100001', fullname: 'Hendra', role: 'admin', status: 'active' },
      setEditTarget,
      editRole: 'admin',
      editStatus: 'active',
      emailTarget: { employee_npk: '300001', fullname: 'Raka', email: 'r@d.co', role: 'teacher', status: 'active' },
      setEmailTarget,
      transferTarget: {
        employee_npk: '200001',
        fullname: 'Rini',
        email: 'ri@d.co',
        role: 'reviewer',
        pendingAction: 'delete',
      },
      setTransferTarget,
      setShowCreateUserModal: jest.fn(),
      setShowCreateReviewerModal: jest.fn(),
    };

    const { result, rerender } = renderHook((props) => useUsersActions(props), { initialProps: baseOpts });

    await act(async () => {
      await result.current.handleCreateUser({
        preventDefault() {},
        currentTarget: makeForm({ npk: '400099', fullname: 'Ani', email: 'a@d.co', sendEmail: true }),
      });
      await result.current.handleCreateUser({
        preventDefault() {},
        currentTarget: makeForm({ npk: '400098', fullname: 'Budi', email: 'b@d.co' }),
      });
      await result.current.handleCreateReviewer({
        preventDefault() {},
        currentTarget: makeForm({ npk: '200099', fullname: 'Rev', email: 'rev@d.co', sendEmail: true }),
      });
      await result.current.handleCreateReviewer({
        preventDefault() {},
        currentTarget: makeForm({ npk: '200098', fullname: 'Rev2', email: 'r2@d.co' }),
      });
      await result.current.handleUploadTargetAvatar(new File(['png'], 'av.png', { type: 'image/png' }));
      await result.current.handleRemoveTargetAvatar();
    });
    expect(mock_apiMock).toHaveBeenCalledWith('/users/100001/avatar', expect.any(Object));

    await act(async () => {
      await result.current.handleUpdate({
        preventDefault() {},
        currentTarget: makeForm({
          fullname: 'Hendra Rev',
          email: 'h@d.co',
          department: 'IT',
          position: 'Mgr',
          phoneNumber: '081',
        }),
      });
    });

    rerender({
      ...baseOpts,
      editTarget: { employee_npk: '400001', fullname: 'Dina', role: 'student', status: 'active' },
      editRole: 'teacher',
    });
    await act(async () => {
      await result.current.handleUpdate({
        preventDefault() {},
        currentTarget: makeForm({ fullname: 'Dina', email: 'd@d.co' }),
      });
    });

    await act(async () => {
      await result.current.handleDeactivate({ employee_npk: '100001', fullname: 'Self', role: 'admin' });
      await result.current.handleDeactivate({
        employee_npk: '200001',
        fullname: 'Rini',
        role: 'reviewer',
        active_reviews: 2,
      });
      await result.current.handleDeactivate({
        employee_npk: '300001',
        fullname: 'Raka',
        role: 'teacher',
        email: 'r@d.co',
        active_reviews: 0,
      });
      await result.current.handleDelete({
        employee_npk: '300001',
        fullname: 'Raka',
        role: 'teacher',
        email: 'r@d.co',
        active_reviews: 0,
      });
      await result.current.handleReactivate({
        employee_npk: '300001',
        fullname: 'Raka',
        role: 'teacher',
        email: 'r@d.co',
      });
      await result.current.handleTransferReviewTasks({
        preventDefault() {},
        currentTarget: makeForm({ targetReviewerNpk: '200002' }),
      });
      await result.current.handleSendEmail({ preventDefault() {}, currentTarget: makeForm({ password: 'short' }) });
      await result.current.handleSendEmail({
        preventDefault() {},
        currentTarget: makeForm({ password: 'ValidLongPassword123!' }),
      });
      await result.current.handleBulkDelete();
    });
    expect(load).toHaveBeenCalled();
  });
});
