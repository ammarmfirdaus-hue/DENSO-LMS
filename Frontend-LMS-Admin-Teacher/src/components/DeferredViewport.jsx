import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';

// Defers mounting heavy below-the-fold sections (charts, secondary widgets) until scrolled near the viewport.
export default function DeferredViewport({
  children,
  fallback = null,
  rootMargin = '220px 0px',
  minHeight = 260,
  className = '',
}) {
  const [visible, setVisible] = useState(
    () => typeof window === 'undefined' || typeof IntersectionObserver === 'undefined'
  );
  const hostRef = useRef(null);

  useEffect(() => {
    if (visible) return undefined;
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible, rootMargin]);

  if (visible) return children;
  return (
    <div
      ref={hostRef}
      className={className}
      style={minHeight ? { minHeight: typeof minHeight === 'number' ? `${minHeight}px` : minHeight } : undefined}
      aria-busy="true"
    >
      {fallback || <div className="h-full min-h-[inherit] w-full animate-pulse rounded-xl bg-surface-container/80" />}
    </div>
  );
}

DeferredViewport.propTypes = {
  children: PropTypes.node,
  fallback: PropTypes.node,
  rootMargin: PropTypes.string,
  minHeight: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  className: PropTypes.string,
};
