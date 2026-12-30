import { useEffect, useId, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { RotateCcw, Search, X } from 'lucide-react';
import SearchableSelect from './SearchableSelect';

// Reusable search, filter dropdown, and reset bar with keyboard-navigable table/list suggestions.
export default function ListFilterBar({
  search = '',
  onSearch,
  placeholder = 'Cari data...',
  filter,
  onFilter,
  options = [],
  label = 'Semua kategori',
  suggestions,
  hasActiveFilters,
  onReset,
}) {
  const uid = useId();
  const searchInputId = `${uid}-search`;
  const filterSelectId = `${uid}-filter`;
  const wrapRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [autoItems, setAutoItems] = useState([]);
  const [activeIdx, setActiveIdx] = useState(-1);

  const collectAutoItems = () => {
    if (Array.isArray(suggestions)) return;
    const scope = wrapRef.current?.closest('section, main') || document.querySelector('main');
    if (!scope) return;
    const seen = new Set();
    const collected = [];
    const nodes = scope.querySelectorAll('table tbody tr td:first-child, table tbody tr td:nth-child(2), h2, h3');
    for (const el of nodes) {
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt || txt.length < 2 || txt.length > 90) continue;
      const key = txt.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      collected.push(txt);
      if (collected.length >= 40) break;
    }
    setAutoItems(collected);
  };

  const filteredSuggestions = useMemo(() => {
    const q = String(search || '')
      .trim()
      .toLowerCase();
    if (!q) return [];
    const pool = Array.isArray(suggestions) ? suggestions : autoItems;
    return pool.filter((item) => String(item).toLowerCase().includes(q)).slice(0, 6);
  }, [suggestions, autoItems, search]);

  useEffect(() => {
    const handleOutside = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      if (open) {
        setOpen(false);
        return;
      }
      if (search) {
        event.preventDefault();
        onSearch?.('');
        return;
      }
    }
    if (!open || !filteredSuggestions.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIdx((i) => (i + 1) % filteredSuggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIdx((i) => (i - 1 + filteredSuggestions.length) % filteredSuggestions.length);
    } else if (event.key === 'Enter' && activeIdx >= 0 && filteredSuggestions[activeIdx]) {
      event.preventDefault();
      onSearch?.(filteredSuggestions[activeIdx]);
      setOpen(false);
    }
  };

  const defaultFilterVal = options[0]?.value ?? 'all';
  const showResetBtn =
    Boolean(onReset) &&
    (Boolean(hasActiveFilters) ||
      Boolean(search) ||
      (options.length > 0 && filter != null && filter !== defaultFilterVal));
  let gridColsClass = 'grid-cols-1';
  if (options.length > 0 && showResetBtn) {
    gridColsClass = 'sm:grid-cols-[minmax(0,1fr)_220px_auto]';
  } else if (options.length > 0) {
    gridColsClass = 'sm:grid-cols-[minmax(0,1fr)_220px]';
  } else if (showResetBtn) {
    gridColsClass = 'sm:grid-cols-[minmax(0,1fr)_auto]';
  }

  return (
    <div role="search" aria-label="Pencarian dan filter daftar data" className={`mb-4 grid gap-3 ${gridColsClass}`}>
      <div className="relative block" ref={wrapRef}>
        <label htmlFor={searchInputId} className="sr-only">
          {placeholder}
        </label>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
        />
        <input
          id={searchInputId}
          type="search"
          data-has-suggestions="true"
          autoComplete="off"
          value={search}
          onFocus={() => {
            collectAutoItems();
            if (String(search || '').trim()) {
              setOpen(true);
              setActiveIdx(-1);
            }
          }}
          onChange={(event) => {
            onSearch?.(event.target.value);
            setOpen(Boolean(event.target.value.trim()));
            setActiveIdx(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="h-10 w-full rounded-xl border border-outline bg-white pl-9 pr-11 sm:pr-9 text-sm text-on-surface outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
        />
        {Boolean(search) && (
          <button
            type="button"
            data-dls-action-ignore="true"
            data-dls-spin-ignore="true"
            onClick={() => {
              onSearch?.('');
              setOpen(false);
            }}
            aria-label="Hapus kata kunci pencarian"
            title="Bersihkan"
            className="absolute right-1 top-1/2 grid size-9 sm:right-2 sm:size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-muted transition hover:bg-surface-low hover:text-on-surface dark:hover:bg-[#242424]"
          >
            <X className="size-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          </button>
        )}

        {open && filteredSuggestions.length > 0 && (
          <div
            role="listbox"
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 max-h-60 overflow-y-auto rounded-xl border border-outline bg-white p-1.5 shadow-xl dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
          >
            {filteredSuggestions.map((item, idx) => (
              <button
                key={String(item)}
                type="button"
                role="option"
                aria-selected={idx === activeIdx}
                onMouseDown={(event) => {
                  event.preventDefault();
                  onSearch?.(String(item));
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
                  idx === activeIdx
                    ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                    : 'text-slate-700 hover:bg-red-50 hover:text-red-700 dark:text-[#dedede] dark:hover:bg-red-950/40'
                }`}
              >
                <span className="size-1.5 shrink-0 rounded-full bg-red-500" />
                <span className="truncate">{item}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {options.length > 0 && (
        <div>
          <label htmlFor={filterSelectId} className="sr-only">
            {label}
          </label>
          <SearchableSelect
            id={filterSelectId}
            value={filter}
            onChange={(event) => onFilter?.(event.target.value)}
            options={options}
            title={label}
            placeholder={label}
            clearable={false}
            aria-label={label}
            className="h-10 w-full cursor-pointer rounded-xl border border-outline bg-white px-3 text-sm font-medium text-on-surface outline-none transition focus:border-red-600 focus:ring-2 focus:ring-red-500/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
          />
        </div>
      )}

      {showResetBtn && (
        <button
          type="button"
          data-dls-action-ignore="true"
          onClick={onReset}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline bg-white px-3.5 text-xs font-semibold text-on-surface-variant transition hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8] dark:hover:border-red-800 dark:hover:bg-red-950/30 dark:hover:text-red-400"
          title="Reset pencarian dan filter"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>
      )}
    </div>
  );
}

ListFilterBar.propTypes = {
  search: PropTypes.string,
  onSearch: PropTypes.func,
  placeholder: PropTypes.string,
  filter: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onFilter: PropTypes.func,
  options: PropTypes.array,
  label: PropTypes.string,
  suggestions: PropTypes.array,
  hasActiveFilters: PropTypes.bool,
  onReset: PropTypes.func,
};
