import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { topProgress } from '../utils/topProgress';

// Browser-style red top progress bar paced by real navigation, lazy-chunk, and API request latency.
export default function TopProgressBar() {
  const [state, setState] = useState({ visible: false, progress: 0, completing: false });
  const location = useLocation();
  const isFirstRender = useRef(true);

  useEffect(() => topProgress.subscribe(setState), []);

  // Track initial document load until the browser emits window load.
  useEffect(() => {
    if (typeof document === 'undefined' || document.readyState === 'complete') return undefined;
    const token = topProgress.start({ immediate: true, measureLatency: true });
    const finish = () => topProgress.done(token);
    window.addEventListener('load', finish, { once: true });
    return () => {
      window.removeEventListener('load', finish);
      topProgress.done(token);
    };
  }, []);

  // Attach a short grace window on route change so real lazy-chunk & API fetches drive completion.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    topProgress.beginTransition(120, { immediate: false });
  }, [location.pathname, location.search]);

  const scale = Math.max(0, Math.min(1, Number(state.progress || 0) / 100));

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[9999] h-[3px] overflow-hidden"
      style={{
        opacity: state.visible ? 1 : 0,
        transition: state.visible ? 'opacity 100ms ease-out' : 'opacity 190ms ease-out',
      }}
    >
      <div
        className="h-full w-full rounded-r-full"
        style={{
          transform: `scaleX(${scale})`,
          transformOrigin: 'left center',
          willChange: 'transform',
          background: 'linear-gradient(90deg, #991b1b 0%, #d71920 65%, #f87171 100%)',
          boxShadow: '0 0 10px rgba(215, 25, 32, 0.55), 0 0 4px rgba(239, 68, 68, 0.45)',
          transition: state.completing
            ? 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'none',
        }}
      />
    </div>
  );
}
