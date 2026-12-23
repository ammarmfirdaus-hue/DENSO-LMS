import { useEffect, useRef, useState } from 'react';

// Briefly toggles a loading flag when a tab/filter signature changes to smooth list swaps.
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

