import {
  LayoutGrid,
  BookOpen,
  HelpCircle,
  Award,
  KeyRound,
  Users,
  Sliders,
  Archive,
  Activity,
  MessagesSquare,
} from 'lucide-react';

export const MENU_GROUPS = [
  {
    title: '',
    standalone: true,
    links: [
      { id: 'dashboard', to: '/', Icon: LayoutGrid, label: 'Dashboard', permission: 'dashboard.view' },
    ],
  },
  {
    title: 'Pembelajaran & Akademik',
    links: [
      {
        id: 'courses',
        baseTo: '/courses',
        Icon: BookOpen,
        label: 'Manajemen Course',
        permission: 'courses.view',
        children: [
          { to: '/courses#courses-list', label: 'Semua Course' },
          { to: '/courses?category=Wajib#courses-list', label: 'Mandatory (My Course)' },
          { to: '/courses?category=Opsional#courses-list', label: 'Opsional (Catalog)' },
        ],
      },
      {
        id: 'grades',
        baseTo: '/grades',
        Icon: Award,
        label: 'Penilaian & Evaluasi',
        permission: 'grades.view',
        children: [
          { to: '/grades#grades-list', label: 'Rekap Semua Nilai' },
          { to: '/grades?status=completed#grades-list', label: 'Course Selesai' },
          { to: '/grades?status=active#grades-list', label: 'Sedang Berjalan' },
          { to: '/certificates', label: 'Sertifikat & Penghargaan', adminOrTeacherOnly: true },
        ],
      },
    ],
  },
  {
    title: 'Pengguna & Akses',
    links: [
      {
        id: 'users',
        baseTo: '/users',
        Icon: Users,
        label: 'Manajemen Pengguna',
        permission: ['users.view', 'users.manage', 'reviewers.view', 'reviewers.manage'],
        children: [
          { to: '/users#users-list', label: 'Semua Pengguna' },
          { to: '/users?role=reviewer#users-list', label: 'Reviewer (HRD)' },
          { to: '/users?role=student#users-list', label: 'Daftar Student' },
          { to: '/users?role=teacher#users-list', label: 'Daftar Teacher', permission: 'users.view' },
          { to: '/users?role=admin#users-list', label: 'Daftar Admin', permission: 'users.view' },
        ],
      },
      { id: 'roles', to: '/roles', Icon: KeyRound, label: 'Role & Hak Akses', permission: 'roles.manage' },
    ],
  },
  {
    title: 'Komunikasi & Bantuan',
    links: [
      { id: 'forum', to: '/forum', Icon: MessagesSquare, label: 'Forum Diskusi', permission: 'forum.view' },
      { id: 'support-chat', to: '/support-chat', Icon: HelpCircle, label: 'Live Chat Bantuan', adminOnly: true },
    ],
  },
  {
    title: 'Sistem & Pemeliharaan',
    links: [
      {
        id: 'activity',
        baseTo: '/activity',
        Icon: Activity,
        label: 'Log Aktivitas',
        permission: 'activity.view',
        children: [
          { to: '/activity#activity-list', label: 'Semua Log Aktivitas' },
          { to: '/activity?tab=jobs#activity-list', label: 'Log Antrean & Job' },
          { to: '/activity?tab=failed#activity-list', label: 'Kendala / Gagal' },
        ],
      },
      { id: 'settings-api', to: '/settings/api', Icon: Sliders, label: 'Integrasi API', permission: 'settings.api' },
      {
        id: 'settings-backup',
        baseTo: '/settings/backup',
        Icon: Archive,
        label: 'Backup & Pemulihan Data',
        permission: 'settings.api',
        children: [
          { to: '/settings/backup', label: 'Backup Data', end: true },
          { to: '/settings/backup/restore', label: 'Pemulihan Data' },
        ],
      },
    ],
  },
];

// Matches a submenu link against the current route while avoiding double-highlighting less specific siblings
// and keeping action-hash links (e.g. #create-user) isolated from default list views.
export function isSubmenuMatch(targetTo, location, allSiblings = []) {
  const [pathAndSearch, targetHash = ''] = targetTo.split('#');
  const [targetPath, targetSearch = ''] = pathAndSearch.split('?');

  const pathMatches =
    targetPath === '/'
      ? location.pathname === '/'
      : location.pathname === targetPath || location.pathname.startsWith(`${targetPath}/`);
  if (!pathMatches) return false;

  const hasMoreSpecificSiblingPath = allSiblings.some((sibling) => {
    const [sibPathAndSearch] = sibling.to.split('#');
    const [sibPath] = sibPathAndSearch.split('?');
    if (!sibPath || sibPath === targetPath || sibPath.length <= targetPath.length) return false;
    return location.pathname === sibPath || location.pathname.startsWith(`${sibPath}/`);
  });
  if (hasMoreSpecificSiblingPath) return false;

  const currentParams = new URLSearchParams(location.search);
  const currentHash = (location.hash || '').replace(/^#/, '');

  if (targetSearch) {
    const targetParams = new URLSearchParams(targetSearch);
    for (const [key, value] of targetParams.entries()) {
      if (currentParams.get(key) !== value) return false;
    }
    if (targetHash && currentHash && targetHash !== currentHash) return false;
    return true;
  }

  if (location.search && !targetSearch) {
    const hasMatchingSiblingWithQuery = allSiblings.some((sibling) => {
      const [sibPathAndSearch] = sibling.to.split('#');
      const [, sibSearch = ''] = sibPathAndSearch.split('?');
      if (!sibSearch) return false;
      const sibParams = new URLSearchParams(sibSearch);
      for (const [k, v] of sibParams.entries()) {
        if (currentParams.get(k) !== v) return false;
      }
      return true;
    });
    if (hasMatchingSiblingWithQuery) return false;
  }

  const isActionItem = [
    'create-course',
    'add-user',
    'submit-material',
    'new-thread',
    'send-notification',
    'create-reviewer',
    'recommend-student',
  ].includes(targetHash);

  if (isActionItem) return currentHash === targetHash;

  if (currentHash && allSiblings.some((s) => s.to.endsWith(`#${currentHash}`))) {
    return targetHash === currentHash;
  }

  return !location.search;
}

export function isParentRouteActive(item, location) {
  const base = item.baseTo || item.to;
  const baseActive = base
    ? base === '/'
      ? location.pathname === '/'
      : location.pathname === base || location.pathname.startsWith(`${base}/`)
    : false;
  if (baseActive) return true;
  if (Array.isArray(item.children) && item.children.length > 0) {
    return item.children.some((child) => isSubmenuMatch(child.to, location, item.children));
  }
  return false;
}

export function getChildBadge(linkId, childTo, badges) {
  if (!badges) return null;
  if (linkId === 'materials' && childTo.includes('status=pending_admin') && badges.materials) return badges.materials;
  if (linkId === 'enrollments' && childTo.includes('status=pending') && badges.enrollments) return badges.enrollments;
  if (linkId === 'notifications' && childTo.includes('filter=unread') && badges.notifications) return badges.notifications;
  return null;
}

