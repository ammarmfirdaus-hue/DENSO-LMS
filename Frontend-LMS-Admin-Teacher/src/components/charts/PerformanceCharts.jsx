import PropTypes from 'prop-types';
import { Bar, Doughnut } from 'react-chartjs-2';
import { useLang } from '../../context/i18n';
import { EmptyChartState, MATERIAL_TYPE_LABELS, useChartTheme } from './chartTheme';

/**
 * Grouped bar chart comparing top active courses by enrolled students, completions, and materials.
 */
export function CoursePerformanceChart({ courses = [] }) {
  const palette = useChartTheme();
  const { t } = useLang();

  if (!courses.length) return <EmptyChartState message="Belum ada course aktif untuk dibandingkan." />;

  const trimmed = courses.slice(0, 7);
  const data = {
    labels: trimmed.map((c) => (c.title.length > 22 ? `${c.title.slice(0, 20)}...` : c.title)),
    datasets: [
      {
        label: t('Total Peserta'),
        data: trimmed.map((c) => c.student_count),
        backgroundColor: palette.primaryBar,
        borderRadius: 4,
        barPercentage: 0.72,
        categoryPercentage: 0.75,
      },
      {
        label: t('Peserta Lulus'),
        data: trimmed.map((c) => c.completed_count),
        backgroundColor: palette.emeraldBar,
        borderRadius: 4,
        barPercentage: 0.72,
        categoryPercentage: 0.75,
      },
      {
        label: t('Materi Terbit'),
        data: trimmed.map((c) => c.material_count),
        backgroundColor: palette.secondaryBar,
        borderRadius: 4,
        barPercentage: 0.72,
        categoryPercentage: 0.75,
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
          font: { size: 11, weight: '600' },
        },
      },
      tooltip: {
        backgroundColor: palette.tooltipBg,
        titleColor: palette.tooltipTitle,
        bodyColor: palette.tooltipBody,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        padding: 10,
        callbacks: {
          title: (items) => {
            const c = trimmed[items[0]?.dataIndex ?? 0];
            return c ? `${c.title} (${c.course_code})` : '';
          },
        },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: palette.textColor, font: { size: 11 } } },
      y: {
        beginAtZero: true,
        grace: '12%',
        border: { display: false },
        grid: { color: palette.gridColor },
        ticks: { color: palette.textColor, font: { size: 11 }, precision: 0 },
      },
    },
  };

  return <Bar data={data} options={options} />;
}

/**
 * Doughnut chart showing Material Moderation Workflow statuses.
 */
export function MaterialPipelineChart({ pipeline = {} }) {
  const palette = useChartTheme();
  const { t } = useLang();
  const entries = [
    { key: 'published', label: t('Dipublikasi'), value: Number(pipeline.published || 0), color: palette.emerald },
    {
      key: 'approved',
      label: t('Disetujui Reviewer'),
      value: Number(pipeline.approved || 0),
      color: palette.secondary,
    },
    {
      key: 'pending_review',
      label: t('Menunggu Reviewer'),
      value: Number(pipeline.pending_review || 0),
      color: palette.amber,
    },
    { key: 'draft', label: t('Draft'), value: Number(pipeline.draft || 0), color: palette.slate },
    {
      key: 'revision_requested',
      label: t('Perlu Revisi'),
      value: Number(pipeline.revision_requested ?? pipeline.rejected ?? 0),
      color: palette.primary,
    },
  ];
  const total = entries.reduce((sum, e) => sum + e.value, 0);

  if (total === 0) return <EmptyChartState message="Belum ada pengajuan materi di alur persetujuan." />;

  const data = {
    labels: entries.map((e) => e.label),
    datasets: [
      {
        data: entries.map((e) => e.value),
        backgroundColor: entries.map((e) => e.color),
        borderColor: palette.cardBorder,
        borderWidth: 2,
        hoverOffset: 4,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '66%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          color: palette.textColor,
          boxWidth: 10,
          boxHeight: 10,
          usePointStyle: true,
          padding: 12,
          font: { size: 11, weight: '600' },
        },
      },
      tooltip: {
        backgroundColor: palette.tooltipBg,
        titleColor: palette.tooltipTitle,
        bodyColor: palette.tooltipBody,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        padding: 10,
        callbacks: {
          label: (ctx) => ` ${ctx.label}: ${ctx.parsed} ${t('materi')} (${Math.round((ctx.parsed / total) * 100)}%)`,
        },
      },
    },
  };

  return <Doughnut data={data} options={options} />;
}

/**
 * Horizontal Bar chart of Student Progress distribution buckets + Material format breakdown.
 */
export function ProgressBucketChart({ buckets = [] }) {
  const palette = useChartTheme();
  const { t } = useLang();
  const total = buckets.reduce((sum, b) => sum + Number(b.count || 0), 0);

  if (!buckets.length || total === 0) return <EmptyChartState message="Belum ada data progres belajar peserta." />;

  const data = {
    labels: buckets.map((b) => t(b.label)),
    datasets: [
      {
        label: t('Jumlah Enrollment'),
        data: buckets.map((b) => Number(b.count || 0)),
        backgroundColor: [palette.primaryBar, palette.amber, palette.secondaryBar, palette.emeraldBar],
        borderRadius: 6,
        barThickness: 22,
      },
    ],
  };

  const options = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: palette.tooltipBg,
        titleColor: palette.tooltipTitle,
        bodyColor: palette.tooltipBody,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        padding: 10,
        callbacks: {
          label: (ctx) => ` ${ctx.parsed.x} ${t('peserta')} (${Math.round((ctx.parsed.x / total) * 100)}%)`,
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: palette.gridColor },
        ticks: { color: palette.textColor, font: { size: 11 }, precision: 0 },
      },
      y: { grid: { display: false }, ticks: { color: palette.strongText, font: { size: 12, weight: '600' } } },
    },
  };

  return <Bar data={data} options={options} />;
}

/**
 * Compact bar chart for published course material formats.
 */
export function MaterialTypeChart({ materialTypes = [] }) {
  const palette = useChartTheme();
  const { t } = useLang();
  const total = materialTypes.reduce((sum, item) => sum + Number(item.count || 0), 0);

  if (!materialTypes.length || total === 0) return <EmptyChartState message="Belum ada materi terpublikasi." />;

  const data = {
    labels: materialTypes.map((item) => t(MATERIAL_TYPE_LABELS[item.type] || item.type.toUpperCase())),
    datasets: [
      {
        label: t('Jumlah Materi'),
        data: materialTypes.map((item) => item.count),
        backgroundColor: palette.primaryBar,
        borderRadius: 4,
        barPercentage: 0.6,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: palette.tooltipBg,
        titleColor: palette.tooltipTitle,
        bodyColor: palette.tooltipBody,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        padding: 10,
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: palette.textColor, font: { size: 11 } } },
      y: {
        beginAtZero: true,
        grace: '12%',
        border: { display: false },
        grid: { color: palette.gridColor },
        ticks: { color: palette.textColor, font: { size: 11 }, precision: 0 },
      },
    },
  };

  return <Bar data={data} options={options} />;
}

CoursePerformanceChart.propTypes = {
  courses: PropTypes.array,
};

MaterialPipelineChart.propTypes = {
  pipeline: PropTypes.object,
};

ProgressBucketChart.propTypes = {
  buckets: PropTypes.array,
};

MaterialTypeChart.propTypes = {
  materialTypes: PropTypes.array,
};
