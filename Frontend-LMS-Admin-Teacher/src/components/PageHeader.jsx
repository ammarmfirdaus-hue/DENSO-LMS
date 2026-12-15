import React from 'react';

/**
 * PageHeader Component (design.md compact operational headline: 1.5rem bold + 0.75rem tracked eyebrow).
 */
export default function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  badge,
  className = ''
}) {
  return (
    <header className={`mb-4 sm:mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between ${className}`}>
      <div className="min-w-0 flex-1">
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-primary dark:text-red-400">
            {eyebrow}
          </p>
        )}
        <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-bold tracking-tight text-on-surface sm:text-2xl">
            {title}
          </h1>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
        {description && (
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted sm:text-[13px]">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:self-end">
          {actions}
        </div>
      )}
    </header>
  );
}
