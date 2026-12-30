import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const PREFIX = 'dls_rp_form_v1:';
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ENTITY_PARAMS = ['id', 'course_id', 'courseCode', 'sessionCode', 'thread', 'tab'];

const EDIT_DIALOG_RE = /\b(edit|ubah|perbarui)\b/i;

function isEditDialogElement(dialog) {
  if (!dialog) return false;
  const ariaLabel = dialog.getAttribute('aria-label') || '';
  if (EDIT_DIALOG_RE.test(ariaLabel)) return true;
  const labelledById = dialog.getAttribute('aria-labelledby');
  if (labelledById) {
    const labelEl = document.getElementById(labelledById);
    if (labelEl && EDIT_DIALOG_RE.test(labelEl.textContent || '')) return true;
  }
  const heading = dialog.querySelector('h1, h2, h3, [id*="headline"], [id*="title"]');
  if (heading && EDIT_DIALOG_RE.test(heading.textContent || '')) return true;
  return false;
}

// One-time cleanup of legacy persistence prefixes that used broader scoping rules.
try {
  if (typeof window !== 'undefined' && window.localStorage) {
    const keysToDelete = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith('dls_rp:') ||
        k.startsWith('dls_draft_edit_material_') ||
        k.startsWith('dls_draft_profile_modal_') ||
        k.startsWith('dls_draft_role_access_') ||
        k.startsWith('dls_react_persist_v1:')
      ) {
        keysToDelete.push(k);
      }
    }
    keysToDelete.forEach((k) => window.localStorage.removeItem(k));
  }
} catch {}

// Opt-in filter: only persists inputs inside [data-persist-form="true"] or [data-persist-scope],
// excluding edit dialogs, search boxes, passwords, files, and TinyMCE internals.
function isExcludedElement(el) {
  if (!el?.tagName) return true;
  if (typeof window !== 'undefined' && window.location.pathname === '/login') return true;
  const tag = el.tagName.toUpperCase();
  if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return true;
  if (el.readOnly || el.disabled) return true;
  if (
    el.closest('[data-no-persist="true"], [role="search"], .tox-tinymce, .tox-dialog, [data-dls-image-preview-modal]')
  ) {
    return true;
  }
  // Persist inputs only inside explicitly opted-in create/compose/forum/grading forms.
  if (!el.closest('[data-persist-form="true"], [data-persist-scope]')) {
    return true;
  }
  const dialog = el.closest('[role="dialog"]');
  if (isEditDialogElement(dialog)) return true;
  const type = String(el.type || '').toLowerCase();
  if (
    tag === 'INPUT' &&
    ['search', 'password', 'file', 'hidden', 'submit', 'button', 'reset', 'image'].includes(type)
  ) {
    return true;
  }
  const id = String(el.id || '').toLowerCase();
  const name = String(el.name || el.id || '').toLowerCase();
  if (id === 'list-search-input' || id === 'list-filter-select') return true;
  if (/(password|passwd|secret|csrf|_token|otp|pin)/.test(name)) return true;
  return false;
}

// Builds a storage scope from data-persist-scope or route + entity query params (+ modal title).
function getScopeKey(el, location) {
  const customScope = el.closest('[data-persist-scope]')?.dataset.persistScope;
  if (customScope) return `custom:${customScope}`;

  const params = new URLSearchParams(location.search || '');
  const kept = [];
  for (const key of ENTITY_PARAMS) {
    const val = params.get(key);
    if (val) kept.push(`${key}=${val}`);
  }
  const keptQuery = kept.length ? `?${kept.join('&')}` : '';
  const routeKey = `${location.pathname || '/'}${keptQuery}`;

  const dialog = el.closest('[role="dialog"]');
  if (dialog) {
    const heading = dialog.querySelector('h1, h2, h3, [id*="headline"], [id*="title"]');
    const titleText = String(heading?.textContent || 'modal')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
    return `${routeKey}|modal:${titleText}`;
  }
  return routeKey;
}

function getFieldKey(el) {
  const explicit = el.dataset.persistKey;
  if (explicit) return explicit;
  const type = String(el.type || '').toLowerCase();
  if (el.id) return `#${el.id}`;
  if (el.name) {
    return type === 'radio' ? `name:${el.name}:${el.value}` : `name:${el.name}`;
  }
  const aria = el.getAttribute('aria-label') || el.getAttribute('placeholder') || '';
  const container = el.closest('form, [role="dialog"], section, main') || document.body;
  const sameSelector = Array.from(container.querySelectorAll(el.tagName.toLowerCase()));
  const idx = Math.max(0, sameSelector.indexOf(el));
  const tagLower = el.tagName.toLowerCase();
  const shortAria = aria.slice(0, 32);
  return `${tagLower}:${type}:${shortAria}:${idx}`;
}

function getStorageKey(el, location) {
  return `${PREFIX}${getScopeKey(el, location)}::${getFieldKey(el)}`;
}

function readStoredEntry(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.at && Date.now() - Number(parsed.at) > TTL_MS) {
      window.localStorage.removeItem(storageKey);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredEntry(storageKey, entry) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(entry));
  } catch {
    /* ignore storage quota errors */
  }
}

function removeStoredEntry(storageKey) {
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    /* ignore */
  }
}

// Restores saved values through native prototype setters so React state stays in sync.
function setNativeControlValue(el, nextValue, isCheck, nextChecked) {
  const tag = el.tagName.toUpperCase();
  if (isCheck) {
    const protoDesc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'checked');
    if (protoDesc?.set) protoDesc.set.call(el, Boolean(nextChecked));
    else el.checked = Boolean(nextChecked);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }

  if (tag === 'SELECT') {
    const hasOption = Array.from(el.options || []).some((opt) => opt.value === String(nextValue));
    if (!hasOption) return;
    const protoDesc = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value');
    if (protoDesc?.set) protoDesc.set.call(el, String(nextValue));
    else el.value = String(nextValue);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }

  const proto = tag === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  const protoDesc = Object.getOwnPropertyDescriptor(proto, 'value');
  if (protoDesc?.set) protoDesc.set.call(el, String(nextValue));
  else el.value = String(nextValue);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function restoreElement(el, location) {
  if (isExcludedElement(el)) return;
  if (el.dataset.persistManaged === 'true' || el.closest('[data-persist-managed="true"]')) return;
  const key = getStorageKey(el, location);
  if (el.dataset.dlsPersistKey === key && el.dataset.dlsPersistRestored === '1') return;
  el.dataset.dlsPersistKey = key;

  const saved = readStoredEntry(key);
  if (!saved) {
    el.dataset.dlsPersistRestored = '1';
    return;
  }

  const type = String(el.type || '').toLowerCase();
  const isCheck = type === 'checkbox' || type === 'radio';
  el.dataset.dlsPersistRestored = '1';

  if (isCheck) {
    if (Boolean(el.checked) !== Boolean(saved.c)) {
      setNativeControlValue(el, saved.v, true, saved.c);
    }
    return;
  }

  const nextVal = saved.v != null ? String(saved.v) : '';
  if (String(el.value ?? '') !== nextVal) {
    setNativeControlValue(el, nextVal, false, false);
  }
}

// Clears persisted draft entries for every field inside the given form/container element.
export function clearFormPersistence(container) {
  if (!container || typeof container.querySelectorAll !== 'function') return;
  const loc = window.location;
  container.querySelectorAll('input, textarea, select').forEach((el) => {
    const key = el.dataset.dlsPersistKey || getStorageKey(el, loc);
    removeStoredEntry(key);
    delete el.dataset.dlsPersistRestored;
  });
}

// Global listener that persists and restores opted-in form drafts in localStorage (7-day TTL).
export default function GlobalFormPersistence() {
  const location = useLocation();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.DLS_REACT_PERSIST = { clearContainer: clearFormPersistence };
    }

    const saveFromEvent = (event) => {
      if (!event?.isTrusted) return;
      const el = event.target;
      if (isExcludedElement(el)) return;
      if (el.dataset.persistManaged === 'true' || el.closest('[data-persist-managed="true"]')) return;

      const key = getStorageKey(el, window.location);
      el.dataset.dlsPersistKey = key;
      el.dataset.dlsPersistRestored = '1';

      const type = String(el.type || '').toLowerCase();
      const isCheck = type === 'checkbox' || type === 'radio';
      if (isCheck && type === 'radio') {
        const groupName = el.name;
        if (groupName) {
          const scopeContainer = el.closest('form, [role="dialog"], main') || document;
          scopeContainer.querySelectorAll(`input[type="radio"][name="${CSS.escape(groupName)}"]`).forEach((radio) => {
            const rKey = getStorageKey(radio, window.location);
            writeStoredEntry(rKey, { v: radio.value, c: Boolean(radio.checked), isCheck: true, at: Date.now() });
          });
          return;
        }
      }

      writeStoredEntry(key, {
        v: String(el.value ?? ''),
        c: isCheck ? Boolean(el.checked) : false,
        isCheck,
        at: Date.now(),
      });
    };

    const handleReset = (event) => {
      const form = event.target?.closest?.('form');
      if (form) clearFormPersistence(form);
    };

    document.addEventListener('input', saveFromEvent, true);
    document.addEventListener('change', saveFromEvent, true);
    document.addEventListener('reset', handleReset, true);

    return () => {
      document.removeEventListener('input', saveFromEvent, true);
      document.removeEventListener('change', saveFromEvent, true);
      document.removeEventListener('reset', handleReset, true);
    };
  }, []);

  useEffect(() => {
    const locSnapshot = { pathname: location.pathname, search: location.search };
    let timer = null;

    const scanAndRestore = (root = document) => {
      if (!root?.querySelectorAll) return;
      const fields = root.querySelectorAll('input, textarea, select');
      fields.forEach((el) => restoreElement(el, locSnapshot));
    };

    const scheduleScan = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => scanAndRestore(document), 45);
    };

    scanAndRestore(document);
    const t1 = window.setTimeout(() => scanAndRestore(document), 150);
    const t2 = window.setTimeout(() => scanAndRestore(document), 500);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.addedNodes?.length) {
          scheduleScan();
          break;
        }
      }
    });
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      if (timer) window.clearTimeout(timer);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer.disconnect();
    };
  }, [location.pathname, location.search]);

  return null;
}
