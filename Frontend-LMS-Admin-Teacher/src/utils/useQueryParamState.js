import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

// Syncs a page filter state with a URL query param (replacing history and omitting the default value).
export function useQueryParamState(key, defaultValue = 'all') {
  const [searchParams, setSearchParams] = useSearchParams();
  const value = searchParams.get(key) || defaultValue;

  const setValue = useCallback(
    (nextValue) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!nextValue || nextValue === defaultValue) {
            next.delete(key);
          } else {
            next.set(key, nextValue);
          }
          return next;
        },
        { replace: true }
      );
    },
    [key, defaultValue, setSearchParams]
  );

  return [value, setValue];
}

