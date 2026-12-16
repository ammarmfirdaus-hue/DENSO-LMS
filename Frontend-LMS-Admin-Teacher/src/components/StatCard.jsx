import React, { Suspense, lazy } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

const KpiSparklineChart = lazy(() =>
  import('./charts/DashboardCharts').then((m) => ({ default: m.KpiSparklineChart }))
);

/**
 * StatCard Component (design.md operational metric card + optional Chart.js sparkline).
 * Backward compatible with legacy callers while supporting delta badges and real-data sparklines.
 */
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
  const toneStyles = {
    primary: {
      iconColor: 'text-primary dark:text-red-400',
      badge: 'text-primary dark:text-red-400',
      stroke: '#d71920',
      fill: 'rgba(215, 25, 32, 0.14)'
    },
    secondary: {
      iconColor: 'text-secondary dark:text-slate-300',
      badge: 'text-secondary dark:text-slate-300',
      stroke: '#173e67',
      fill: 'rgba(23, 62, 103, 0.14)'
    },
    tertiary: {
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      badge: 'text-emerald-600 dark:text-emerald-400',
      stroke: '#26734d',
      fill: 'rgba(38, 115, 77, 0.14)'
    },
    info: {
      iconColor: 'text-blue-600 dark:text-blue-400',
      badge: 'text-blue-600 dark:text-blue-400',
      stroke: '#2563eb',
      fill: 'rgba(37, 99, 235, 0.14)'
    },
    warning: {
      iconColor: 'text-amber-600 dark:text-amber-400',
      badge: 'text-amber-600 dark:text-amber-400',
      stroke: '#d97706',
      fill: 'rgba(217, 119, 6, 0.16)'
    },
    neutral: {
      iconColor: 'text-slate-500 dark:text-slate-400',
      badge: 'text-slate-500 dark:text-slate-400',
      stroke: '#666d75',
      fill: 'rgba(102, 109, 117, 0.14)'
    }
  };

  const deltaPillStyles = {
    positive: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    negative: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
    neutral: 'bg-surface-low text-muted dark:bg-slate-800 dark:text-slate-300'
  };

  const activeTone = toneStyles[tone] || toneStyles.primary;
  const hasSparkline = Array.isArray(sparkline) && sparkline.length > 0;

  const CardRoot = to ? Link : 'div';

  return (
    <CardRoot
      {...(to ? { to } : {})}
      {...(onClick ? { onClick } : {})}
      className={`dls-card-surface relative flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-xl p-3.5 sm:p-5 lg:p-6 ${
        to || onClick ? 'dls-card-interactive cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary' : ''
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-1 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-muted sm:truncate sm:text-xs sm:tracking-[0.05em]">
            {label}
          </p>
          {loading ? (
            <div className="mt-2 h-7 w-20 rounded-md bg-slate-200/80 dark:bg-slate-800/80 sm:mt-2.5 sm:h-8 sm:w-24" />
          ) : (
            <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5 sm:mt-2 sm:gap-2.5">
              <p className="font-mono text-xl font-bold tracking-tight text-on-surface sm:text-[1.75rem]">
                {value}
              </p>
              {delta !== undefined && delta !== null && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    deltaPillStyles[deltaTone] || deltaPillStyles.neutral
                  }`}
                >
                  {deltaTone === 'positive' ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : deltaTone === 'negative' ? (
                    <TrendingDown className="h-3 w-3" />
                  ) : (
                    <Minus className="h-3 w-3" />
                  )}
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
            <div className="h-full w-full rounded bg-slate-200/70 dark:bg-slate-800/70" />
          ) : (
            <Suspense fallback={<div className="h-full w-full rounded bg-slate-200/50 dark:bg-slate-800/50" />}>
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

      {children && !loading && (
        <div className="mt-2.5 space-y-1 text-xs text-muted">
          {children}
        </div>
      )}

      {(subtext || deltaLabel) && (
        loading ? (
          <div className="mt-2.5 border-t border-outline/60 pt-2.5">
            <div className="h-4 w-2/3 rounded bg-slate-200/70 dark:bg-slate-800/70" />
          </div>
        ) : (
          <div className="mt-2.5 flex flex-col items-start gap-1 border-t border-outline/60 pt-2.5 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:text-xs">
            <span className="w-full min-w-0 line-clamp-1 break-words sm:w-auto sm:truncate">{subtext}</span>
            {deltaLabel && <span className="shrink-0 font-medium text-on-surface/80">{deltaLabel}</span>}
          </div>
        )
      )}
    </CardRoot>
  );
}
