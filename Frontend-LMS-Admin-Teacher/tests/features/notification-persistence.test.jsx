import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Modal from '../../src/components/Modal';
import ModalNotif from '../../src/components/ModalNotif';
import LiveToastStack from '../../src/layouts/app-layout/LiveToastStack';
import {
  dismissPersistedNotifToast,
  dismissPopupNotification,
  enqueuePopupNotification,
  loadPersistedNotifState,
  upsertPersistedNotifToast,
} from '../../src/utils/notificationPersistence';

describe('Notification modal & toast persistence, dedup, and modal stack', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    document.body.style.overflow = '';
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
  });

  it('persists popup modal across reload, deduplicates IDs, and advances FIFO queue on close', () => {
    const scope = '100001';
    const n1 = { notification_id: 101, title: 'Pengumuman A', message: 'Isi A', show_popup: true, is_read: false };
    const n2 = { notification_id: 102, title: 'Pengumuman B', message: 'Isi B', show_popup: true, is_read: false };

    enqueuePopupNotification(scope, n1);
    // Duplicate n1 must not enqueue or clobber
    enqueuePopupNotification(scope, n1);
    enqueuePopupNotification(scope, n2);
    enqueuePopupNotification(scope, n2);

    const restored = loadPersistedNotifState(scope);
    expect(restored.activeModal.notification.notification_id).toBe(101);
    expect(restored.modalQueue).toHaveLength(1);
    expect(restored.modalQueue[0].notification_id).toBe(102);

    // Dismissing n1 promotes n2 automatically
    const afterDismiss1 = dismissPopupNotification(scope, 101, false);
    expect(afterDismiss1.activeModal.notification.notification_id).toBe(102);
    expect(afterDismiss1.modalQueue).toHaveLength(0);

    // Dismissed n1 cannot be re-opened even if sessionStorage is cleared (new tab/reload)
    const retryN1 = enqueuePopupNotification(scope, n1);
    expect(retryN1.activeModal.notification.notification_id).toBe(102);

    const afterDismiss2 = dismissPopupNotification(scope, 102, false);
    expect(afterDismiss2.activeModal).toBeNull();

    window.sessionStorage.clear();
    const afterTabReset = enqueuePopupNotification(scope, n1);
    expect(afterTabReset.activeModal).toBeNull();
  });

  it('persists toast with remaining duration and deduplicates repeated same-ID arrival', () => {
    const scope = '100001';
    const t1 = { notification_id: 201, title: 'Toast 1', message: 'Hello', show_popup: false };
    const s1 = upsertPersistedNotifToast(scope, t1, 5000);
    expect(s1.activeNotifToast.count).toBe(1);
    expect(s1.activeNotifToast.expiresAt).toBeGreaterThan(Date.now());

    // Same notification_id arriving again must not double count
    const s2 = upsertPersistedNotifToast(scope, t1, 5000);
    expect(s2.activeNotifToast.count).toBe(1);

    const t2 = { notification_id: 202, title: 'Toast 2', message: 'World', show_popup: false };
    const s3 = upsertPersistedNotifToast(scope, t2, 5000);
    expect(s3.activeNotifToast.count).toBe(2);

    const cleared = dismissPersistedNotifToast(scope);
    expect(cleared.activeNotifToast).toBeNull();
  });

  it('keeps ModalNotif above Modal, locks body scroll, and closes only top modal on Escape', () => {
    const onCloseBase = jest.fn();
    const onCloseNotif = jest.fn();
    const notif = {
      notification_id: 301,
      title: 'Alert',
      message: 'Body',
      priority: 'important',
      category: 'announcement',
    };

    render(
      <MemoryRouter>
        <Modal isOpen={true} onClose={onCloseBase} title="Edit User">
          <p>Form fields</p>
        </Modal>
        <ModalNotif isOpen={true} notification={notif} onClose={onCloseNotif} queueRemaining={2} />
        <LiveToastStack
          notificationToast={{ notification: { title: 'T', message: 'M' }, count: 1 }}
          notificationToastWide={false}
          setNotificationToastWide={jest.fn()}
          onCloseNotificationToast={jest.fn()}
          activityToast={{ activity: { description: 'Act', activity_type: 'create' }, count: 1 }}
          activityToastWide={false}
          setActivityToastWide={jest.fn()}
          onCloseActivityToast={jest.fn()}
        />
      </MemoryRouter>
    );

    expect(document.body.style.overflow).toBe('hidden');
    expect(screen.getByText('+2 lagi')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape', bubbles: true });
    expect(onCloseNotif).toHaveBeenCalledTimes(1);
    expect(onCloseBase).not.toHaveBeenCalled();
  });
});
