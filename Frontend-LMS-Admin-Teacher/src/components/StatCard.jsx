import React, { Suspense, lazy } from 'react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

const KpiSparklineChart = lazy(() =>
  import('./charts/DashboardCharts').then((m) => ({ default: m.KpiSparklineChart }))
);

const TONE_STYLES = {
  primary: {
    iconColor: 'text-primary dark:text-red-400',
    badge: 'text-primary dark:text-red-400',
    stroke: '#d71920',
    fill: 'rgba(215, 25, 32, 0.14)'
  },
  secondary: {
    iconColor: 'text-[#2c5282] dark:text-[#5b8fd9]',
    badge: 'text-[#2c5282] dark:text-[#5b8fd9]',
    stroke: '#2c5282',
    fill: 'rgba(44, 82, 130, 0.12)'
  },
  tertiary: {
    iconColor: 'text-[#15803d] dark:text-[#22c55e]',
    badge: 'text-[#15803d] dark:text-[#22c55e]',
    stroke: '#15803d',
    fill: 'rgba(21, 128, 61, 0.12)'
  },
  info: {
    iconColor: 'text-[#2c5282] dark:text-[#5b8fd9]',
    badge: 'text-[#2c5282] dark:text-[#5b8fd9]',
    stroke: '#2c5282',
    fill: 'rgba(44, 82, 130, 0.12)'
  },
  warning: {
    iconColor: 'text-[#b45309] dark:text-[#d97706]',
    badge: 'text-[#b45309] dark:text-[#d97706]',
    stroke: '#b45309',
    fill: 'rgba(180, 83, 9, 0.14)'
  },
  neutral: {
    iconColor: 'text-slate-500 dark:text-[#8f8f8f]',
    badge: 'text-slate-500 dark:text-[#8f8f8f]',
    stroke: '#666d75',
    fill: 'rgba(102, 109, 117, 0.14)'
  }
};

const DELTA_PILL_STYLES = {
  positive: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  negative: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
  neutral: 'bg-surface-low text-muted dark:bg-[#242424] dark:text-[#b8b8b8]'
};

function DeltaTrendIcon({ deltaTone }) {
  if (deltaTone === 'positive') return <TrendingUp className="size-3" />;
  if (deltaTone === 'negative') return <TrendingDown className="size-3" />;
  return <Minus className="size-3" />;
}

DeltaTrendIcon.propTypes = {
  deltaTone: PropTypes.string,
};

// Operational KPI metric card with optional delta pill and lazy-loaded Chart.js sparkline.
export default function StatCard({
  label,
  value,
  icon,
  tone = 'primary',
  subtext,
  delta,
  deltaLabel,
  deltaTone = 'neutral',
  sparkline,
  sparklineLabels,
  sparklineUnit = '',
  loading = false,
  className = '',
  to,
  onClick,
  children
}) {
  const activeTone = TONE_STYLES[tone] || TONE_STYLES.primary;
  const hasSparkline = Array.isArray(sparkline) && sparkline.length > 0;
  const CardRoot = to ? Link : 'div';
  const isLongValue = typeof value === 'string' && value.length >= 9;
  const hasValueContent = !loading;

  return (
    <CardRoot
      {...(to ? { to } : {})}
      {...(onClick ? { onClick } : {})}
      className={`dls-card-surface relative flex h-full min-h-[116px] min-w-0 flex-col justify-between overflow-hidden rounded-xl p-3.5 sm:p-5 lg:p-6 ${
        to || onClick ? 'dls-card-interactive cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary' : ''
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-1 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-muted sm:truncate sm:text-xs sm:tracking-[0.05em]">
            {label}
          </p>
          {loading ? (
            <div className="mt-2 h-7 w-20 rounded-md bg-slate-200/80 dark:bg-[#242424]/80 sm:mt-2.5 sm:h-8 sm:w-24" />
          ) : (
            <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5 sm:mt-2 sm:gap-2.5">
              <p
                className={
                  isLongValue
                    ? 'break-words text-lg font-bold leading-tight tracking-tight text-on-surface sm:text-xl'
                    : 'font-mono text-xl font-bold tracking-tight text-on-surface sm:text-[1.75rem]'
                }
              >
                {value}
              </p>
              {delta !== undefined && delta !== null && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    DELTA_PILL_STYLES[deltaTone] || DELTA_PILL_STYLES.neutral
                  }`}
                >
                  <DeltaTrendIcon deltaTone={deltaTone} />
                  <span>{delta}</span>
                </span>
              )}
            </div>
          )}
        </div>

        {icon && (
          <div className={`flex shrink-0 items-center justify-center ${activeTone.iconColor}`}>
            {typeof icon === 'string' ? (
              <span className="material-symbol text-2xl">{icon}</span>
            ) : (
              icon
            )}
          </div>
        )}
      </div>

      {hasSparkline && (
        <div className="mt-3 -mx-1 h-10">
          {loading ? (
            <div className="h-full w-full rounded bg-slate-200/70 dark:bg-[#242424]/70" />
          ) : (
            <Suspense fallback={<div className="h-full w-full rounded bg-slate-200/50 dark:bg-[#242424]/50" />}>
              <KpiSparklineChart
                values={sparkline}
                labels={sparklineLabels}
                color={activeTone.stroke}
                fill={activeTone.fill}
                unit={sparklineUnit}
              />
            </Suspense>
          )}
        </div>
      )}

      {children && hasValueContent && (
        <div className="mt-2.5 space-y-1 text-xs text-muted">
          {children}
        </div>
      )}

      {(subtext || deltaLabel) && loading && (
        <div className="mt-2.5 border-t border-outline/60 pt-2.5">
          <div className="h-4 w-2/3 rounded bg-slate-200/70 dark:bg-[#242424]/70" />
        </div>
      )}
      {(subtext || deltaLabel) && hasValueContent && (
        <div className="mt-2.5 flex flex-col items-start gap-1 border-t border-outline/60 pt-2.5 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:text-xs">
          <span className="w-full min-w-0 line-clamp-1 break-words sm:w-auto sm:truncate">{subtext}</span>
          {deltaLabel && <span className="shrink-0 font-medium text-on-surface/80">{deltaLabel}</span>}
        </div>
      )}
    </CardRoot>
  );
}

StatCard.propTypes = {
  label: PropTypes.node,
  value: PropTypes.node,
  icon: PropTypes.node,
  tone: PropTypes.string,
  subtext: PropTypes.node,
  delta: PropTypes.node,
  deltaLabel: PropTypes.node,
  deltaTone: PropTypes.string,
  sparkline: PropTypes.array,
  sparklineLabels: PropTypes.array,
  sparklineUnit: PropTypes.string,
  loading: PropTypes.bool,
  className: PropTypes.string,
  to: PropTypes.string,
  onClick: PropTypes.func,
  children: PropTypes.node,
};
