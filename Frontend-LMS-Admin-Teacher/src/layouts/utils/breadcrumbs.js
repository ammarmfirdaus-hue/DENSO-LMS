// Resolves dynamic breadcrumb trails from the active route path and query parameters.

const COURSE_CATEGORY_LABELS = {
  Wajib: 'Mandatory',
  Opsional: 'Opsional',
};

const GRADE_STATUS_LABELS = {
  completed: 'Kursus Selesai',
  active: 'Sedang Berjalan',
};

const USER_ROLE_LABELS = {
  reviewer: 'Reviewer (HRD)',
  student: 'Daftar Student',
  teacher: 'Daftar Teacher',
  admin: 'Daftar Admin',
};

const ACTIVITY_TAB_LABELS = {
  jobs: 'Log Antrean & Job',
  failed: 'Kendala / Gagal',
};

const NOTIFICATION_FILTER_LABELS = {
  unread: 'Belum Dibaca',
  important: 'Penting',
  announcement: 'Pengumuman',
  course: 'Kursus',
  assessment: 'Assessment',
  forum: 'Forum',
  system: 'System',
};

function appendSubCrumb(crumbs, parentLabel, parentTo, childLabel) {
  if (childLabel) {
    crumbs.push({ label: parentLabel, to: parentTo }, { label: childLabel });
  } else {
    crumbs.push({ label: parentLabel });
  }
}

function resolveCourseBreadcrumbs(crumbs, pathname, params) {
  if (pathname === '/courses/new' || pathname === '/courses/create') {
    crumbs.push({ label: 'Manajemen Kursus', to: '/courses' }, { label: 'Buat Kursus Baru' });
    return;
  }
  if (pathname.startsWith('/courses/')) {
    crumbs.push({ label: 'Manajemen Kursus', to: '/courses' }, { label: 'Detail Kursus' });
    return;
  }
  appendSubCrumb(crumbs, 'Manajemen Kursus', '/courses', COURSE_CATEGORY_LABELS[params.get('category')]);
}

function resolveActivityBreadcrumbs(crumbs, params) {
  const view = params.get('view');
  if (view === 'users') {
    crumbs.push({ label: 'Log Aktivitas', to: '/activity' }, { label: 'Aktivitas User' });
    return;
  }
  appendSubCrumb(crumbs, 'Log Aktivitas', '/activity', ACTIVITY_TAB_LABELS[params.get('tab')]);
}

function resolveStaticBreadcrumbs(crumbs, pathname, params) {
  switch (pathname) {
    case '/grades':
      appendSubCrumb(crumbs, 'Penilaian & Evaluasi', '/grades', GRADE_STATUS_LABELS[params.get('status')]);
      return true;
    case '/certificates':
      crumbs.push({ label: 'Penilaian & Evaluasi', to: '/grades' }, { label: 'Sertifikat & Penghargaan' });
      return true;
    case '/users':
      appendSubCrumb(crumbs, 'Manajemen Pengguna', '/users', USER_ROLE_LABELS[params.get('role')]);
      return true;
    case '/roles':
      crumbs.push({ label: 'Role & Hak Akses' });
      return true;
    case '/forum':
      crumbs.push({ label: 'Forum Diskusi' });
      return true;
    case '/support-chat':
      crumbs.push({ label: 'Live Chat Bantuan' });
      return true;
    case '/notifications':
      appendSubCrumb(crumbs, 'Notifikasi', '/notifications', NOTIFICATION_FILTER_LABELS[params.get('filter')]);
      return true;
    case '/settings/api':
      crumbs.push({ label: 'Integrasi API' });
      return true;
    case '/settings/backup':
      crumbs.push({ label: 'Backup & Pemulihan Data' });
      return true;
    case '/settings/backup/restore':
      crumbs.push({ label: 'Backup & Pemulihan Data', to: '/settings/backup' }, { label: 'Pemulihan Data' });
      return true;
    case '/enrollments':
      crumbs.push({ label: 'Persetujuan Kursus' });
      return true;
    case '/reviewers':
      crumbs.push({ label: 'Manajemen Pengguna', to: '/users' }, { label: 'Manajemen Reviewer' });
      return true;
    case '/quizzes':
      crumbs.push({ label: 'Manajemen Kursus', to: '/courses' }, { label: 'Manajemen Quiz' });
      return true;
    case '/help':
      crumbs.push({ label: 'Pusat Panduan LMS' });
      return true;
    default:
      return false;
  }
}

// Returns ordered breadcrumb items where only ancestor items carry a `to` link and the last item is current.
export function buildHeaderBreadcrumbs(pathname, search = '', { includeDashboard = true } = {}) {
  if (pathname === '/') {
    return [{ label: 'Dashboard' }];
  }

  const crumbs = includeDashboard ? [{ label: 'Dashboard', to: '/' }] : [];
  const params = new URLSearchParams(search || '');

  if (pathname === '/courses' || pathname.startsWith('/courses/')) {
    resolveCourseBreadcrumbs(crumbs, pathname, params);
    return crumbs;
  }
  if (pathname === '/activity') {
    resolveActivityBreadcrumbs(crumbs, params);
    return crumbs;
  }
  if (!resolveStaticBreadcrumbs(crumbs, pathname, params)) {
    crumbs.push({ label: 'Halaman Tidak Ditemukan' });
  }
  return crumbs;
}
