import React from 'react';
import PropTypes from 'prop-types';
import RefreshButton from './RefreshButton';

// Standard page header displaying eyebrow label, title, optional badge, description, actions, and consistent RefreshButton.
export default function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  actionsAlign = 'end',
  badge,
  onRefresh,
  refreshing = false,
  refreshDisabled = false,
  refreshLabel = 'Muat Ulang',
  showRefresh = true,
  className = ''
}) {
  const alignClass = actionsAlign === 'center' ? 'sm:items-center' : 'sm:items-end';
  const actionsAlignClass = actionsAlign === 'center' ? 'sm:self-center' : 'sm:self-end';

  const handleRefresh = () => {
    if (typeof onRefresh === 'function') {
      return onRefresh();
    }
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
    return undefined;
  };

  return (
    <header
      className={`mb-4 sm:mb-5 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 sm:flex sm:flex-row sm:gap-3 ${alignClass} sm:justify-between ${className}`}
    >
      <div className="contents sm:block sm:min-w-0 sm:flex-1">
        <div className="col-start-1 row-start-1 min-w-0 self-center">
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
        </div>
        {description && (
          <p className="col-span-2 row-start-2 text-xs leading-relaxed text-muted sm:mt-1 sm:max-w-3xl sm:text-[13px]">
            {description}
          </p>
        )}
      </div>

      {(actions || showRefresh) && (
        <div className={`contents sm:flex sm:shrink-0 sm:flex-wrap sm:items-center sm:gap-2 ${actionsAlignClass}`}>
          {actions && (
            <div className="col-span-2 row-start-3 mt-1 flex flex-wrap items-center gap-2 sm:contents">
              {actions}
            </div>
          )}
          {showRefresh && (
            <div className="col-start-2 row-start-1 self-center sm:self-auto">
              <RefreshButton
                responsiveIconOnly
                onClick={handleRefresh}
                loading={refreshing}
                disabled={refreshDisabled}
                label={refreshLabel}
              />
            </div>
          )}
        </div>
      )}
    </header>
  );
}

PageHeader.propTypes = {
  eyebrow: PropTypes.node,
  title: PropTypes.node,
  description: PropTypes.node,
  actions: PropTypes.node,
  actionsAlign: PropTypes.string,
  badge: PropTypes.node,
  onRefresh: PropTypes.func,
  refreshing: PropTypes.bool,
  refreshDisabled: PropTypes.bool,
  refreshLabel: PropTypes.string,
  showRefresh: PropTypes.bool,
  className: PropTypes.string,
};
