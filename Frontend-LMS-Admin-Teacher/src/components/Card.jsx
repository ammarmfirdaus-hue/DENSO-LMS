import React from 'react';

/**
 * Card Component (design.md quiet analytical surface: 12px radius, hairline outline, 24px padding).
 */
export default function Card({
  id,
  title,
  subtitle,
  action,
  footer,
  noPadding = false,
  interactive = false,
  className = '',
  children,
  ...rest
}) {
  return (
    <section
      id={id}
      className={`dls-card-surface ${interactive ? 'dls-card-interactive' : ''} flex flex-col overflow-hidden rounded-xl ${className}`}
      {...rest}
    >
      {(title || subtitle || action) && (
        <div className="flex flex-col gap-2.5 border-b border-outline px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3 sm:px-6 sm:py-4">
          <div className="min-w-0 flex-1">
            {title && (
              <h2 className="text-[15px] font-bold leading-snug text-on-surface sm:text-[1.0625rem]">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="flex flex-wrap shrink-0 items-center gap-2">{action}</div>}
        </div>
      )}

      <div className={noPadding ? 'min-w-0 flex-1' : 'min-w-0 flex-1 p-4 sm:p-6'}>{children}</div>

      {footer && (
        <div className="border-t border-outline bg-surface-low/50 px-4 py-2.5 text-xs text-muted sm:px-6 sm:py-3">
          {footer}
        </div>
      )}
    </section>
  );
}
