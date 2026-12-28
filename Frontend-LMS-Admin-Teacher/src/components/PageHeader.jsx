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
    <header className={`mb-4 sm:mb-5 flex flex-col gap-3 sm:flex-row ${alignClass} sm:justify-between ${className}`}>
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

      {(actions || showRefresh) && (
        <div className={`flex flex-wrap items-center gap-2 sm:shrink-0 ${actionsAlignClass}`}>
          {actions}
          {showRefresh && (
            <RefreshButton
              onClick={handleRefresh}
              loading={refreshing}
              disabled={refreshDisabled}
              label={refreshLabel}
            />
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
