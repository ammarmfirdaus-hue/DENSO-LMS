import PropTypes from 'prop-types';
import { useEffect, useMemo, useState } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend
);

export const MATERIAL_TYPE_LABELS = {
  text: 'Teks / Artikel',
  video: 'Video',
  pdf: 'Dokumen PDF',
  document: 'Dokumen Office',
  image: 'Gambar',
  audio: 'Audio',
  link: 'Tautan Web',
};

const CHART_PALETTE_LIGHT = {
  isDark: false,
  textColor: '#666d75',
  strongText: '#25292e',
  gridColor: '#f0ede8',
  tooltipBg: '#ffffff',
  tooltipTitle: '#25292e',
  tooltipBody: '#475569',
  tooltipBorder: '#e2dfda',
  cardBorder: '#ffffff',
  primary: '#d71920',
  primaryFill: 'rgba(215, 25, 32, 0.12)',
  primaryBar: '#d71920',
  secondary: '#2c5282',
  secondaryFill: 'rgba(44, 82, 130, 0.10)',
  secondaryBar: '#2c5282',
  emerald: '#15803d',
  emeraldFill: 'rgba(21, 128, 61, 0.12)',
  emeraldBar: '#15803d',
  amber: '#b45309',
  blue: '#2c5282',
  slate: '#94a3b8',
};

const CHART_PALETTE_DARK = {
  isDark: true,
  textColor: '#8f8f8f',
  strongText: '#ededed',
  gridColor: '#2a2a2a',
  tooltipBg: '#202020',
  tooltipTitle: '#ededed',
  tooltipBody: '#b8b8b8',
  tooltipBorder: '#3f3f3f',
  cardBorder: '#1a1a1a',
  primary: '#e5484d',
  primaryFill: 'rgba(229, 72, 77, 0.14)',
  primaryBar: '#e5484d',
  secondary: '#5b8fd9',
  secondaryFill: 'rgba(91, 143, 217, 0.14)',
  secondaryBar: '#5b8fd9',
  emerald: '#22c55e',
  emeraldFill: 'rgba(34, 197, 94, 0.14)',
  emeraldBar: '#22c55e',
  amber: '#d97706',
  blue: '#5b8fd9',
  slate: '#666d75',
};

// Tracks light/dark mode via both custom events and <html> class mutations for live Chart.js theming.
export function useChartTheme() {
  const [isDark, setIsDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const sync = () => setIsDark(document.documentElement.classList.contains('dark'));
    window.addEventListener('dls_theme_change', sync);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      window.removeEventListener('dls_theme_change', sync);
      observer.disconnect();
    };
  }, []);

  return useMemo(() => (isDark ? CHART_PALETTE_DARK : CHART_PALETTE_LIGHT), [isDark]);
}

export function EmptyChartState({ message = 'Belum ada data untuk ditampilkan pada periode ini.' }) {
  return (
    <div className="flex h-full min-h-[160px] items-center justify-center rounded-lg border border-dashed border-outline bg-surface-low/50 px-4 text-center text-xs text-muted">
      {message}
    </div>
  );
}

EmptyChartState.propTypes = {
  message: PropTypes.node,
};
