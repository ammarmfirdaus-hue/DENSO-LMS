import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Calendar, GraduationCap, Menu, History, BellRing, Maximize2, Minimize2, X, HelpCircle, Search } from 'lucide-react';
import { API_BASE, api } from '../api/client';
import Sidebar from '../components/Sidebar';
import JobsCenter from '../components/JobsCenter';
import FloatingGuideBubble from '../components/FloatingGuideBubble';
import ScrollToTopButton from '../components/ScrollToTopButton';
import GlobalSearchEnhancer from '../components/GlobalSearchEnhancer';
import Footer from '../components/Footer';
import showAlert from '../utils/alert';
import ModalNotif from '../components/ModalNotif';
import ProfileModal from '../components/ProfileModal';
import useSubmenuAutoScroll from '../utils/useSubmenuAutoScroll';
import { startUserGuide } from '../utils/userGuide';
import { hasPermission } from '../utils/access-control';

const ROUTE_TITLES = [
  ['/', 'Dashboard'],
  ['/courses', 'Kelola Course'],
  ['/quizzes', 'Kelola Quiz'],
  ['/activity', 'Aktivitas'],
  ['/grades', 'Kelola Nilai'],
  ['/certificates', 'Sertifikat & Penghargaan'],
  ['/forum', 'Forum Diskusi'],
  ['/notifications', 'Notifikasi'],
  ['/support-chat', 'Pusat Bantuan'],
  ['/reviewers', 'Kelola Reviewer'],
  ['/users', 'Kelola Pengguna'],
  ['/enrollments', 'Persetujuan Course'],
  ['/roles', 'Role & Hak Akses'],
  ['/settings/api', 'Atur API'],
  ['/settings/backup', 'Backup Data'],
  ['/settings/backup/restore', 'Pemulihan Data'],
  ['/help', 'Pusat Panduan LMS']
];

export default function AppLayout({ user: initialUser, onLogout }) {
  const { pathname } = useLocation();
  useSubmenuAutoScroll();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(() => {
    try { return localStorage.getItem('dls_desktop_sidebar_collapsed') === 'true'; } catch { return false; }
  });
  const [user, setUser] = useState(initialUser);
  const [menuBadges, setMenuBadges] = useState({});

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  useEffect(() => {
    const handleProfileUpdated = (event) => {
      const detail = event?.detail;
      if (!detail || typeof detail !== 'object') return;
      setUser((prev) => (prev ? { ...prev, ...detail } : prev));
    };
    window.addEventListener('dls_profile_updated', handleProfileUpdated);
    return () => window.removeEventListener('dls_profile_updated', handleProfileUpdated);
  }, []);
  const [notificationCount, setNotificationCount] = useState(0);
  const [notificationToast, setNotificationToast] = useState(null);
  const [modalNotification, setModalNotification] = useState(null);
  const [notificationToastWide, setNotificationToastWide] = useState(false);
  const [activityToast, setActivityToast] = useState(null);
  const [activityToastWide, setActivityToastWide] = useState(false);
  const notificationToastTimer = useRef(null);
  const toastTimer = useRef(null);
  const navigate = useNavigate();
  const [quickQuery, setQuickQuery] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickIdx, setQuickIdx] = useState(-1);
  const quickSearchRef = useRef(null);

  const quickNavSuggestions = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    return ROUTE_TITLES
      .filter(([, label]) => !q || label.toLowerCase().includes(q))
      .slice(0, 7);
  }, [quickQuery]);

  useEffect(() => {
    const onOutside = e => {
      if (quickSearchRef.current && !quickSearchRef.current.contains(e.target)) {
        setQuickOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const pageTitle = pathname === '/courses/new' || pathname === '/courses/create'
    ? 'Buat Course Baru'
    : pathname.startsWith('/courses/')
      ? 'Detail Course'
      : (ROUTE_TITLES.find(([prefix]) => prefix === pathname)?.[1] || 'Dashboard');

  useEffect(() => {
    document.title = `${pageTitle} | DENSO LMS`;
  }, [pageTitle]);

  async function enterStudentMode() {
    try {
      const result = await api('/auth/student-mode', { method: 'POST', body: '{}' });
      window.location.assign(result.redirectUrl);
    } catch (error) {
      showAlert.error('Mode Belajar Tidak Dapat Dibuka', error.message);
    }
  }

  function toggleDesktopSidebar() {
    setDesktopCollapsed(prev => {
      const next = !prev;
      try { localStorage.setItem('dls_desktop_sidebar_collapsed', String(next)); } catch {}
      return next;
    });
  }

  function handleToggleSidebar() {
    if (window.innerWidth < 1024) {
      setMobileOpen(prev => !prev);
    } else {
      toggleDesktopSidebar();
    }
  }

  const handleCloseModalNotification = async () => {
    if (modalNotification) {
      const notifId = modalNotification.notification_id;
      sessionStorage.setItem(`dls_dismissed_popup_${notifId}`, '1');
      try {
        await api(`/notifications/${notifId}/read`, { method: 'POST', body: '{}' });
        setNotificationCount(count => Math.max(0, count - 1));
        window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { type: 'notification_read' } }));
      } catch {}
    }
    setModalNotification(null);
  };

  useEffect(() => {
    let mounted = true;
    async function loadBadges() {
      try {
        const res = await api('/dashboard/menu-badges');
        if (mounted && res?.badges) {
          setMenuBadges(res.badges);
          if (res.badges.notifications !== undefined) {
            setNotificationCount(Number(res.badges.notifications) || 0);
          }
        }
      } catch {}
    }
    loadBadges();
    const interval = setInterval(loadBadges, 20000);
    const onRefresh = () => loadBadges();
    window.addEventListener('dls_notifications_changed', onRefresh);
    window.addEventListener('dls_activity_changed', onRefresh);
    window.addEventListener('focus', onRefresh);
    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener('dls_notifications_changed', onRefresh);
      window.removeEventListener('dls_activity_changed', onRefresh);
      window.removeEventListener('focus', onRefresh);
    };
  }, [user?.role, user?.npk]);

  const canViewNotifications = hasPermission(user, 'notifications.view');
  const canViewActivity = hasPermission(user, 'activity.view');

  useEffect(() => {
    if (!canViewNotifications) {
      setNotificationCount(0);
      return;
    }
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
          const dismissedKey = `dls_dismissed_popup_${notification.notification_id}`;
          if (!sessionStorage.getItem(dismissedKey)) setModalNotification(notification);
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
        if (notification.show_popup) {
          setModalNotification(notification);
        } else {
          setNotificationToast(previous => ({ notification, count: previous ? previous.count + 1 : 1 }));
          window.clearTimeout(notificationToastTimer.current);
          notificationToastTimer.current = window.setTimeout(() => setNotificationToast(null), 7000);
        }
      } catch {}
    };
    const syncNotifications = event => {
      refreshCount();
      window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { type: event.type || 'notification_changed' } }));
      if (event.type === 'notification_created') showIncomingNotification();
    };
    refreshCount();
    const events = new EventSource(`${API_BASE}/notifications/events`, { withCredentials: true });
    let notifSseErrors = 0;
    events.addEventListener('ready', () => { notifSseErrors = 0; refreshCount(); primeLatestNotification(); });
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
  }, [user?.role, user?.npk, canViewNotifications]);

  useEffect(() => {
    if (String(user?.role || '').toLowerCase() !== 'admin') return undefined;
    const sendHeartbeat = () => {
      if (document.visibilityState === 'hidden') return;
      api('/support-chat/heartbeat', { method: 'POST', body: '{}' }).catch(() => {});
    };
    sendHeartbeat();
    const id = window.setInterval(sendHeartbeat, 25000);
    window.addEventListener('focus', sendHeartbeat);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', sendHeartbeat);
    };
  }, [user?.role, user?.npk]);

  useEffect(() => {
    if (!canViewActivity) return;
    const events = new EventSource(`${API_BASE}/dashboard/activity/events`, { withCredentials: true });
    let actSseErrors = 0;
    const handleActivity = event => {
      actSseErrors = 0;
      let activity;
      try { activity = JSON.parse(event.data); } catch { return; }
      window.dispatchEvent(new CustomEvent('dls_activity_changed', { detail: activity }));
      setActivityToast(previous => ({ activity, count: previous ? previous.count + 1 : 1 }));
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setActivityToast(null), 6000);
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
  }, [user?.role, user?.npk, canViewActivity]);

  return (
    <div className="min-h-screen overflow-x-clip bg-surface text-on-surface transition-colors duration-200">
      <Sidebar
        user={user}
        onLogout={onLogout}
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        collapsed={desktopCollapsed}
        onToggleCollapse={toggleDesktopSidebar}
        onUserUpdated={updated => setUser(prev => ({ ...prev, ...updated }))}
        badges={menuBadges}
      />

      <div className={`min-h-screen min-w-0 flex flex-col transition-[padding] duration-200 ease-in-out ${desktopCollapsed ? 'lg:pl-16' : 'lg:pl-64'}`}>
        {/* Sticky 64px Dark Frosted Application Header (design.md shell) */}
        <header className="dls-shell-chrome sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-white/10 bg-[#10141a]/92 px-3 text-white backdrop-blur-md sm:h-16 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={handleToggleSidebar}
              className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-white/75 transition hover:bg-white/10 hover:text-white lg:hidden"
              aria-label="Buka menu sidebar"
              title="Buka menu sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="truncate font-semibold text-white">{pageTitle}</span>
              <span className="hidden text-white/30 md:inline" aria-hidden="true">/</span>
              <span className="hidden truncate text-xs font-medium text-white/60 md:inline">
                Portal Pengelola &amp; Pengajar
              </span>
            </div>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-2.5">
            {user?.role === 'teacher' && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={enterStudentMode}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white transition hover:border-primary hover:bg-primary"
              >
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Mode Belajar</span>
              </button>
            )}

            <div className="hidden items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-white/85 sm:inline-flex sm:px-3 sm:py-1.5 sm:text-xs">
              <Calendar className="h-3.5 w-3.5 text-white/65" aria-hidden="true" />
              <span className="whitespace-nowrap">
                {new Date().toLocaleDateString('id-ID', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric'
                })}
              </span>
            </div>

            <span className="hidden text-xs text-white/70 md:block">
              Halo, <strong className="font-semibold text-white">{user?.name}</strong>
            </span>

            <FloatingGuideBubble role={user?.role} inlineHeader={true} />

            {canViewNotifications && (
              <Link
                to="/notifications"
                aria-label={`Notifikasi${notificationCount ? `, ${notificationCount} belum dibaca` : ''}`}
                title="Notifikasi"
                className="relative grid size-10 place-items-center rounded-xl bg-red-600 text-white shadow-sm transition hover:bg-red-700 active:scale-95"
              >
                <Bell className="h-5 w-5" />
                {notificationCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-slate-900 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[#10141a]"
                  >
                    {notificationCount > 99 ? '99+' : notificationCount}
                  </span>
                )}
              </Link>
            )}
          </div>
        </header>

        {/* Workspace Container: Full-width fluid responsive layout across all resolutions */}
        <main className="flex min-w-0 w-full max-w-none flex-1 flex-col px-3 py-4 sm:px-6 sm:py-6 lg:px-8 2xl:px-10">
          <GlobalSearchEnhancer />
          <div className="min-w-0 flex-1 min-h-[calc(100dvh-11rem)] pb-14 sm:pb-20">
            <Suspense fallback={<PageSkeleton />}>
              <Outlet context={user} />
            </Suspense>
          </div>
          <div className="mt-8 sm:mt-12">
            <Footer />
          </div>
        </main>
      </div>

      <ScrollToTopButton />

      {/* Live Toast Notification */}
      {notificationToast && (
        <div
          className={`fixed right-3 top-20 z-[61] w-[calc(100vw-1.5rem)] sm:right-6 ${
            notificationToastWide ? 'max-w-xl' : 'max-w-sm'
          }`}
          role="status"
          aria-live="polite"
        >
          <div className="dls-card-surface overflow-hidden rounded-xl border-l-4 border-l-primary shadow-[0_12px_28px_rgba(0,0,0,0.16)]">
            <div className="flex items-start gap-3 p-3.5 sm:p-4">
              <BellRing className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="pt-0.5 text-sm font-bold text-on-surface">
                    Notifikasi baru{notificationToast.count > 1 ? ` · ${notificationToast.count}` : ''}
                  </p>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      data-dls-action-ignore="true"
                      onClick={() => setNotificationToastWide(v => !v)}
                      className="grid size-7 cursor-pointer place-items-center rounded-md border border-outline text-muted hover:bg-surface-low"
                      aria-label={notificationToastWide ? 'Perkecil notifikasi' : 'Lebarkan notifikasi'}
                    >
                      {notificationToastWide ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      data-dls-action-ignore="true"
                      onClick={() => setNotificationToast(null)}
                      className="grid size-7 cursor-pointer place-items-center rounded-md border border-outline text-muted hover:bg-surface-low"
                      aria-label="Tutup notifikasi"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-1 break-words text-sm font-semibold text-on-surface">
                  {notificationToast.notification.title}
                </p>
                <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-muted">
                  {notificationToast.notification.message}
                </p>
                <Link
                  to="/notifications"
                  onClick={() => setNotificationToast(null)}
                  className="mt-2 inline-flex h-8 items-center rounded-md border border-primary/30 px-2.5 text-xs font-semibold text-primary hover:bg-primary/5"
                >
                  Lihat notifikasi
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Activity Toast */}
      {activityToast && (
        <div
          className={`fixed right-3 ${notificationToast ? 'top-64' : 'top-20'} z-[60] w-[calc(100vw-1.5rem)] sm:right-6 ${
            activityToastWide ? 'max-w-xl' : 'max-w-sm'
          }`}
          role="status"
          aria-live="polite"
        >
          <div className="dls-card-surface overflow-hidden rounded-xl border-l-4 border-l-secondary shadow-[0_12px_28px_rgba(0,0,0,0.16)]">
            <div className="flex items-start gap-3 p-3.5 sm:p-4">
              <History className="mt-0.5 size-5 shrink-0 text-secondary dark:text-slate-300" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="pt-0.5 text-sm font-bold text-on-surface">
                    Aktivitas baru{activityToast.count > 1 ? ` · ${activityToast.count}` : ''}
                  </p>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      data-dls-action-ignore="true"
                      onClick={() => setActivityToastWide(v => !v)}
                      className="grid size-7 cursor-pointer place-items-center rounded-md border border-outline text-muted hover:bg-surface-low"
                      aria-label={activityToastWide ? 'Perkecil pemberitahuan aktivitas' : 'Lebarkan pemberitahuan aktivitas'}
                    >
                      {activityToastWide ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      data-dls-action-ignore="true"
                      onClick={() => setActivityToast(null)}
                      className="grid size-7 cursor-pointer place-items-center rounded-md border border-outline text-muted hover:bg-surface-low"
                      aria-label="Tutup pemberitahuan aktivitas"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-1 line-clamp-2 break-words text-sm text-on-surface">
                  {activityToast.activity.description || 'Aktivitas baru tercatat'}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {activityToast.activity.actor_name ? `${activityToast.activity.actor_name} · ` : ''}
                  {activityToast.activity.activity_type || 'Aktivitas'}
                </p>
                <Link
                  to="/activity"
                  onClick={() => setActivityToast(null)}
                  className="mt-2 inline-flex h-8 items-center rounded-md border border-outline px-2.5 text-xs font-semibold text-on-surface hover:bg-surface-low"
                >
                  Lihat aktivitas
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <ModalNotif
        isOpen={Boolean(modalNotification)}
        notification={modalNotification}
        onClose={handleCloseModalNotification}
      />
      {canViewActivity && <JobsCenter role={user?.role} />}
      {user && user.profileComplete === false && (
        <ProfileModal
          user={user}
          requiredMode={true}
          onUserUpdated={(updated) => setUser((prev) => ({ ...prev, ...updated }))}
        />
      )}
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Memuat daftar konten...">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-44 rounded-xl bg-slate-200/75 dark:bg-slate-800/75" />
        <div className="h-44 rounded-xl bg-slate-200/75 dark:bg-slate-800/75" />
        <div className="h-44 rounded-xl bg-slate-200/75 dark:bg-slate-800/75" />
      </div>
      <div className="h-64 rounded-xl bg-slate-200/75 dark:bg-slate-800/75" />
    </div>
  );
}
