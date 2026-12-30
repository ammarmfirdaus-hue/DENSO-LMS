import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { Line } from 'react-chartjs-2';
import { useLang } from '../../context/i18n';
import { EmptyChartState, useChartTheme } from './chartTheme';

/**
 * Compact Chart.js sparkline embedded inside KPI cards.
 */
export function KpiSparklineChart({
  values = [],
  labels = [],
  color = '#d71920',
  fill = 'rgba(215, 25, 32, 0.14)',
  unit = '',
}) {
  const palette = useChartTheme();
  const safeValues = useMemo(() => (Array.isArray(values) && values.length > 0 ? values : [0]), [values]);
  const safeLabels = useMemo(
    () =>
      Array.isArray(labels) && labels.length === safeValues.length
        ? labels
        : safeValues.map((_, i) => `H-${safeValues.length - i - 1}`),
    [labels, safeValues]
  );

  const data = useMemo(
    () => ({
      labels: safeLabels,
      datasets: [
        {
          data: safeValues,
          borderColor: color,
          backgroundColor: fill,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: color,
          tension: 0.32,
          fill: true,
        },
      ],
    }),
    [safeLabels, safeValues, color, fill]
  );

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: palette.tooltipBg,
          titleColor: palette.tooltipTitle,
          bodyColor: palette.tooltipBody,
          borderColor: palette.tooltipBorder,
          borderWidth: 1,
          titleFont: { size: 11, weight: '600' },
          bodyFont: { size: 11, weight: '700' },
          padding: 8,
          displayColors: false,
          callbacks: {
            label: (ctx) => {
              const unitSuffix = unit ? ` ${unit}` : '';
              return `${ctx.parsed.y}${unitSuffix}`;
            },
          },
        },
      },
      scales: {
        x: { display: false },
        y: { display: false, beginAtZero: false, grace: '15%' },
      },
    }),
    [palette.tooltipBg, palette.tooltipTitle, palette.tooltipBody, palette.tooltipBorder, unit]
  );

  return (
    <div className="h-14 w-full" aria-hidden="true">
      <Line data={data} options={options} />
    </div>
  );
}

/**
 * Multi-series Line/Area chart tracking daily LMS activities & student learning updates.
 */
export function ActivityTrendChart({ trends = [] }) {
  const palette = useChartTheme();
  const { t } = useLang();

  if (!trends.length) return <EmptyChartState message="Data tren harian belum tersedia." />;

  const data = {
    labels: trends.map((item) => item.label),
    datasets: [
      {
        label: t('Update Belajar Student'),
        data: trends.map((item) => item.studentUpdates),
        borderColor: palette.primary,
        backgroundColor: palette.primaryFill,
        borderWidth: 2.2,
        pointRadius: trends.length > 16 ? 1.5 : 3,
        pointHoverRadius: 5,
        pointBackgroundColor: palette.primary,
        fill: true,
        tension: 0.16,
      },
      {
        label: t('Aktivitas Staff & Audit'),
        data: trends.map((item) => item.activities),
        borderColor: palette.secondary,
        backgroundColor: palette.secondaryFill,
        borderWidth: 2,
        pointRadius: trends.length > 16 ? 1.5 : 3,
        pointHoverRadius: 5,
        pointBackgroundColor: palette.secondary,
        fill: true,
        tension: 0.16,
      },
      {
        label: t('Pengajuan Materi'),
        data: trends.map((item) => item.submissions),
        borderColor: palette.emerald,
        backgroundColor: 'transparent',
        borderWidth: 2,
        borderDash: [4, 4],
        pointRadius: trends.length > 16 ? 0 : 2.5,
        pointHoverRadius: 4,
        tension: 0.25,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: {
          color: palette.textColor,
          boxWidth: 10,
          boxHeight: 10,
          usePointStyle: true,
          pointStyle: 'circle',
          font: { size: 11, weight: '600' },
          padding: 14,
        },
      },
      tooltip: {
        backgroundColor: palette.tooltipBg,
        titleColor: palette.tooltipTitle,
        bodyColor: palette.tooltipBody,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        padding: 10,
        titleFont: { size: 12, weight: '700' },
        bodyFont: { size: 12 },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: palette.textColor, font: { size: 11 }, maxRotation: 0, autoSkipPadding: 12 },
      },
      y: {
        beginAtZero: true,
        grace: '12%',
        border: { display: false },
        grid: { color: palette.gridColor },
        ticks: { color: palette.textColor, font: { size: 11 }, precision: 0 },
      },
    },
  };

  return <Line data={data} options={options} />;
}

KpiSparklineChart.propTypes = {
  values: PropTypes.array,
  labels: PropTypes.array,
  color: PropTypes.string,
  fill: PropTypes.string,
  unit: PropTypes.string,
};

ActivityTrendChart.propTypes = {
  trends: PropTypes.array,
};
