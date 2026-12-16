import { useEffect, useRef, useState } from 'react';

/**
 * Menampilkan status loading singkat pada area list/tab ketika user berpindah tab,
 * submenu sidebar, atau filter tanpa memengaruhi header/navigasi atau memicu animasi berat.
 */
export function useListTransition(signature, delayMs = 110) {
  const [transitioning, setTransitioning] = useState(false);
  const prevSigRef = useRef(signature);

  useEffect(() => {
    if (prevSigRef.current === signature) return undefined;
    prevSigRef.current = signature;
    setTransitioning(true);
    const timer = setTimeout(() => setTransitioning(false), delayMs);
    return () => clearTimeout(timer);
  }, [signature, delayMs]);

  return transitioning;
}

