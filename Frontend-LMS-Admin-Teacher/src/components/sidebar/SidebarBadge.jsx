import PropTypes from 'prop-types';

const MODE_META = {
  collapsed: {
    base: 'pointer-events-none absolute -top-1.5 -right-2 z-10 ring-2 ring-[#0e1218]',
    dismissed: 'scale-0 opacity-0 pointer-events-none',
    newPill: 'h-4 min-w-[20px] px-1 text-[8px] font-black uppercase tracking-wider bg-blue-600',
    single: 'size-4 text-[9px] bg-[#DC2626]',
    multi: 'h-4 min-w-[18px] px-1 text-[9px] bg-[#DC2626]',
  },
  submenu: {
    base: 'ml-auto max-w-16',
    dismissed: 'scale-75 opacity-0 max-w-0 overflow-hidden pointer-events-none',
    newPill:
      'h-4.5 min-w-[22px] px-1.5 text-[8.5px] font-black uppercase tracking-wider bg-blue-600 ring-1 ring-white/20',
    single: 'size-4.5 text-[9.5px] bg-[#DC2626] ring-1 ring-white/20',
    multi: 'h-4.5 min-w-[19px] px-1.5 text-[9.5px] bg-[#DC2626] ring-1 ring-white/20',
  },
  inline: {
    base: 'max-w-16',
    dismissed: 'scale-75 opacity-0 max-w-0 overflow-hidden pointer-events-none',
    newPill: 'h-5 min-w-[26px] px-1.5 text-[9px] font-black uppercase tracking-wider bg-blue-600 ring-1 ring-white/20',
    single: 'size-5 text-[10.5px] bg-[#DC2626] ring-1 ring-white/20',
    multi: 'h-5 min-w-[20px] px-1.5 text-[10.5px] bg-[#DC2626] ring-1 ring-white/20',
  },
};

function resolveBadgeSizeClass(meta, isNew, isSingleDigit) {
  if (isNew) return meta.newPill;
  return isSingleDigit ? meta.single : meta.multi;
}

// Renders count or "NEW" pill badges on collapsed icons, top-level items, or submenu entries.
export default function SidebarBadge({ badge, isDismissed, mode = 'inline' }) {
  if (!badge) return null;

  const isNew = badge === 'NEW';
  const isSingleDigit = !isNew && String(badge).length === 1;
  const meta = MODE_META[mode] || MODE_META.inline;
  const stateClass = isDismissed ? meta.dismissed : 'scale-100 opacity-100';
  const sizeClass = resolveBadgeSizeClass(meta, isNew, isSingleDigit);

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-full font-bold leading-none text-white shadow-xs select-none tabular-nums transition-all duration-300 ease-out ${meta.base} ${stateClass} ${sizeClass}`}
    >
      <span className="flex items-center justify-center text-center leading-none">{badge}</span>
    </span>
  );
}

SidebarBadge.propTypes = {
  badge: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  isDismissed: PropTypes.bool,
  mode: PropTypes.oneOf(['inline', 'collapsed', 'submenu']),
};
