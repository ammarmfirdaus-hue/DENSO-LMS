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

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Filler, Tooltip, Legend);

export const MATERIAL_TYPE_LABELS = {
  text: 'Teks / Artikel',
  video: 'Video',
  pdf: 'Dokumen PDF',
  document: 'Dokumen Office',
  image: 'Gambar',
  audio: 'Audio',
  link: 'Tautan Web',
};

// Tracks light/dark mode via both custom events and <html> class mutations for live Chart.js theming.
export function useChartTheme() {
  const [isDark, setIsDark] = useState(() => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));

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

  return useMemo(
    () => ({
      isDark,
      textColor: isDark ? '#8f8f8f' : '#666d75',
      strongText: isDark ? '#ededed' : '#25292e',
      gridColor: isDark ? '#2a2a2a' : '#f0ede8',
      tooltipBg: isDark ? '#202020' : '#ffffff',
      tooltipTitle: isDark ? '#ededed' : '#25292e',
      tooltipBody: isDark ? '#b8b8b8' : '#475569',
      tooltipBorder: isDark ? '#3f3f3f' : '#e2dfda',
      cardBorder: isDark ? '#1a1a1a' : '#ffffff',
      primary: isDark ? '#e5484d' : '#d71920',
      primaryFill: isDark ? 'rgba(229, 72, 77, 0.14)' : 'rgba(215, 25, 32, 0.12)',
      primaryBar: isDark ? '#e5484d' : '#d71920',
      secondary: isDark ? '#5b8fd9' : '#2c5282',
      secondaryFill: isDark ? 'rgba(91, 143, 217, 0.14)' : 'rgba(44, 82, 130, 0.10)',
      secondaryBar: isDark ? '#5b8fd9' : '#2c5282',
      emerald: isDark ? '#22c55e' : '#15803d',
      emeraldFill: isDark ? 'rgba(34, 197, 94, 0.14)' : 'rgba(21, 128, 61, 0.12)',
      emeraldBar: isDark ? '#22c55e' : '#15803d',
      amber: isDark ? '#d97706' : '#b45309',
      blue: isDark ? '#5b8fd9' : '#2c5282',
      slate: isDark ? '#666d75' : '#94a3b8',
    }),
    [isDark]
  );
}

export function EmptyChartState({ message = 'Belum ada data untuk ditampilkan pada periode ini.' }) {
  return (
    <div className="flex h-full min-h-[160px] items-center justify-center rounded-lg border border-dashed border-outline bg-surface-low/50 px-4 text-center text-xs text-muted">
      {message}
    </div>
  );
}

