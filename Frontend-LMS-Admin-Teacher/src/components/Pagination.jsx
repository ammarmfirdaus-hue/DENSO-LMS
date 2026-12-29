import { useEffect, useId, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { useLang } from '../utils/i18n';

const DEFAULT_PAGE_SIZES = [25, 50, 100, 200];

// Client-side pagination hook that resets on dataset changes and pulses briefly on page/size changes.
export function usePagination(items, initialPageSize = 25) {
  const [page, setPage] = useState(1);
  const [prevItems, setPrevItems] = useState(items);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [listLoading, setListLoading] = useState(false);
  const pulseTimerRef = useRef(null);

  if (prevItems !== items) {
    setPrevItems(items);
    setPage(1);
  }

  useEffect(() => () => {
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
  }, []);

  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pageCount);

  const pulseListLoading = () => {
    if (total <= 0) return;
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    setListLoading(true);
    pulseTimerRef.current = setTimeout(() => {
      pulseTimerRef.current = null;
      setListLoading(false);
    }, 110);
  };

  return {
    page: currentPage,
    setPage: (value) => {
      setPage(value);
      pulseListLoading();
    },
    pageSize,
    setPageSize: (value) => {
      setPageSize(Number(value));
      setPage(1);
      pulseListLoading();
    },
    total,
    pageCount,
    listLoading,
    pagedItems: items.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  };
}

// Builds a compact page-number sequence with ellipsis markers for large page counts.
function getPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, 'ellipsis-end', total];
  }
  if (current >= total - 3) {
    return [1, 'ellipsis-start', total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, 'ellipsis-start', current - 1, current, current + 1, 'ellipsis-end', total];
}

// Responsive pagination bar with page-size selector, direct page jump form, and numeric controls.
export default function Pagination({
  page,
  pageSize,
  total,
  pageCount,
  onPageChange,
  onPageSizeChange,
  pageSizes = DEFAULT_PAGE_SIZES,
  position = 'bottom'
}) {
  const { locale } = useLang();
  const jumpInputId = useId();
  const [jumpState, setJumpState] = useState({ page, value: String(page) });
  if (jumpState.page !== page) {
    setJumpState({ page, value: String(page) });
  }
  const jumpPage = jumpState.value;
  const setJumpPage = (value) => setJumpState({ page, value });

  if (total <= 0) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const pages = getPageNumbers(page, pageCount);

  const handleJumpSubmit = (e) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpPage, 10);
    if (!Number.isNaN(parsed)) {
      const target = Math.max(1, Math.min(pageCount, parsed));
      setJumpPage(String(target));
      if (target !== page) {
        onPageChange?.(target);
      }
    } else {
      setJumpPage(String(page));
    }
  };

  return (
    <nav
      aria-label={position === 'top' ? 'Navigasi halaman data (atas)' : 'Navigasi halaman data'}
      className={`flex flex-col items-center gap-3 ${position === 'top' ? 'border-b' : 'border-t'} border-outline/60 bg-surface-lowest/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/50`}
    >
      {/* Sisi Kiri: Informasi Data & Baris Per Halaman */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center text-xs text-muted sm:justify-start sm:text-left">
        <span aria-live="polite" className="select-none">
          Menampilkan <strong className="font-semibold text-on-surface">{start}–{end}</strong> dari{' '}
          <strong className="font-semibold text-on-surface">{total}</strong> data
        </span>

        <label className="flex items-center gap-1.5 select-none">
          <span>Tampilkan:</span>
          <select
            aria-label="Pilih jumlah data per halaman"
            value={pageSize}
            onChange={event => onPageSizeChange?.(Number(event.target.value))}
            className="h-7 cursor-pointer rounded-lg border border-outline bg-white px-2 text-xs font-semibold text-on-surface outline-none transition focus:border-primary dark:bg-[#242424] dark:border-[#3f3f3f] dark:text-[#dedede]"
          >
            {pageSizes.map(size => (
              <option key={size} value={size}>
                {size} / {locale === 'en' ? 'page' : 'hal'}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Sisi Kanan: Lompat Halaman & Tombol Navigasi Angka */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 sm:justify-end">
        {/* Form Cari/Lompat Nomor Halaman yang Terapit Rapi */}
        {pageCount > 1 && (
          <form onSubmit={handleJumpSubmit} className="flex items-center gap-1.5 text-xs text-muted">
            <span className="whitespace-nowrap font-medium text-on-surface-variant select-none">
              Ke hal:
            </span>
            <div className="flex items-center rounded-lg border border-outline bg-white p-0.5 transition focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 dark:border-[#3f3f3f] dark:bg-[#242424]">
              <input
                id={jumpInputId}
                type="number"
                min={1}
                max={pageCount}
                value={jumpPage}
                onChange={(e) => setJumpPage(e.target.value)}
                onBlur={() => {
                  if (!jumpPage || Number.isNaN(Number.parseInt(jumpPage, 10))) {
                    setJumpPage(String(page));
                  }
                }}
                placeholder={String(page)}
                title={`Ketik nomor halaman (1 - ${pageCount}) lalu tekan Enter`}
                aria-label="Cari nomor halaman"
                className="h-6 w-11 bg-transparent px-1 text-center text-xs font-semibold text-on-surface outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="pr-1 text-[11px] font-medium text-muted select-none">/ {pageCount}</span>
              <button
                type="submit"
                data-dls-action-ignore="true"
                data-dls-spin-ignore="true"
                className="h-6 cursor-pointer rounded-md bg-surface-low px-2 text-[11px] font-semibold text-on-surface-variant transition hover:bg-primary hover:text-white active:scale-95 dark:bg-slate-700 dark:text-[#dedede] dark:hover:bg-primary dark:hover:text-white"
                title="Buka halaman yang dicari"
              >
                Tuju
              </button>
            </div>
          </form>
        )}

        {/* Tombol Nomor & Panah Navigasi */}
        <fieldset className="m-0 border-0 p-0 flex items-center gap-1" aria-label="Pilih nomor halaman">
          {/* Halaman Pertama (<<) */}
          <button
            type="button"
            data-dls-action-ignore="true"
            aria-label="Halaman pertama"
            disabled={page <= 1}
            onClick={() => onPageChange?.(1)}
            className="grid size-10 sm:size-8 cursor-pointer place-items-center rounded-lg border border-outline/70 bg-white text-on-surface-variant transition hover:border-primary/50 hover:bg-surface-low hover:text-on-surface disabled:pointer-events-none disabled:opacity-35 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8] dark:hover:bg-[#2e2e2e]"
            title="Halaman pertama (awal)"
          >
            <ChevronsLeft className="size-3.5" aria-hidden="true" />
          </button>

          {/* Halaman Sebelumnya (<) */}
          <button
            type="button"
            data-dls-action-ignore="true"
            aria-label="Halaman sebelumnya"
            disabled={page <= 1}
            onClick={() => onPageChange?.(page - 1)}
            className="grid size-10 sm:size-8 cursor-pointer place-items-center rounded-lg border border-outline/70 bg-white text-on-surface-variant transition hover:border-primary/50 hover:bg-surface-low hover:text-on-surface disabled:pointer-events-none disabled:opacity-35 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8] dark:hover:bg-[#2e2e2e]"
            title="Halaman sebelumnya"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
          </button>

          {/* Deretan Nomor Halaman */}
          {pages.map((value) => {
            if (value === 'ellipsis-start' || value === 'ellipsis-end') {
              return (
                <span
                  key={value}
                  className="grid size-8 select-none place-items-center text-xs font-semibold text-muted"
                  aria-hidden="true"
                >
                  …
                </span>
              );
            }

            const isActive = value === page;
            return (
              <button
                key={value}
                type="button"
                data-dls-action-ignore="true"
                aria-current={isActive ? 'page' : undefined}
                aria-label={`Halaman ${value}`}
                onClick={() => onPageChange?.(value)}
                className={`h-10 min-w-10 sm:h-8 sm:min-w-8 cursor-pointer rounded-lg border px-2 text-xs font-semibold transition ${
                  isActive
                    ? 'border-primary bg-primary text-white shadow-xs font-bold'
                    : 'border-outline/70 bg-white text-on-surface-variant hover:border-primary/50 hover:bg-surface-low hover:text-on-surface dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8] dark:hover:bg-[#2e2e2e]'
                }`}
              >
                {value}
              </button>
            );
          })}

          {/* Halaman Berikutnya (>) */}
          <button
            type="button"
            data-dls-action-ignore="true"
            aria-label="Halaman berikutnya"
            disabled={page >= pageCount}
            onClick={() => onPageChange?.(page + 1)}
            className="grid size-10 sm:size-8 cursor-pointer place-items-center rounded-lg border border-outline/70 bg-white text-on-surface-variant transition hover:border-primary/50 hover:bg-surface-low hover:text-on-surface disabled:pointer-events-none disabled:opacity-35 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8] dark:hover:bg-[#2e2e2e]"
            title="Halaman berikutnya"
          >
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </button>

          {/* Halaman Terakhir (>>) */}
          <button
            type="button"
            data-dls-action-ignore="true"
            aria-label="Halaman terakhir"
            disabled={page >= pageCount}
            onClick={() => onPageChange?.(pageCount)}
            className="grid size-10 sm:size-8 cursor-pointer place-items-center rounded-lg border border-outline/70 bg-white text-on-surface-variant transition hover:border-primary/50 hover:bg-surface-low hover:text-on-surface disabled:pointer-events-none disabled:opacity-35 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8] dark:hover:bg-[#2e2e2e]"
            title="Halaman terakhir (akhir)"
          >
            <ChevronsRight className="size-3.5" aria-hidden="true" />
          </button>
        </fieldset>
      </div>
    </nav>
  );
}

Pagination.propTypes = {
  page: PropTypes.number.isRequired,
  pageSize: PropTypes.number.isRequired,
  total: PropTypes.number.isRequired,
  pageCount: PropTypes.number.isRequired,
  onPageChange: PropTypes.func,
  onPageSizeChange: PropTypes.func,
  pageSizes: PropTypes.arrayOf(PropTypes.number),
  position: PropTypes.oneOf(['top', 'bottom']),
};
