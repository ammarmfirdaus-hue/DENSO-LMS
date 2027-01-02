import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, authToken, getStudentAppUrl, initializeApiBase } from './api/client';
import { I18nProvider } from './context/i18n';
import LoginPage from './features/auth/DX_LMS_M_Auth_Login';
import TopProgressBar from './components/TopProgressBar';
import { topProgress } from './utils/topProgress';
import ErrorPage, { ErrorBoundary } from './errors/ErrorPage';
const AppLayout = React.lazy(() => import('./layouts/AppLayout'));
const DashboardPage = React.lazy(() => import('./features/dashboard/DX_LMS_T_Dashboard'));
const CoursesPage = React.lazy(() => import('./features/courses/DX_LMS_T_Courses'));
const CreateCoursePage = React.lazy(() => import('./features/courses/DX_LMS_T_Course_Create'));
const CourseDetailPage = React.lazy(() => import('./features/courses/DX_LMS_T_Course_Detail'));
const ActivityPage = React.lazy(() => import('./features/activity/DX_LMS_T_Activity'));
const GradesPage = React.lazy(() => import('./features/grades/DX_LMS_T_Grades'));
const ForumPage = React.lazy(() => import('./features/forum/DX_LMS_T_Forum'));
const NotificationsPage = React.lazy(() => import('./features/notifications/DX_LMS_T_Notifications'));
const SupportChatPage = React.lazy(() => import('./features/support-chat/DX_LMS_M_Support_Chat'));
const UsersPage = React.lazy(() => import('./features/users/DX_LMS_M_Users'));
const RolesPage = React.lazy(() => import('./features/roles/DX_LMS_M_Role_Access'));
const ApiSettingsPage = React.lazy(() => import('./features/settings/DX_LMS_M_Settings_Api'));
const BackupPage = React.lazy(() => import('./features/settings/DX_LMS_M_Backup'));
const BackupRestorePage = React.lazy(() => import('./features/settings/DX_LMS_M_Backup_Restore'));
const CertificatesPage = React.lazy(() => import('./features/certificates/DX_LMS_T_Certificates'));
const CertificateVerifyPage = React.lazy(() => import('./features/certificates/DX_LMS_T_Certificate_Verify'));
const ReviewerPortalPage = React.lazy(() => import('./features/reviewer/DX_LMS_M_Reviewer_Portal'));
import { canAccessStaffPortal, hasPermission } from './utils/access-control';
const PwaInstallPrompt = React.lazy(() => import('./components/PwaInstallPrompt'));
const GlobalImagePreview = React.lazy(() => import('./components/GlobalImagePreview'));
const GlobalFormPersistence = React.lazy(() => import('./components/GlobalFormPersistence'));
const MobileTableScrollHint = React.lazy(() => import('./components/MobileTableScrollHint'));
import { registerPwaServiceWorker } from './pwa/registerServiceWorker';
import { installFrontendSentryHandlers } from './services/sentry';
import './utils/action-controls.js';
import './styles/index.css';

registerPwaServiceWorker();
installFrontendSentryHandlers();

// Root application shell handling auth restoration, reviewer-route isolation, and RBAC route guards.
export function Application() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const isReviewerRoute = location.pathname === '/review' || location.pathname.startsWith('/review/');
  const hasEmailReviewSession = (() => {
    if (!isReviewerRoute) return false;
    if (location.search.includes('token=')) return true;
    if (location.pathname.startsWith('/review/') && location.pathname !== '/review/course') return true;
    try {
      return Boolean(sessionStorage.getItem('dls_reviewer_portal_token'));
    } catch {
      return false;
    }
  })();
  const isVerifyRoute = location.pathname === '/verify' || location.pathname.startsWith('/verify/');
  const isPublicRoute = (isReviewerRoute && (!session || hasEmailReviewSession)) || isVerifyRoute;
  const sessionExpiryHandledRef = useRef(false);

  const forceLogout = useCallback(
    (message = '') => {
      if (sessionExpiryHandledRef.current) return;
      sessionExpiryHandledRef.current = true;
      authToken.clear();
      setSession(null);
      try {
        localStorage.removeItem('dls_staff_has_session');
        localStorage.setItem('dls_auth_sync_logout', String(Date.now()));
      } catch {
        /* ignore */
      }
      if (location.pathname !== '/login') {
        void navigate('/login', { replace: true });
      }
      if (message) {
        void import('./utils/alert').then((m) => m.default.warning('Sesi Berakhir', message));
      }
    },
    [location.pathname, navigate]
  );

  // On startup, resolve API base and restore cookie session (redirects students to the student app).
  useEffect(() => {
    if (isPublicRoute) return undefined;
    let mounted = true;

    async function restoreSession() {
      const hasSessionHint = (() => {
        try {
          return localStorage.getItem('dls_staff_has_session') === '1';
        } catch {
          return false;
        }
      })();
      if (window.location.pathname === '/login' && !hasSessionHint) {
        await initializeApiBase();
        if (mounted) setAuthReady(true);
        return;
      }
      try {
        void initializeApiBase();
        const result = await api('/auth/me');
        if (result.user.role === 'student') {
          authToken.clear();
          window.location.replace(getStudentAppUrl());
          return;
        }
        if (!canAccessStaffPortal(result.user)) {
          authToken.clear();
          try {
            localStorage.removeItem('dls_staff_has_session');
          } catch {
            /* ignore */
          }
          return;
        }
        try {
          localStorage.setItem('dls_staff_has_session', '1');
        } catch {
          /* ignore */
        }
        if (mounted) setSession(result.user);
      } catch {
        authToken.clear();
        try {
          localStorage.removeItem('dls_staff_has_session');
        } catch {
          /* ignore */
        }
      } finally {
        if (mounted) setAuthReady(true);
      }
    }

    void restoreSession();
    return () => {
      mounted = false;
    };
  }, [isPublicRoute]);

  const refreshSession = useCallback(async () => {
    if (sessionExpiryHandledRef.current) return;
    try {
      const result = await api('/auth/me');
      if (canAccessStaffPortal(result.user)) {
        sessionExpiryHandledRef.current = false;
        setSession(result.user);
      } else {
        forceLogout('Akses akun Anda telah berubah. Silakan masuk kembali.');
      }
    } catch (error) {
      const msg = String(error?.message || '').toLowerCase();
      if (
        msg.includes('sesi') ||
        msg.includes('login') ||
        msg.includes('unauthorized') ||
        msg.includes('401') ||
        msg.includes('autentikasi')
      ) {
        forceLogout('Sesi Anda telah berakhir. Demi keamanan, silakan masuk kembali.');
      }
    }
  }, [forceLogout]);

  // Listen for 401 session expiry from any API request and sync logout across browser tabs.
  useEffect(() => {
    if (isPublicRoute) return undefined;
    const handleExpired = (event) => {
      if (!session) return;
      forceLogout(event?.detail?.message || 'Sesi Anda telah berakhir. Demi keamanan, silakan masuk kembali.');
    };
    const handleStorage = (event) => {
      if (event.key === 'dls_auth_sync_logout' && session) {
        authToken.clear();
        setSession(null);
        void navigate('/login', { replace: true });
      }
    };
    window.addEventListener('dls_session_expired', handleExpired);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('dls_session_expired', handleExpired);
      window.removeEventListener('storage', handleStorage);
    };
  }, [session, isPublicRoute, forceLogout, navigate]);

  // Re-syncs permissions and checks session validity on tab focus, visibility return, and every 60s.
  useEffect(() => {
    if (!session || isPublicRoute) return undefined;
    let lastCheckedAt = Date.now();
    const checkNow = (minIntervalMs = 15000) => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastCheckedAt < minIntervalMs) return;
      lastCheckedAt = Date.now();
      void refreshSession();
    };
    const handleFocus = () => checkNow(15000);
    const interval = window.setInterval(() => checkNow(55000), 60000);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [session, isPublicRoute, refreshSession]);

  async function finalizeStaffSession(resultUser) {
    if (!resultUser) return;
    if (resultUser.role === 'student') {
      authToken.clear();
      window.location.assign(getStudentAppUrl());
      return;
    }
    if (!canAccessStaffPortal(resultUser)) {
      try {
        await api('/auth/logout', { method: 'POST', body: '{}' });
      } catch {
        /* ignore */
      }
      authToken.clear();
      throw new Error('Akun tidak memiliki akses ke portal ini.');
    }
    sessionExpiryHandledRef.current = false;
    try {
      localStorage.setItem('dls_staff_has_session', '1');
    } catch {
      /* ignore */
    }
    setSession(resultUser);
    void navigate('/');
  }

  async function login(npk, password, rememberMe = false) {
    await initializeApiBase();
    const result = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ npk, password, rememberMe: Boolean(rememberMe), portal: 'staff' }),
    });
    if (!result.requiresTwoFactor) {
      await finalizeStaffSession(result.user);
    }
    return result;
  }
  async function logout() {
    sessionExpiryHandledRef.current = true;
    authToken.clear();
    try {
      localStorage.removeItem('dls_staff_has_session');
      localStorage.setItem('dls_auth_sync_logout', String(Date.now()));
    } catch {
      /* ignore */
    }
    setSession(null);
    void navigate('/login', { replace: true });
    try {
      await api('/auth/logout', { method: 'POST', body: '{}' });
    } catch {
      /* local logout still proceeds */
    }
  }
  if (isVerifyRoute) {
    return (
      <React.Suspense
        fallback={
          <div className="grid min-h-screen place-items-center bg-surface text-sm text-muted dark:bg-[#121212] dark:text-[#8f8f8f]">
            Memuat halaman verifikasi...
          </div>
        }
      >
        <Routes>
          <Route path="/verify" element={<CertificateVerifyPage />} />
          <Route path="/verify/:code" element={<CertificateVerifyPage />} />
          <Route path="*" element={<Navigate to="/verify" replace />} />
        </Routes>
      </React.Suspense>
    );
  }
  if (isReviewerRoute && (!session || hasEmailReviewSession)) {
    return (
      <React.Suspense
        fallback={
          <div className="grid min-h-screen place-items-center bg-surface text-sm text-muted dark:bg-[#121212] dark:text-[#8f8f8f]">
            Memuat portal reviewer...
          </div>
        }
      >
        <Routes>
          <Route path="/review" element={<ReviewerPortalPage />} />
          <Route path="/review/course" element={<ReviewerPortalPage />} />
          <Route path="/review/:token" element={<ReviewerPortalPage />} />
          <Route path="*" element={<Navigate to="/review" replace />} />
        </Routes>
      </React.Suspense>
    );
  }
  if (!authReady) {
    return location.pathname === '/login' ? <LoginPage onLogin={login} onMfaVerified={finalizeStaffSession} /> : null;
  }
  if (!session) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage onLogin={login} onMfaVerified={finalizeStaffSession} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  // Picks the first accessible route when the user lacks dashboard.view permission.
  const fallbackRoute = (() => {
    if (hasPermission(session, 'dashboard.view')) return null;
    const candidates = [
      ['/courses', 'courses.view'],
      ['/quizzes', 'quizzes.view'],
      ['/grades', 'grades.view'],
      ['/forum', 'forum.view'],
      ['/notifications', 'notifications.view'],
      ['/enrollments', ['enrollments.view', 'enrollments.decide', 'enrollments.recommend']],
      ['/activity', 'activity.view'],
      ['/users', ['users.view', 'users.manage']],
      ['/reviewers', ['reviewers.view', 'reviewers.manage']],
      ['/roles', 'roles.manage'],
      ['/settings/api', 'settings.api'],
    ];
    return candidates.find(([, perm]) => hasPermission(session, perm))?.[0] || null;
  })();

  const protect = (perm, element) =>
    hasPermission(session, perm) ? element : <Navigate to={fallbackRoute || '/'} replace />;
  const defaultHome =
    !fallbackRoute || hasPermission(session, 'dashboard.view') ? (
      <DashboardPage />
    ) : (
      <Navigate to={fallbackRoute} replace />
    );

  return (
    <React.Suspense fallback={<RouteSuspenseFallback />}>
      <Routes>
        <Route path="/login" element={<Navigate to={fallbackRoute || '/'} replace />} />
        <Route element={<AppLayout user={session} onLogout={logout} />}>
          <Route index element={defaultHome} />
          <Route path="courses" element={protect('courses.view', <CoursesPage />)} />
          <Route path="courses/new" element={protect('courses.create', <CreateCoursePage />)} />
          <Route path="courses/create" element={protect('courses.create', <CreateCoursePage />)} />
          <Route path="courses/view/:publicId" element={protect('courses.view', <CourseDetailPage />)} />
          {/* Legacy route remains readable for old bookmarks; all new links use opaque IDs. */}
          <Route path="courses/:id" element={protect('courses.view', <CourseDetailPage />)} />
          <Route path="materials" element={<Navigate to="/courses" replace />} />
          <Route path="quizzes" element={<Navigate to="/courses" replace />} />
          <Route path="activity" element={protect('activity.view', <ActivityPage />)} />
          <Route path="grades" element={protect('grades.view', <GradesPage />)} />
          <Route path="forum" element={protect('forum.view', <ForumPage />)} />
          <Route path="notifications" element={protect('notifications.view', <NotificationsPage />)} />
          <Route
            path="certificates"
            element={
              ['admin', 'teacher'].includes(String(session?.role || '').toLowerCase()) ? (
                <CertificatesPage session={session} />
              ) : (
                <Navigate to={fallbackRoute || '/'} replace />
              )
            }
          />
          <Route
            path="support-chat"
            element={
              String(session?.role || '').toLowerCase() === 'admin' ? (
                <SupportChatPage />
              ) : (
                <Navigate to={fallbackRoute || '/'} replace />
              )
            }
          />
          <Route path="enrollments" element={<Navigate to="/courses" replace />} />
          <Route path="reviewers" element={<Navigate to="/users?role=reviewer" replace />} />
          <Route path="users" element={protect(['users.view', 'users.manage'], <UsersPage />)} />
          <Route path="users/new" element={<Navigate to="/users?action=create-user#create-user" replace />} />
          <Route path="roles" element={protect('roles.manage', <RolesPage onPermissionsUpdated={refreshSession} />)} />
          <Route path="settings/api" element={protect('settings.api', <ApiSettingsPage />)} />
          <Route path="settings/backup" element={protect('settings.api', <BackupPage />)} />
          <Route path="settings/backup/restore" element={protect('settings.api', <BackupRestorePage />)} />
          <Route path="help" element={<Navigate to="/" replace />} />
          <Route path="locations" element={<Navigate to="/#denso-footer-map" replace />} />
          <Route path="*" element={<ErrorPage status={404} />} />
        </Route>
      </Routes>
    </React.Suspense>
  );
}

function RouteSuspenseFallback() {
  useEffect(() => {
    const token = topProgress.start({ immediate: true });
    return () => topProgress.done(token);
  }, []);
  return (
    <div className="grid min-h-screen place-items-center bg-surface text-sm text-muted dark:bg-[#121212] dark:text-[#8f8f8f]">
      Memuat portal LMS...
    </div>
  );
}

const routerBasename = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') || '/';
const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <React.StrictMode>
      <I18nProvider>
        <ErrorBoundary>
          <BrowserRouter basename={routerBasename}>
            <TopProgressBar />
            <React.Suspense fallback={null}>
              <GlobalFormPersistence />
              <MobileTableScrollHint />
            </React.Suspense>
            <Application />
          </BrowserRouter>
        </ErrorBoundary>
        <React.Suspense fallback={null}>
          <PwaInstallPrompt />
          <GlobalImagePreview />
        </React.Suspense>
      </I18nProvider>
    </React.StrictMode>
  );
}
