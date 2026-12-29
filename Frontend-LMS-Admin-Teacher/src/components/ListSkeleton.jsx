import React from 'react';
import PropTypes from 'prop-types';

// Static list/card loading placeholder (no pulse/shimmer to keep CPU/GPU overhead low).
export default function ListSkeleton({ variant = 'rows', count = 6, className = '' }) {
  const skeletonKeys = Array.from({ length: count }, (_, n) => `skeleton-item-${n + 1}`);
  if (variant === 'cards') {
    return (
      <div
        aria-busy="true"
        aria-label="Memuat daftar..."
        className={`grid gap-5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 ${className}`}
      >
        {skeletonKeys.map((itemKey) => (
          <div
            key={itemKey}
            className="overflow-hidden rounded-xl border border-outline/40 bg-surface-elevated dark:border-[#2e2e2e] dark:bg-[#1a1a1a]"
          >
            <div className="aspect-video w-full bg-slate-200/80 dark:bg-[#242424]/80" />
            <div className="space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="h-5 w-24 rounded bg-slate-200/80 dark:bg-[#242424]/80" />
                <div className="h-5 w-20 rounded-full bg-slate-200/80 dark:bg-[#242424]/80" />
              </div>
              <div className="h-4 w-5/6 rounded bg-slate-200/80 dark:bg-[#242424]/80" />
              <div className="h-3.5 w-full rounded bg-slate-100 dark:bg-[#242424]/60" />
              <div className="h-3.5 w-2/3 rounded bg-slate-100 dark:bg-[#242424]/60" />
              <div className="pt-2">
                <div className="h-10 w-full rounded-lg bg-slate-200/80 dark:bg-[#242424]/80" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      aria-busy="true"
      aria-label="Memuat daftar..."
      className={`space-y-2.5 ${className}`}
    >
      {skeletonKeys.map((itemKey) => (
        <div
          key={itemKey}
          className="rounded-xl border border-outline/40 bg-surface-elevated p-4 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-4 w-2/5 rounded bg-slate-200/80 dark:bg-[#242424]/80" />
              <div className="h-3 w-3/4 rounded bg-slate-100 dark:bg-[#242424]/60" />
            </div>
            <div className="h-8 w-24 shrink-0 rounded-lg bg-slate-200/80 dark:bg-[#242424]/80" />
          </div>
        </div>
      ))}
    </div>
  );
}

ListSkeleton.propTypes = {
  variant: PropTypes.string,
  count: PropTypes.number,
  className: PropTypes.string,
};

