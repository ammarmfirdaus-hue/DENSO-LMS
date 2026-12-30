import { useEffect } from 'react';

// Automatically clears a transient inline notice or success message after delayMs (default 5000ms).
export default function useAutoClear(value, clearFn, delayMs = 5000) {
  useEffect(() => {
    if (!value) return undefined;
    const timer = window.setTimeout(() => clearFn(''), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, clearFn, delayMs]);
}
