import { useCallback, useEffect, useRef, useState } from 'react';

// Safe localStorage JSON read/write/remove helpers (swallow quota and private-mode errors).
function readStoredDraft(storageKey) {
  if (!storageKey || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredDraft(storageKey, value) {
  if (!storageKey || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    /* ignore storage quota or private-mode errors */
  }
}

function removeStoredDraft(storageKey) {
  if (!storageKey || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    /* ignore */
  }
}

// Persists and restores form draft state in localStorage across page refreshes.
export default function usePersistentDraft(storageKey, getInitialValue) {
  const initialFactoryRef = useRef(getInitialValue);
  initialFactoryRef.current = getInitialValue;

  const [hasSavedDraft, setHasSavedDraft] = useState(() => Boolean(readStoredDraft(storageKey)));

  const [draft, setDraftState] = useState(() => {
    const defaults =
      typeof initialFactoryRef.current === 'function'
        ? initialFactoryRef.current()
        : initialFactoryRef.current;
    const saved = readStoredDraft(storageKey);
    if (!saved) return defaults;
    if (Array.isArray(defaults)) return Array.isArray(saved) ? saved : defaults;
    return { ...defaults, ...saved };
  });

  useEffect(() => {
    if (!storageKey) return;
    writeStoredDraft(storageKey, draft);
  }, [storageKey, draft]);

  const setDraft = useCallback((updater) => {
    setDraftState((prev) => {
      const next =
        typeof updater === 'function'
          ? updater(prev)
          : updater && typeof updater === 'object' && !Array.isArray(updater)
            ? { ...prev, ...updater }
            : updater;
      return next;
    });
    setHasSavedDraft(true);
  }, []);

  const clearDraft = useCallback(() => {
    removeStoredDraft(storageKey);
    setHasSavedDraft(false);
    const defaults =
      typeof initialFactoryRef.current === 'function'
        ? initialFactoryRef.current()
        : initialFactoryRef.current;
    setDraftState(defaults);
  }, [storageKey]);

  return [draft, setDraft, clearDraft, hasSavedDraft];
}

