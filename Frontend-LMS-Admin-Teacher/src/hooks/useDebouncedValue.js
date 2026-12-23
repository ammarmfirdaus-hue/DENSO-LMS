import { useEffect, useState } from 'react';

// Delays propagating rapidly changing values (e.g. search inputs) until input pauses.
export default function useDebouncedValue(value, delay = 150) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
