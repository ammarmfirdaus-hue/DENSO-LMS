import PropTypes from 'prop-types';
import { Link, NavLink } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import SidebarBadge from './SidebarBadge';
import { getChildBadge, isMenuLinkActive, isParentRouteActive, isSubmenuMatch } from '../../config/menuConfig';

function resolveCollapsedItemTitle(label, badge, isDismissed, isExpanded) {
  if (isExpanded) return undefined;
  return badge && !isDismissed ? `${label} (${badge})` : label;
}

function SidebarSubmenuChildren({
  link,
  location,
  badges,
  dismissedBadges,
  dismissBadge,
  menuSearch,
  setMenuSearch,
  onClose,
  badge,
}) {
  return (
    <div className="ml-[19px] mt-1 space-y-0.5 border-l border-white/15 pl-3">
      {link.children.map((child) => {
        const childActive = isSubmenuMatch(child.to, location, link.children);
        const childBadge = getChildBadge(link.id, child.to, badges);
        const childBadgeKey = `${link.id}_${child.to}`;
        const isChildDismissed = Boolean(
          childActive ||
          isParentRouteActive(link, location) ||
          (childBadge &&
            dismissedBadges[childBadgeKey] !== undefined &&
            dismissedBadges[childBadgeKey] === childBadge) ||
          (badge && dismissedBadges[link.id] !== undefined && dismissedBadges[link.id] === badge)
        );
        return (
          <Link
            key={child.to}
            to={child.to}
            data-sidebar-active={childActive ? 'true' : undefined}
            onClick={() => {
              if (menuSearch) setMenuSearch('');
              if (childBadge) dismissBadge(childBadgeKey, childBadge, link.id);
              onClose?.();
            }}
            className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] transition-colors ${
              childActive
                ? 'bg-primary font-semibold text-white shadow-xs'
                : 'font-medium text-white/65 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span
              className={`size-1.5 shrink-0 rounded-full ${childActive ? 'bg-white' : 'bg-white/35'}`}
              aria-hidden="true"
            />
            <span className="truncate flex-1">{child.label}</span>
            <SidebarBadge badge={childBadge} isDismissed={isChildDismissed} mode="submenu" />
          </Link>
        );
      })}
    </div>
  );
}

SidebarSubmenuChildren.propTypes = {
  link: PropTypes.object.isRequired,
  location: PropTypes.object.isRequired,
  badges: PropTypes.object,
  dismissedBadges: PropTypes.object,
  dismissBadge: PropTypes.func,
  menuSearch: PropTypes.string,
  setMenuSearch: PropTypes.func,
  onClose: PropTypes.func,
  badge: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};

// Renders either a leaf navigation link or an accordion group with nested submenu entries.
export default function SidebarNavItem({
  link,
  location,
  isExpanded,
  query,
  openMenus,
  toggleMenu,
  badges,
  dismissedBadges,
  dismissBadge,
  menuSearch,
  setMenuSearch,
  onClose,
}) {
  const Icon = link.Icon;
  const badge = badges?.[link.id];
  const isCurrentRouteActive = isMenuLinkActive(link, location);
  const isDismissed = Boolean(
    isCurrentRouteActive || (badge && dismissedBadges[link.id] !== undefined && dismissedBadges[link.id] === badge)
  );

  if (!link.children?.length) {
    return (
      <NavLink
        to={link.to}
        end={link.to === '/'}
        onClick={() => {
          if (menuSearch) setMenuSearch('');
          if (badge) dismissBadge(link.id, badge);
          onClose?.();
        }}
        title={resolveCollapsedItemTitle(link.label, badge, isDismissed, isExpanded)}
        className={({ isActive }) =>
          `flex items-center rounded-md text-[13px] font-semibold transition-colors ${
            isExpanded ? 'gap-3 px-3 py-2' : 'justify-center px-0 py-2'
          } ${isActive ? 'bg-primary text-white shadow-xs' : 'text-white/70 hover:bg-white/10 hover:text-white'}`
        }
      >
        <span className="relative flex items-center justify-center">
          <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          {!isExpanded && <SidebarBadge badge={badge} isDismissed={isDismissed} mode="collapsed" />}
        </span>
        {isExpanded && (
          <div className="flex flex-1 items-center justify-between min-w-0">
            <span className="truncate">{link.label}</span>
            <SidebarBadge badge={badge} isDismissed={isDismissed} mode="inline" />
          </div>
        )}
      </NavLink>
    );
  }

  const parentActive = isParentRouteActive(link, location);
  const submenuOpen = Boolean(query) || Boolean(openMenus[link.id]);

  if (!isExpanded) {
    return (
      <Link
        to={link.baseTo}
        onClick={() => {
          if (badge) dismissBadge(link.id, badge);
          onClose?.();
        }}
        title={resolveCollapsedItemTitle(link.label, badge, isDismissed, false)}
        data-sidebar-active={parentActive ? 'true' : undefined}
        className={`flex items-center justify-center rounded-md px-0 py-2 text-[13px] font-semibold transition-colors ${
          parentActive ? 'bg-primary text-white shadow-xs' : 'text-white/70 hover:bg-white/10 hover:text-white'
        }`}
      >
        <span className="relative flex items-center justify-center">
          <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          <SidebarBadge badge={badge} isDismissed={isDismissed} mode="collapsed" />
        </span>
      </Link>
    );
  }

  return (
    <div className="space-y-0.5">
      <button
        type="button"
        data-dls-action-ignore="true"
        data-sidebar-active-parent={parentActive ? 'true' : undefined}
        aria-expanded={submenuOpen}
        onClick={() => toggleMenu(link.id)}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-[13px] font-semibold transition-colors ${
          parentActive ? 'bg-white/12 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'
        }`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Icon className={`h-[18px] w-[18px] shrink-0 ${parentActive ? 'text-red-400' : ''}`} aria-hidden="true" />
          <span className="truncate">{link.label}</span>
        </span>
        <div className="flex items-center gap-2">
          <SidebarBadge badge={badge} isDismissed={isDismissed} mode="inline" />
          <ChevronDown
            className={`size-4 shrink-0 text-white/55 transition-transform duration-150 ${submenuOpen ? 'rotate-180 text-white' : ''}`}
            aria-hidden="true"
          />
        </div>
      </button>

      {submenuOpen && (
        <SidebarSubmenuChildren
          link={link}
          location={location}
          badges={badges}
          dismissedBadges={dismissedBadges}
          dismissBadge={dismissBadge}
          menuSearch={menuSearch}
          setMenuSearch={setMenuSearch}
          onClose={onClose}
          badge={badge}
        />
      )}
    </div>
  );
}

SidebarNavItem.propTypes = {
  link: PropTypes.object.isRequired,
  location: PropTypes.object.isRequired,
  isExpanded: PropTypes.bool,
  query: PropTypes.string,
  openMenus: PropTypes.object,
  toggleMenu: PropTypes.func,
  badges: PropTypes.object,
  dismissedBadges: PropTypes.object,
  dismissBadge: PropTypes.func,
  menuSearch: PropTypes.string,
  setMenuSearch: PropTypes.func,
  onClose: PropTypes.func,
};
