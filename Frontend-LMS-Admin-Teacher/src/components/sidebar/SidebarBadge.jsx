// Renders count or "NEW" pill badges on collapsed icons, top-level items, or submenu entries.
export default function SidebarBadge({ badge, isDismissed, mode = 'inline' }) {
  if (!badge) return null;

  const isNew = badge === 'NEW';
  const isSingleDigit = !isNew && String(badge).length === 1;

  if (mode === 'collapsed') {
    return (
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -top-1.5 -right-2 z-10 inline-flex items-center justify-center rounded-full font-bold leading-none text-white ring-2 ring-[#0e1218] shadow-xs select-none tabular-nums transition-all duration-300 ease-out ${
          isDismissed ? 'scale-0 opacity-0 pointer-events-none' : 'scale-100 opacity-100'
        } ${
          isNew
            ? 'h-4 min-w-[20px] px-1 text-[8px] font-black uppercase tracking-wider bg-blue-600'
            : isSingleDigit
              ? 'size-4 text-[9px] bg-[#DC2626]'
              : 'h-4 min-w-[18px] px-1 text-[9px] bg-[#DC2626]'
        }`}
      >
        <span className="flex items-center justify-center text-center leading-none">{badge}</span>
      </span>
    );
  }

  if (mode === 'submenu') {
    return (
      <span
        aria-hidden="true"
        className={`ml-auto inline-flex items-center justify-center rounded-full font-bold leading-none text-white shadow-xs select-none tabular-nums transition-all duration-300 ease-out ${
          isDismissed ? 'scale-75 opacity-0 max-w-0 overflow-hidden pointer-events-none' : 'scale-100 opacity-100 max-w-16'
        } ${
          isNew
            ? 'h-4.5 min-w-[22px] px-1.5 text-[8.5px] font-black uppercase tracking-wider bg-blue-600 ring-1 ring-white/20'
            : isSingleDigit
              ? 'size-4.5 text-[9.5px] bg-[#DC2626] ring-1 ring-white/20'
              : 'h-4.5 min-w-[19px] px-1.5 text-[9.5px] bg-[#DC2626] ring-1 ring-white/20'
        }`}
      >
        <span className="flex items-center justify-center text-center leading-none">{badge}</span>
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-full font-bold leading-none text-white shadow-xs select-none tabular-nums transition-all duration-300 ease-out ${
        isDismissed ? 'scale-75 opacity-0 max-w-0 overflow-hidden pointer-events-none' : 'scale-100 opacity-100 max-w-16'
      } ${
        isNew
          ? 'h-5 min-w-[26px] px-1.5 text-[9px] font-black uppercase tracking-wider bg-blue-600 ring-1 ring-white/20'
          : isSingleDigit
            ? 'size-5 text-[10.5px] bg-[#DC2626] ring-1 ring-white/20'
            : 'h-5 min-w-[20px] px-1.5 text-[10.5px] bg-[#DC2626] ring-1 ring-white/20'
      }`}
    >
      <span className="flex items-center justify-center text-center leading-none">{badge}</span>
    </span>
  );
}

