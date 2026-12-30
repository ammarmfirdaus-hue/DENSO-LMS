import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';
import showAlert from '../utils/alert';
const ProfileModal = lazy(() => import('./ProfileModal'));
import { getInitialTheme, toggleTheme } from '../utils/theme';
import { hasPermission } from '../utils/access-control';
import {
  MENU_GROUPS,
  getChildBadge,
  isMenuLinkActive,
  isParentRouteActive,
  isSubmenuMatch,
} from '../config/menuConfig';
import SidebarNavItem from './sidebar/SidebarNavItem';
import SidebarProfileDropup from './sidebar/SidebarProfileDropup';

// Collapsible, permission-filtered navigation sidebar with badge dismissal, menu search, and profile dropup.
export default function Sidebar({
  user,
  onLogout,
  open,
  onClose,
  collapsed,
  onToggleCollapse,
  onUserUpdated,
  badges = {},
}) {
  const location = useLocation();
  const isAdmin = user?.role === 'admin';
  const [showDropup, setShowDropup] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [isDark, setIsDark] = useState(() => getInitialTheme() === 'dark');
  const [menuSearch, setMenuSearch] = useState('');
  const [dismissedBadges, setDismissedBadges] = useState(() => {
    try {
      const saved = sessionStorage.getItem('dls_dismissed_sidebar_badges');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const dismissBadge = useCallback(
    (badgeKey, value, parentKey = null) => {
      if (!badgeKey) return;
      setDismissedBadges((prev) => {
        const next = { ...prev, [badgeKey]: value ?? true };
        if (parentKey && badges[parentKey]) next[parentKey] = badges[parentKey];
        try {
          sessionStorage.setItem('dls_dismissed_sidebar_badges', JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [badges]
  );

  // Auto-dismiss sidebar badges once the user visits the corresponding route or submenu.
  useEffect(() => {
    MENU_GROUPS.forEach((group) => {
      group.links.forEach((link) => {
        if (isMenuLinkActive(link, location) && badges?.[link.id]) dismissBadge(link.id, badges[link.id]);

        if (link.children?.length) {
          link.children.forEach((child) => {
            if (isSubmenuMatch(child.to, location, link.children)) {
              const childBadge = getChildBadge(link.id, child.to, badges);
              if (childBadge) dismissBadge(`${link.id}_${child.to}`, childBadge, link.id);
            }
          });
        }
      });
    });
  }, [location, badges, dismissBadge]);

  const [openMenus, setOpenMenus] = useState(() => {
    const initial = {};
    MENU_GROUPS.forEach((group) => {
      group.links.forEach((link) => {
        if (link.children?.length && isParentRouteActive(link, location)) initial[link.id] = true;
      });
    });
    return initial;
  });

  const isExpanded = open ? true : !collapsed;
  const asideRef = useRef(null);
  const backdropRef = useRef(null);
  const navRef = useRef(null);
  const shouldAutoScrollRef = useRef(true);

  // Lock background page scroll while the mobile sidebar overlay is open (CSS media-scoped so it never clashes with modalStack).
  useEffect(() => {
    if (!open) return undefined;
    document.documentElement.dataset.sidebarOpen = 'true';
    return () => {
      delete document.documentElement.dataset.sidebarOpen;
    };
  }, [open]);

  // Prevent scroll chaining from sidebar chrome, nav boundaries, and mobile backdrop into main page content.
  useEffect(() => {
    const asideEl = asideRef.current;
    const backdropEl = open ? backdropRef.current : null;

    const findScrollableAncestor = (target, rootEl) => {
      let node = target instanceof Element ? target : null;
      while (node && node !== rootEl) {
        const style = window.getComputedStyle(node);
        const canScrollY =
          (style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1;
        if (canScrollY) return node;
        node = node.parentElement;
      }
      return null;
    };

    const handleAsideWheel = (event) => {
      if (event.ctrlKey || !asideEl) return;
      const scroller = findScrollableAncestor(event.target, asideEl);
      if (!scroller) {
        event.preventDefault();
        return;
      }
      const atTop = event.deltaY < 0 && scroller.scrollTop <= 0;
      const atBottom = event.deltaY > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      if (atTop || atBottom) event.preventDefault();
    };

    const handleAsideTouchMove = (event) => {
      if (!open || !asideEl || event.touches.length > 1) return;
      if (!findScrollableAncestor(event.target, asideEl)) {
        event.preventDefault();
      }
    };

    const blockEvent = (event) => {
      if (event.ctrlKey) return;
      event.preventDefault();
    };

    if (asideEl) {
      asideEl.addEventListener('wheel', handleAsideWheel, { passive: false });
      asideEl.addEventListener('touchmove', handleAsideTouchMove, { passive: false });
    }
    if (backdropEl) {
      backdropEl.addEventListener('wheel', blockEvent, { passive: false });
      backdropEl.addEventListener('touchmove', blockEvent, { passive: false });
    }

    return () => {
      if (asideEl) {
        asideEl.removeEventListener('wheel', handleAsideWheel);
        asideEl.removeEventListener('touchmove', handleAsideTouchMove);
      }
      if (backdropEl) {
        backdropEl.removeEventListener('wheel', blockEvent);
        backdropEl.removeEventListener('touchmove', blockEvent);
      }
    };
  }, [open]);

  useEffect(() => {
    shouldAutoScrollRef.current = true;
  }, [location.pathname, location.search, location.hash, isExpanded]);

  useEffect(() => {
    if (!shouldAutoScrollRef.current) return undefined;
    const rafId = window.requestAnimationFrame(() => {
      const navEl = navRef.current;
      if (!navEl) return;
      const activeEl =
        navEl.querySelector('[data-sidebar-active="true"], [aria-current="page"]') ||
        navEl.querySelector('[data-sidebar-active-parent="true"]');
      if (!activeEl) {
        shouldAutoScrollRef.current = false;
        return;
      }
      if (activeEl.dataset.sidebarActiveParent !== undefined && activeEl.getAttribute('aria-expanded') === 'false')
        return;
      shouldAutoScrollRef.current = false;

      const navRect = navEl.getBoundingClientRect();
      const elRect = activeEl.getBoundingClientRect();
      const padding = 12;
      if (elRect.top < navRect.top + padding || elRect.bottom > navRect.bottom - padding) {
        const targetTop = navEl.scrollTop + (elRect.top - navRect.top) - navEl.clientHeight / 2 + elRect.height / 2;
        navEl.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [location.pathname, location.search, location.hash, isExpanded, openMenus]);

  const locationKey = `${location.pathname}${location.search}${location.hash}`;
  const [lastMenuLocationKey, setLastMenuLocationKey] = useState(locationKey);
  if (lastMenuLocationKey !== locationKey) {
    setLastMenuLocationKey(locationKey);
    setOpenMenus((prev) => {
      let changed = false;
      const next = { ...prev };
      MENU_GROUPS.forEach((group) => {
        group.links.forEach((link) => {
          if (link.children?.length && isParentRouteActive(link, location) && !next[link.id]) {
            next[link.id] = true;
            changed = true;
          }
        });
      });
      return changed ? next : prev;
    });
  }

  useEffect(() => {
    const handleThemeChange = (e) => setIsDark(e.detail.theme === 'dark');
    window.addEventListener('dls_theme_change', handleThemeChange);
    return () => window.removeEventListener('dls_theme_change', handleThemeChange);
  }, []);

  async function handleConfirmLogout() {
    setShowDropup(false);
    const confirmed = await showAlert.confirm({
      title: 'Keluar dari Sistem?',
      text: 'Apakah Anda yakin ingin mengakhiri sesi masuk pada DENSO Learning Management System?',
      confirmText: 'Ya, Keluar',
      cancelText: 'Tetap Masuk',
      danger: true,
      icon: 'question',
    });
    if (confirmed) onLogout?.();
  }

  const query = menuSearch.trim().toLowerCase();
  const isItemAllowed = (item) => {
    if (item.teacherOnly && user?.role !== 'teacher') return false;
    if (item.nonTeacherOnly && user?.role === 'teacher') return false;
    if (item.adminOnly && !isAdmin) return false;
    if (item.adminOrTeacherOnly && !['admin', 'teacher'].includes(String(user?.role || '').toLowerCase())) return false;
    if (item.permission && !hasPermission(user, item.permission)) return false;
    return true;
  };
  const filteredGroups = MENU_GROUPS.map((group) => {
    if (group.adminOnly && !isAdmin) return null;
    const links = group.links
      .filter(isItemAllowed)
      .map((link) => {
        if (!link.children?.length) return !query || link.label.toLowerCase().includes(query) ? link : null;
        const roleChildren = link.children.filter(isItemAllowed);
        if (!query) return { ...link, children: roleChildren };
        const parentMatches = link.label.toLowerCase().includes(query);
        const matchingChildren = roleChildren.filter((child) => child.label.toLowerCase().includes(query));
        if (parentMatches) return { ...link, children: roleChildren };
        if (matchingChildren.length > 0) return { ...link, children: matchingChildren };
        return null;
      })
      .filter(Boolean);
    return links.length === 0 ? null : { ...group, links };
  }).filter(Boolean);

  return (
    <>
      {open && (
        <button
          ref={backdropRef}
          type="button"
          aria-label="Tutup menu"
          data-dls-action-ignore="true"
          className="fixed inset-0 z-30 cursor-pointer touch-none overscroll-contain bg-black/55 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        ref={asideRef}
        id="dlsAdminSidebar"
        data-dls-spin-ignore="true"
        data-mobile-open={open ? 'true' : 'false'}
        onMouseLeave={() => setShowDropup(false)}
        className={`dls-shell-chrome-strong fixed inset-y-0 left-0 z-40 flex flex-col overscroll-contain rounded-none border-r border-white/10 bg-[#0e1218]/95 text-white backdrop-blur-md transition-all duration-200 ease-in-out ${
          open ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 ${isExpanded ? 'w-64' : 'w-16'}`}
      >
        <div
          className={`flex shrink-0 items-center border-b border-white/10 ${isExpanded ? 'h-16 justify-between px-4' : 'min-h-16 flex-col justify-center gap-1.5 px-2 py-2.5'}`}
        >
          <Link to="/" onClick={() => onClose?.()} className="flex min-w-0 items-center gap-2.5">
            <img
              src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo-dark.png`}
              alt="Logo DENSO"
              width="32"
              height="32"
              className={`${isExpanded ? 'size-8' : 'size-7'} shrink-0 object-contain`}
            />
            {isExpanded && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-white">
                  DENSO <span className="text-red-400">LMS</span>
                </p>
                <p className="truncate text-[11px] text-white/60">Pengelola &amp; Pengajar</p>
              </div>
            )}
          </Link>

          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => onToggleCollapse?.()}
            className="hidden size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/75 transition hover:bg-white/10 hover:text-white lg:inline-flex"
            title={collapsed ? 'Perbesar sidebar' : 'Kecilkan sidebar'}
            aria-label={collapsed ? 'Perbesar sidebar' : 'Kecilkan sidebar'}
            aria-expanded={!collapsed}
          >
            <Menu className="size-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClose}
            className="flex size-10 cursor-pointer items-center justify-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white lg:hidden"
            title="Tutup menu"
            aria-label="Tutup menu"
          >
            <X className="size-4" />
          </button>
        </div>

        {isExpanded && (
          <div className="px-4 pt-4 pb-1">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-white/55"
                aria-hidden="true"
              />
              <input
                id="sidebar-menu-search"
                name="sidebar_search"
                type="search"
                aria-label="Cari menu"
                placeholder="Cari menu..."
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                className="dls-shell-input h-9 w-full rounded-md pl-8 pr-7 text-xs outline-none transition placeholder:text-white/50"
              />
              {menuSearch && (
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => setMenuSearch('')}
                  aria-label="Hapus pencarian menu"
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-white/60 hover:text-white"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        <nav
          ref={navRef}
          className="dls-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 pt-4 pb-6"
        >
          {filteredGroups.length === 0 && query ? (
            <div className="px-3 py-6 text-center text-white/60">
              <p className="text-xs">Menu &quot;{menuSearch}&quot; tidak ditemukan</p>
            </div>
          ) : (
            filteredGroups.map((group) => (
              <div key={group.title || 'dashboard'} className="space-y-1">
                {!group.standalone &&
                  (isExpanded ? (
                    <p className="truncate px-3 pb-1 text-xs font-semibold uppercase tracking-[0.05em] text-white/45">
                      {group.title}
                    </p>
                  ) : (
                    <div className="mx-2 my-2 border-t border-white/10" title={group.title} />
                  ))}
                {group.links.map((link) => (
                  <SidebarNavItem
                    key={link.id || link.to}
                    link={link}
                    location={location}
                    isExpanded={isExpanded}
                    query={query}
                    openMenus={openMenus}
                    toggleMenu={(id) => setOpenMenus((prev) => ({ ...prev, [id]: !prev[id] }))}
                    badges={badges}
                    dismissedBadges={dismissedBadges}
                    dismissBadge={dismissBadge}
                    menuSearch={menuSearch}
                    setMenuSearch={setMenuSearch}
                    onClose={onClose}
                  />
                ))}
              </div>
            ))
          )}
        </nav>

        <SidebarProfileDropup
          user={user}
          isExpanded={isExpanded}
          isDark={isDark}
          showDropup={showDropup}
          setShowDropup={setShowDropup}
          onThemeSwitch={() => setIsDark(toggleTheme() === 'dark')}
          onOpenProfile={() => setShowProfileModal(true)}
          onConfirmLogout={handleConfirmLogout}
        />
      </aside>

      {showProfileModal && (
        <Suspense fallback={null}>
          <ProfileModal user={user} onClose={() => setShowProfileModal(false)} onUserUpdated={onUserUpdated} />
        </Suspense>
      )}
    </>
  );
}

Sidebar.propTypes = {
  user: PropTypes.object,
  onLogout: PropTypes.func,
  open: PropTypes.bool,
  onClose: PropTypes.func,
  collapsed: PropTypes.bool,
  onToggleCollapse: PropTypes.func,
  onUserUpdated: PropTypes.func,
  badges: PropTypes.object,
};
