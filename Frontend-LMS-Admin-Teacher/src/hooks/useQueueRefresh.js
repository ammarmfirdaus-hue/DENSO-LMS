import { useEffect, useRef } from 'react';

// Subscribes to queue item & settlement events, debouncing per-item refreshes and triggering an immediate final sync on settle.
export function useQueueRefresh(onRefresh, { includeItemSettled = true, itemDebounceMs = 240 } = {}) {
  const refreshRef = useRef(onRefresh);

  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    let itemTimer = null;

    const handleItemSettled = () => {
      if (!includeItemSettled) return;
      if (itemTimer) clearTimeout(itemTimer);
      itemTimer = setTimeout(() => {
        itemTimer = null;
        void refreshRef.current?.();
      }, itemDebounceMs);
    };

    const handleSettled = () => {
      if (itemTimer) {
        clearTimeout(itemTimer);
        itemTimer = null;
      }
      void refreshRef.current?.();
    };

    window.addEventListener('dls_job_settled', handleSettled);
    if (includeItemSettled) {
      window.addEventListener('dls_job_item_settled', handleItemSettled);
    }

    return () => {
      if (itemTimer) clearTimeout(itemTimer);
      window.removeEventListener('dls_job_settled', handleSettled);
      if (includeItemSettled) {
        window.removeEventListener('dls_job_item_settled', handleItemSettled);
      }
    };
  }, [includeItemSettled, itemDebounceMs]);
}
