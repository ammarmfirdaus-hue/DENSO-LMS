import { Link, Outlet, useLocation } from 'react-router-dom';
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Bell, Calendar, GraduationCap, Menu } from 'lucide-react';
import { API_BASE, api } from '../api/client';
import { SectionErrorBoundary } from '../errors/ErrorPage';
import Sidebar from '../components/Sidebar';
import JobsCenter from '../components/JobsCenter';
import FloatingGuideBubble from '../components/FloatingGuideBubble';
import ScrollToTopButton from '../components/ScrollToTopButton';
import GlobalSearchEnhancer from '../components/GlobalSearchEnhancer';
import Footer from '../components/Footer';
import showAlert from '../utils/alert';
import ModalNotif from '../components/ModalNotif';
const ProfileModal = lazy(() => import('../components/ProfileModal'));
import useSubmenuAutoScroll from '../hooks/useSubmenuAutoScroll';
import { hasPermission } from '../utils/access-control';
import { useLang } from '../context/i18n';
import LiveToastStack from './app-layout/LiveToastStack';
import { buildHeaderBreadcrumbs } from './utils/breadcrumbs';
import {
  DEFAULT_ACTIVITY_TOAST_DURATION_MS,
  DEFAULT_NOTIF_TOAST_DURATION_MS,
  DEFAULT_POPUP_MODAL_DURATION_MS,
  dismissPersistedActivityToast,
  dismissPersistedNotifToast,
  dismissPopupNotification,
  enqueuePopupNotification,
  loadPersistedNotifState,
  resolveNotifUserScope,
  subscribeNotifSync,
  upsertPersistedActivityToast,
  upsertPersistedNotifToast,
} from '../utils/notificationPersistence';
import {
  ensureWebPushSubscription,
  getBrowserNotificationPermission,
  hasAskedBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from '../services/browserNotifications';

async function enterStudentMode() {
  try {
    const result = await api('/auth/student-mode', { method: 'POST', body: '{}' });
    window.location.assign(result.redirectUrl);
  } catch (error) {
    void showAlert.error('Mode Belajar Tidak Dapat Dibuka', error.message);
  }
}

// Main staff workspace layout: collapsible sidebar, frosted topbar, live SSE notifications/activity, and modals.
export default function AppLayout({ user, onLogout }) {
  const userScope = resolveNotifUserScope(user);
  return <AppLayoutShell key={userScope} initialUser={user} onLogout={onLogout} userScope={userScope} />;
}

AppLayout.propTypes = {
  user: PropTypes.object,
  onLogout: PropTypes.func,
};

function computeModalAutoCloseMs(activeModal) {
  if (!activeModal?.notification) return 0;
  const remainingMs = activeModal.expiresAt
    ? Number(activeModal.expiresAt) - Date.now()
    : DEFAULT_POPUP_MODAL_DURATION_MS;
  return Math.max(200, remainingMs);
}

function AppLayoutShell({ initialUser, onLogout, userScope }) {
  const { pathname, search } = useLocation();
  const { locale } = useLang();
  useSubmenuAutoScroll();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(() => {
    try {
      return localStorage.getItem('dls_desktop_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [userRecord, setUserRecord] = useState({ base: initialUser, current: initialUser });
  if (userRecord.base !== initialUser) {
    setUserRecord({ base: initialUser, current: initialUser });
  }
  const user = userRecord.current;
  const [menuBadges, setMenuBadges] = useState({});

  const updateUserPatch = (patch) => {
    if (!patch || typeof patch !== 'object') return;
    setUserRecord((prev) => ({
      base: prev.base,
      current: prev.current ? { ...prev.current, ...patch } : prev.current,
    }));
  };

  useEffect(() => {
    const handleProfileUpdated = (event) => updateUserPatch(event?.detail);
    window.addEventListener('dls_profile_updated', handleProfileUpdated);
    return () => window.removeEventListener('dls_profile_updated', handleProfileUpdated);
  }, []);

  const [initialNotifState] = useState(() => loadPersistedNotifState(userScope));
  const [notificationCount, setNotificationCount] = useState(0);
  const [notificationToast, setNotificationToast] = useState(initialNotifState.activeNotifToast);
  const [modalNotification, setModalNotification] = useState(initialNotifState.activeModal?.notification || null);
  const [modalExpiresAt, setModalExpiresAt] = useState(initialNotifState.activeModal?.expiresAt || null);
  const [modalAutoCloseMs, setModalAutoCloseMs] = useState(() =>
    computeModalAutoCloseMs(initialNotifState.activeModal)
  );
  const [modalQueueRemaining, setModalQueueRemaining] = useState(initialNotifState.modalQueue.length);
  const [notificationToastWide, setNotificationToastWide] = useState(Boolean(initialNotifState.activeNotifToast?.wide));
  const [activityToast, setActivityToast] = useState(initialNotifState.activeActivityToast);
  const [activityToastWide, setActivityToastWide] = useState(Boolean(initialNotifState.activeActivityToast?.wide));
  const notificationToastTimer = useRef(null);
  const modalTimer = useRef(null);
  const toastTimer = useRef(null);
  const closingNotifIdsRef = useRef(new Set());

  const syncNotifReactState = useCallback((nextState) => {
    setModalNotification(nextState.activeModal?.notification || null);
    setModalExpiresAt(nextState.activeModal?.expiresAt || null);
    setModalAutoCloseMs(computeModalAutoCloseMs(nextState.activeModal));
    setModalQueueRemaining(Array.isArray(nextState.modalQueue) ? nextState.modalQueue.length : 0);
    setNotificationToast(nextState.activeNotifToast || null);
    setActivityToast(nextState.activeActivityToast || null);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeNotifSync(userScope, (evt) => {
      if (evt.type === 'dismiss_popup') {
        const synced = loadPersistedNotifState(userScope);
        syncNotifReactState(synced);
      }
    });
    const onDetailModalClosed = (e) => {
      const closedId = e?.detail?.notificationId;
      if (closedId != null) {
        const next = dismissPopupNotification(userScope, closedId);
        syncNotifReactState(next);
      }
    };
    window.addEventListener('dls_notif_modal_closed', onDetailModalClosed);
    return () => {
      unsubscribe();
      window.removeEventListener('dls_notif_modal_closed', onDetailModalClosed);
    };
  }, [userScope, syncNotifReactState]);

  // Auto-dismiss popup modal after its 5-second duration so blocking alerts never linger or repeat.
  useEffect(() => {
    window.clearTimeout(modalTimer.current);
    if (!modalNotification) return undefined;
    const remaining = modalExpiresAt
      ? Math.max(0, Number(modalExpiresAt) - Date.now())
      : DEFAULT_POPUP_MODAL_DURATION_MS;
    modalTimer.current = window.setTimeout(() => {
      const next = dismissPopupNotification(userScope, modalNotification.notification_id);
      syncNotifReactState(next);
    }, remaining);
    return () => window.clearTimeout(modalTimer.current);
  }, [modalNotification, modalExpiresAt, userScope, syncNotifReactState]);

  // Schedule auto-dismiss according to remaining persisted duration so refreshes preserve elapsed time.
  useEffect(() => {
    window.clearTimeout(notificationToastTimer.current);
    if (!notificationToast) return undefined;
    const remaining = notificationToast.expiresAt
      ? Math.max(0, Number(notificationToast.expiresAt) - Date.now())
      : DEFAULT_NOTIF_TOAST_DURATION_MS;
    notificationToastTimer.current = window.setTimeout(() => {
      const next = dismissPersistedNotifToast(userScope);
      setNotificationToast(next.activeNotifToast);
    }, remaining);
    return () => window.clearTimeout(notificationToastTimer.current);
  }, [notificationToast, userScope]);

  useEffect(() => {
    window.clearTimeout(toastTimer.current);
    if (!activityToast) return undefined;
    const remaining = activityToast.expiresAt
      ? Math.max(0, Number(activityToast.expiresAt) - Date.now())
      : DEFAULT_ACTIVITY_TOAST_DURATION_MS;
    toastTimer.current = window.setTimeout(() => {
      const next = dismissPersistedActivityToast(userScope);
      setActivityToast(next.activeActivityToast);
    }, remaining);
    return () => window.clearTimeout(toastTimer.current);
  }, [activityToast, userScope]);

  const canViewDashboard = hasPermission(user, 'dashboard.view');
  const breadcrumbs = buildHeaderBreadcrumbs(pathname, search, { includeDashboard: canViewDashboard });
  const pageTitle = breadcrumbs.at(-1)?.label || 'Dashboard';

  useEffect(() => {
    document.title = `${pageTitle} | DENSO LMS`;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute('href', `${window.location.origin}${pathname}`);
    }
  }, [pageTitle, pathname]);

  function toggleDesktopSidebar() {
    setDesktopCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('dls_desktop_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  }

  function handleToggleSidebar() {
    if (window.innerWidth < 1024) setMobileOpen((prev) => !prev);
    else toggleDesktopSidebar();
  }

  const handleCloseModalNotification = async () => {
    if (!modalNotification) return;
    const notifId = modalNotification.notification_id;
    const nextState = dismissPopupNotification(userScope, notifId);
    syncNotifReactState(nextState);

    if (notifId != null && !closingNotifIdsRef.current.has(String(notifId))) {
      closingNotifIdsRef.current.add(String(notifId));
      try {
        await api(`/notifications/${notifId}/read`, { method: 'POST', body: '{}' });
        setNotificationCount((count) => Math.max(0, count - 1));
        window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { type: 'notification_read' } }));
      } catch {}
      closingNotifIdsRef.current.delete(String(notifId));
    }
  };

  useEffect(() => {
    let mounted = true;
    let lastLoadedAt = 0;
    async function loadBadges({ force = false } = {}) {
      if (!force && document.visibilityState === 'hidden') return;
      if (!force && Date.now() - lastLoadedAt < 12000) return;
      lastLoadedAt = Date.now();
      try {
        const res = await api('/dashboard/menu-badges');
        if (mounted && res?.badges) {
          setMenuBadges(res.badges);
          if (res.badges.notifications !== undefined) setNotificationCount(Number(res.badges.notifications) || 0);
        }
      } catch {}
    }
    void loadBadges({ force: true });
    const interval = setInterval(() => {
      void loadBadges();
    }, 30000);
    const onForcedRefresh = () => {
      void loadBadges({ force: true });
    };
    const onFocusRefresh = () => {
      void loadBadges();
    };
    window.addEventListener('dls_notifications_changed', onForcedRefresh);
    window.addEventListener('dls_activity_changed', onForcedRefresh);
    window.addEventListener('focus', onFocusRefresh);
    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener('dls_notifications_changed', onForcedRefresh);
      window.removeEventListener('dls_activity_changed', onForcedRefresh);
      window.removeEventListener('focus', onFocusRefresh);
    };
  }, [user?.role, user?.npk]);

  const canViewNotifications = hasPermission(user, 'notifications.view');
  const canViewActivity = hasPermission(user, 'activity.view');

  useEffect(() => {
    if (!canViewNotifications) return undefined;
    let mounted = true;
    let latestNotificationId = null;
    const refreshCount = async () => {
      try {
        const result = await api('/notifications/unread-count');
        if (mounted) setNotificationCount(Number(result.unreadCount || 0));
      } catch {
        if (mounted) setNotificationCount(0);
      }
    };
    const primeLatestNotification = async () => {
      try {
        const result = await api('/notifications?limit=1');
        const notification = result.notifications?.[0];
        if (!mounted || !notification) return;
        if (latestNotificationId === null) latestNotificationId = notification.notification_id ?? null;
        if (!notification.is_read && notification.show_popup) {
          const next = enqueuePopupNotification(userScope, notification, DEFAULT_POPUP_MODAL_DURATION_MS);
          syncNotifReactState(next);
        }
      } catch {}
    };
    const showIncomingNotification = async () => {
      try {
        const result = await api('/notifications?limit=1');
        const notification = result.notifications?.[0];
        if (!mounted || !notification) return;
        const notificationId = String(notification.notification_id);
        if (latestNotificationId !== null && String(latestNotificationId) === notificationId) return;
        latestNotificationId = notificationId;

        if (getBrowserNotificationPermission() === 'granted') {
          void showBrowserNotification({
            title: notification.title || 'Notifikasi Baru — DENSO LMS',
            body: notification.message || '',
            tag: `dls-notif-${notificationId}`,
            url: '/notifications',
            requireInteraction: notification.priority === 'important' || Boolean(notification.show_popup),
          });
        }
        if (notification.show_popup) {
          const next = enqueuePopupNotification(userScope, notification, DEFAULT_POPUP_MODAL_DURATION_MS);
          syncNotifReactState(next);
        } else {
          const next = upsertPersistedNotifToast(userScope, notification, DEFAULT_NOTIF_TOAST_DURATION_MS);
          syncNotifReactState(next);
        }
      } catch {}
    };
    const syncNotifications = (event) => {
      void refreshCount();
      window.dispatchEvent(
        new CustomEvent('dls_notifications_changed', { detail: { type: event.type || 'notification_changed' } })
      );
      if (event.type === 'notification_created') void showIncomingNotification();
    };
    void refreshCount();
    if (getBrowserNotificationPermission() === 'granted') {
      ensureWebPushSubscription(api).catch(() => {});
    } else if (getBrowserNotificationPermission() === 'default' && !hasAskedBrowserNotificationPermission()) {
      const promptOnce = () => {
        requestBrowserNotificationPermission()
          .then((perm) => {
            if (perm === 'granted') ensureWebPushSubscription(api).catch(() => {});
          })
          .catch(() => {});
        window.removeEventListener('click', promptOnce);
      };
      window.addEventListener('click', promptOnce, { once: true });
    }
    const events = new EventSource(`${API_BASE}/notifications/events`, { withCredentials: true });
    let notifSseErrors = 0;
    events.addEventListener('ready', () => {
      notifSseErrors = 0;
      void refreshCount();
      void primeLatestNotification();
    });
    events.addEventListener('notification', syncNotifications);
    events.onerror = () => {
      notifSseErrors += 1;
      if (notifSseErrors >= 3) events.close();
    };
    const closeEvents = () => events.close();
    window.addEventListener('focus', refreshCount);
    window.addEventListener('pagehide', closeEvents);
    window.addEventListener('beforeunload', closeEvents);
    return () => {
      mounted = false;
      events.close();
      window.clearTimeout(notificationToastTimer.current);
      window.removeEventListener('focus', refreshCount);
      window.removeEventListener('pagehide', closeEvents);
      window.removeEventListener('beforeunload', closeEvents);
    };
  }, [user?.role, user?.npk, canViewNotifications, userScope, syncNotifReactState]);

  useEffect(() => {
    if (String(user?.role || '').toLowerCase() !== 'admin') return undefined;
    const HB_KEY = 'dls_sc_hb_at';
    const sendHeartbeat = () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const last = Number(sessionStorage.getItem(HB_KEY) || '0');
        if (Date.now() - last < 22000) return;
        sessionStorage.setItem(HB_KEY, String(Date.now()));
      } catch {}
      api('/support-chat/heartbeat', { method: 'POST', body: '{}' }).catch(() => {});
    };
    sendHeartbeat();
    const id = window.setInterval(sendHeartbeat, 30000);
    window.addEventListener('focus', sendHeartbeat);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', sendHeartbeat);
    };
  }, [user?.role, user?.npk]);

  useEffect(() => {
    if (!canViewActivity) return undefined;
    const events = new EventSource(`${API_BASE}/dashboard/activity/events`, { withCredentials: true });
    let actSseErrors = 0;
    const handleActivity = (event) => {
      actSseErrors = 0;
      let activity;
      try {
        activity = JSON.parse(event.data);
      } catch {
        return;
      }
      window.dispatchEvent(new CustomEvent('dls_activity_changed', { detail: activity }));
      const next = upsertPersistedActivityToast(userScope, activity, DEFAULT_ACTIVITY_TOAST_DURATION_MS);
      syncNotifReactState(next);
    };
    events.addEventListener('activity', handleActivity);
    events.onerror = () => {
      actSseErrors += 1;
      if (actSseErrors >= 3) events.close();
    };
    const closeEvents = () => events.close();
    window.addEventListener('pagehide', closeEvents);
    window.addEventListener('beforeunload', closeEvents);
    return () => {
      events.close();
      window.removeEventListener('pagehide', closeEvents);
      window.removeEventListener('beforeunload', closeEvents);
      window.clearTimeout(toastTimer.current);
    };
  }, [user?.role, user?.npk, canViewActivity, userScope, syncNotifReactState]);

  const displayedNotificationCount = canViewNotifications ? notificationCount : 0;
  const notifAriaLabel = displayedNotificationCount
    ? `Notifikasi, ${displayedNotificationCount} belum dibaca`
    : 'Notifikasi';

  return (
    <div className="min-h-dvh overflow-x-clip bg-surface text-on-surface transition-colors duration-200">
      <Sidebar
        user={user}
        onLogout={onLogout}
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        collapsed={desktopCollapsed}
        onToggleCollapse={toggleDesktopSidebar}
        onUserUpdated={updateUserPatch}
        badges={menuBadges}
      />

      <div
        className={`min-h-dvh min-w-0 flex flex-col transition-[padding] duration-200 ease-in-out ${desktopCollapsed ? 'lg:pl-16' : 'lg:pl-64'}`}
      >
        <header className="dls-shell-chrome sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-white/10 bg-[#10141a]/92 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] text-white backdrop-blur-md sm:h-16 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={handleToggleSidebar}
              className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-white/75 transition hover:bg-white/10 hover:text-white lg:hidden"
              aria-label="Buka menu sidebar"
              title="Buka menu sidebar"
            >
              <Menu className="size-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              {breadcrumbs.map((item, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <span
                    key={`${item.to || item.label}-${idx}`}
                    className={isLast ? 'flex min-w-0 items-center' : 'hidden min-w-0 items-center gap-2 md:flex'}
                  >
                    {isLast ? (
                      <span aria-current="page" className="truncate font-semibold text-white">
                        {item.label}
                      </span>
                    ) : (
                      <>
                        <Link
                          to={item.to}
                          className="truncate text-xs font-medium text-white/60 transition hover:text-white"
                        >
                          {item.label}
                        </Link>
                        <span className="shrink-0 text-white/30" aria-hidden="true">
                          /
                        </span>
                      </>
                    )}
                  </span>
                );
              })}
            </nav>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-2.5">
            {user?.role === 'teacher' && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={enterStudentMode}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white transition hover:border-primary hover:bg-primary"
              >
                <GraduationCap className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Mode Belajar</span>
              </button>
            )}
            <div className="hidden items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-white/85 sm:inline-flex sm:px-3 sm:py-1.5 sm:text-xs">
              <Calendar className="size-3.5 text-white/65" aria-hidden="true" />
              <span className="whitespace-nowrap">
                {new Date().toLocaleDateString(locale === 'en' ? 'en-US' : 'id-ID', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
            <span className="hidden text-xs text-white/70 md:block">
              {locale === 'en' ? 'Hello, ' : 'Halo, '}
              <strong className="font-semibold text-white">{user?.name}</strong>
            </span>
            <FloatingGuideBubble role={user?.role} inlineHeader={true} />
            {canViewNotifications && (
              <Link
                to="/notifications"
                aria-label={notifAriaLabel}
                title="Notifikasi"
                className="relative grid size-10 place-items-center rounded-xl bg-red-600 text-white shadow-sm transition hover:bg-red-700 active:scale-95"
              >
                <Bell className="size-5" />
                {displayedNotificationCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-slate-900 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[#10141a]"
                  >
                    {displayedNotificationCount > 99 ? '99+' : displayedNotificationCount}
                  </span>
                )}
              </Link>
            )}
          </div>
        </header>

        <main className="flex min-w-0 w-full max-w-none flex-1 flex-col pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-4 sm:px-6 sm:pt-6 lg:px-8 xl:px-10 2xl:px-12">
          <GlobalSearchEnhancer />
          <div className="min-w-0 flex-1 min-h-[calc(100dvh-11rem)] pb-16 sm:pb-24">
            <SectionErrorBoundary resetKey={location.pathname} title="Halaman ini mengalami kendala saat dimuat.">
              <Suspense fallback={<PageSkeleton />}>
                <Outlet context={user} />
              </Suspense>
            </SectionErrorBoundary>
          </div>
        </main>
        <Footer />
      </div>

      <ScrollToTopButton />
      <LiveToastStack
        notificationToast={notificationToast}
        notificationToastWide={notificationToastWide}
        setNotificationToastWide={setNotificationToastWide}
        onCloseNotificationToast={() => {
          const next = dismissPersistedNotifToast(userScope);
          syncNotifReactState(next);
        }}
        activityToast={activityToast}
        activityToastWide={activityToastWide}
        setActivityToastWide={setActivityToastWide}
        onCloseActivityToast={() => {
          const next = dismissPersistedActivityToast(userScope);
          syncNotifReactState(next);
        }}
      />
      <ModalNotif
        isOpen={Boolean(modalNotification)}
        notification={modalNotification}
        queueRemaining={modalQueueRemaining}
        autoCloseMs={modalAutoCloseMs}
        onClose={handleCloseModalNotification}
      />
      {canViewActivity && <JobsCenter role={user?.role} />}
      {user?.profileComplete === false && (
        <Suspense fallback={null}>
          <ProfileModal user={user} requiredMode={true} onUserUpdated={updateUserPatch} />
        </Suspense>
      )}
    </div>
  );
}

AppLayoutShell.propTypes = {
  initialUser: PropTypes.object,
  onLogout: PropTypes.func,
  userScope: PropTypes.string,
};

function PageSkeleton() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 180);
    return () => window.clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Memuat daftar konten...">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-44 rounded-xl bg-slate-200/75 dark:bg-[#242424]/75" />
        <div className="h-44 rounded-xl bg-slate-200/75 dark:bg-[#242424]/75" />
        <div className="h-44 rounded-xl bg-slate-200/75 dark:bg-[#242424]/75" />
      </div>
      <div className="h-64 rounded-xl bg-slate-200/75 dark:bg-[#242424]/75" />
    </div>
  );
}
