// Theme manager syncing light/dark preference in localStorage and the root `dark` class.
const THEME_STORAGE_KEY = 'dls_theme';
const THEME_EXPLICIT_KEY = 'dls_theme_explicit';

function isLoginRoute() {
  return typeof window !== 'undefined' && /^\/login(?:\/|$)/.test(window.location?.pathname || '');
}

// Defaults to light unless the user explicitly toggled and persisted a theme choice.
export function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';
  const isExplicit = localStorage.getItem(THEME_EXPLICIT_KEY) === '1';
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (isExplicit && (saved === 'dark' || saved === 'light')) return saved;
  return 'light';
}

// Applies the theme to <html>, optionally persists it, and notifies listeners via dls_theme_change.
export function applyTheme(theme, persist = false) {
  if (typeof document === 'undefined') return;
  const resolved = isLoginRoute() ? 'light' : theme;
  const root = document.documentElement;
  if (resolved === 'dark') {
    root.classList.add('dark');
    root.classList.remove('light');
    root.dataset.theme = 'dark';
    if (root.style) root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.classList.add('light');
    root.dataset.theme = 'light';
    if (root.style) root.style.colorScheme = 'light';
  }
  if (persist && !isLoginRoute()) {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    localStorage.setItem(THEME_EXPLICIT_KEY, '1');
  }
  window.dispatchEvent(new CustomEvent('dls_theme_change', { detail: { theme: resolved } }));
}

export function toggleTheme() {
  if (isLoginRoute()) {
    applyTheme('light', false);
    return 'light';
  }
  const current = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  applyTheme(next, true);
  return next;
}

// Apply theme immediately on module load to avoid a flash of the wrong palette.
if (typeof window !== 'undefined') {
  applyTheme(getInitialTheme(), false);
}
