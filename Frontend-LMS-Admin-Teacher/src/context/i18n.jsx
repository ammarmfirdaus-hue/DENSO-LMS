import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';

const STORAGE_KEY = 'dls_lang';
const I18nContext = createContext({ locale: 'id', setLocale: () => {}, t: (key) => key });

let cachedEnBundle = null;
let enBundlePromise = null;

// Lazily loads English dictionary and DOM translator so default Indonesian loads ship ~235 KB less JS.
function loadEnglishBundle() {
  if (cachedEnBundle) return Promise.resolve(cachedEnBundle);
  if (!enBundlePromise) {
    enBundlePromise = Promise.all([import('../lang/en.json'), import('../utils/i18n/domTranslator')]).then(
      ([dictMod, domMod]) => {
        cachedEnBundle = {
          enDict: dictMod.default || dictMod,
          applyDomTreeLocale: domMod.applyDomTreeLocale,
          syncDocumentTitle: domMod.syncDocumentTitle,
        };
        return cachedEnBundle;
      }
    );
  }
  return enBundlePromise;
}

function readInitialLocale() {
  try {
    const saved = String(localStorage.getItem(STORAGE_KEY) || '').toLowerCase();
    if (saved === 'en' || saved === 'id') return saved;
  } catch {
    /* ignore */
  }
  return 'id';
}

// Laravel-style JSON i18n provider with instant zero-reload bidirectional ID <-> EN switching.
export function I18nProvider({ children }) {
  const [locale, setLocale] = useState(readInitialLocale);
  const [enDict, setEnDict] = useState(() => cachedEnBundle?.enDict || null);

  const updateLocale = useCallback((nextLocale) => {
    const normalized = nextLocale === 'en' ? 'en' : 'id';
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      /* ignore */
    }
    document.documentElement.setAttribute('lang', normalized);
    setLocale(normalized);
  }, []);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === STORAGE_KEY) {
        const next = event.newValue === 'en' ? 'en' : 'id';
        if (document.documentElement.dataset.noI18n !== 'true') {
          document.documentElement.setAttribute('lang', next);
        }
        setLocale(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (document.documentElement.dataset.noI18n !== 'true') {
      document.documentElement.setAttribute('lang', locale);
    }
    if (locale !== 'en') {
      if (cachedEnBundle) {
        cachedEnBundle.syncDocumentTitle('id');
        cachedEnBundle.applyDomTreeLocale(document.body, 'id');
      }
      return undefined;
    }

    let cancelled = false;
    let observer = null;
    void loadEnglishBundle()
      .then((bundle) => {
        if (cancelled) return;
        setEnDict((prev) => prev || bundle.enDict);
        bundle.syncDocumentTitle('en');
        bundle.applyDomTreeLocale(document.body, 'en');

        let queued = false;
        let pending = [];
        observer = new MutationObserver((mutations) => {
          for (const m of mutations) {
            if (m.type === 'childList') {
              for (const node of m.addedNodes) pending.push(node);
            } else if (m.type === 'characterData' && m.target) {
              pending.push(m.target);
            }
          }
          if (!queued && pending.length) {
            queued = true;
            requestAnimationFrame(() => {
              if (!observer || cancelled) return;
              observer.disconnect();
              const batch = pending;
              pending = [];
              queued = false;
              bundle.syncDocumentTitle('en');
              for (const item of batch) bundle.applyDomTreeLocale(item, 'en');
              observer.observe(document.body, { childList: true, subtree: true, characterData: true });
            });
          }
        });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [locale]);

  const t = useCallback(
    (key, replace) => {
      const dict = locale === 'en' ? enDict : null;
      let line = dict && Object.hasOwn(dict, key) ? dict[key] : key;
      if (replace && typeof replace === 'object') {
        for (const [name, value] of Object.entries(replace)) {
          line = line.replaceAll(`:${name}`, String(value));
        }
      }
      return line;
    },
    [locale, enDict]
  );

  const value = useMemo(() => ({ locale, setLocale: updateLocale, t }), [locale, updateLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useLang() {
  return useContext(I18nContext);
}

function FlagId({ className = 'h-3.5 w-5' }) {
  return (
    <svg
      viewBox="0 0 24 16"
      aria-hidden="true"
      className={`${className} rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.12)]`}
    >
      <rect width="24" height="8" y="0" fill="#CE1126" />
      <rect width="24" height="8" y="8" fill="#FFFFFF" />
    </svg>
  );
}

FlagId.propTypes = {
  className: PropTypes.string,
};

function FlagEn({ className = 'h-3.5 w-5' }) {
  return (
    <svg
      viewBox="0 0 24 16"
      aria-hidden="true"
      className={`${className} rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.12)]`}
    >
      <rect width="24" height="16" fill="#012169" />
      <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" strokeWidth="3" />
      <path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" strokeWidth="1.6" />
      <path d="M12,0 L12,16 M0,8 L24,8" stroke="#FFFFFF" strokeWidth="5" />
      <path d="M12,0 L12,16 M0,8 L24,8" stroke="#C8102E" strokeWidth="3" />
    </svg>
  );
}

FlagEn.propTypes = {
  className: PropTypes.string,
};

I18nProvider.propTypes = {
  children: PropTypes.node,
};

// Compact flag-only switcher (crisp inline SVGs, works reliably across Linux/Windows/macOS).
export function LangSwitcher({ className = '' }) {
  const { locale, setLocale } = useLang();
  return (
    <fieldset
      aria-label="Language"
      data-no-i18n="true"
      className={`m-0 min-w-0 inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-outline/60 bg-surface-low p-0.5 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] ${className}`}
    >
      <button
        type="button"
        data-dls-action-ignore="true"
        onClick={() => setLocale('id')}
        aria-label="Bahasa Indonesia"
        aria-pressed={locale === 'id'}
        title="Bahasa Indonesia"
        className={`inline-flex h-6 w-7 items-center justify-center rounded-md transition cursor-pointer ${
          locale === 'id'
            ? 'bg-white shadow-xs opacity-100 ring-1 ring-primary/40 dark:bg-[#2a2a2a]'
            : 'opacity-45 hover:opacity-90 hover:bg-black/5 dark:hover:bg-white/10'
        }`}
      >
        <FlagId />
      </button>
      <button
        type="button"
        data-dls-action-ignore="true"
        onClick={() => setLocale('en')}
        aria-label="English"
        aria-pressed={locale === 'en'}
        title="English"
        className={`inline-flex h-6 w-7 items-center justify-center rounded-md transition cursor-pointer ${
          locale === 'en'
            ? 'bg-white shadow-xs opacity-100 ring-1 ring-primary/40 dark:bg-[#2a2a2a]'
            : 'opacity-45 hover:opacity-90 hover:bg-black/5 dark:hover:bg-white/10'
        }`}
      >
        <FlagEn />
      </button>
    </fieldset>
  );
}

LangSwitcher.propTypes = {
  className: PropTypes.string,
};
