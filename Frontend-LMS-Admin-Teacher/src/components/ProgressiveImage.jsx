import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';

const MAX_CONCURRENT = 4;
const STAGGER_MS = 40;
const SLOT_TIMEOUT_MS = 10000;
const SESSION_CACHE_KEY = 'dls_admin_img_loaded_v1';
const MAX_TRACKED_URLS = 400;

// Session-scoped URL cache so previously loaded images skip the observer and stagger queue on remount.
const loadedImageUrls = new Set();
try {
  const saved = sessionStorage.getItem(SESSION_CACHE_KEY);
  if (saved) {
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed)) {
      for (const url of parsed) {
        if (typeof url === 'string' && url) loadedImageUrls.add(url);
      }
    }
  }
} catch {
  // Abaikan jika sessionStorage dibatasi
}

function isImageCached(url) {
  return typeof url === 'string' && url.length > 0 && loadedImageUrls.has(url);
}

function markImageCached(url) {
  if (typeof url !== 'string' || !url || url.startsWith('blob:') || url.startsWith('data:')) return;
  if (loadedImageUrls.has(url)) return;
  if (loadedImageUrls.size >= MAX_TRACKED_URLS) {
    const first = loadedImageUrls.values().next().value;
    if (first) loadedImageUrls.delete(first);
  }
  loadedImageUrls.add(url);
  try {
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify([...loadedImageUrls]));
  } catch {
    // Abaikan kuota penuh
  }
}

let activeLoads = 0;
let lastDispatchAt = 0;
let scheduleTimer = null;
const pendingQueue = [];

// Serializes off-cache image loads (max 2 concurrent, 90ms stagger, 10s failsafe slot timeout).
function pumpQueue() {
  if (scheduleTimer) {
    clearTimeout(scheduleTimer);
    scheduleTimer = null;
  }
  while (activeLoads < MAX_CONCURRENT && pendingQueue.length > 0) {
    const now = Date.now();
    const wait = Math.max(0, STAGGER_MS - (now - lastDispatchAt));
    if (wait > 0) {
      scheduleTimer = setTimeout(pumpQueue, wait);
      return;
    }
    const job = pendingQueue.shift();
    if (!job || job.cancelled) continue;
    activeLoads += 1;
    lastDispatchAt = Date.now();
    job.start();
  }
}

function enqueueImageLoad(onStart) {
  const job = {
    cancelled: false,
    settled: false,
    timeoutId: null,
    start() {
      this.timeoutId = setTimeout(() => {
        this.done();
      }, SLOT_TIMEOUT_MS);
      onStart();
    },
    done() {
      if (this.settled) return;
      this.settled = true;
      if (this.timeoutId) {
        clearTimeout(this.timeoutId);
        this.timeoutId = null;
      }
      activeLoads = Math.max(0, activeLoads - 1);
      pumpQueue();
    },
    cancel() {
      this.cancelled = true;
      const idx = pendingQueue.indexOf(this);
      if (idx !== -1) pendingQueue.splice(idx, 1);
      if (!this.settled && this.timeoutId) {
        this.done();
      }
    }
  };
  pendingQueue.push(job);
  pumpQueue();
  return job;
}

// Staggered lazy-loading image wrapper with IntersectionObserver, session cache, and static placeholder.
function createInitialImageState(src, priority) {
  const cached = isImageCached(src);
  const immediate = Boolean(priority || cached);
  return {
    key: `${src || ''}|${priority ? 1 : 0}`,
    inView: immediate || typeof IntersectionObserver === 'undefined',
    allowedSrc: immediate ? src : '',
    loaded: cached,
  };
}

export default function ProgressiveImage({
  src,
  alt = '',
  className = '',
  wrapperClassName = '',
  skeletonClassName = '',
  onError,
  onLoad,
  priority = false,
  ...rest
}) {
  const hostRef = useRef(null);
  const imgRef = useRef(null);
  const jobRef = useRef(null);
  const nextKey = `${src || ''}|${priority ? 1 : 0}`;
  const [imgState, setImgState] = useState(() => createInitialImageState(src, priority));
  if (imgState.key !== nextKey) {
    setImgState(createInitialImageState(src, priority));
  }
  const { inView, allowedSrc, loaded } = imgState;

  // Amati kapan elemen masuk dekat viewport (240px margin) untuk gambar baru
  useEffect(() => {
    if (priority || inView || !src) return undefined;
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const node = hostRef.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.intersectionRatio > 0) {
            setImgState((prev) => ({ ...prev, inView: true }));
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: '240px 0px', threshold: 0.01 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [priority, inView, src]);

  // Masukkan ke antrean pemuatan bertahap hanya jika gambar belum pernah dimuat
  useEffect(() => {
    if (!src || !inView) return undefined;
    if (priority || isImageCached(src)) {
      queueMicrotask(() => setImgState((prev) => (prev.allowedSrc === src ? prev : { ...prev, allowedSrc: src })));
      return undefined;
    }
    const job = enqueueImageLoad(() => {
      setImgState((prev) => ({ ...prev, allowedSrc: src }));
    });
    jobRef.current = job;
    return () => {
      job.cancel();
      if (jobRef.current === job) jobRef.current = null;
    };
  }, [src, inView, priority]);

  // Fast path if the browser already has the image decoded in cache.
  useEffect(() => {
    if (!allowedSrc) return;
    const el = imgRef.current;
    if (el?.complete && el.naturalWidth > 0) {
      queueMicrotask(() => {
        markImageCached(allowedSrc);
        setImgState((prev) => ({ ...prev, loaded: true }));
        jobRef.current?.done();
      });
    }
  }, [allowedSrc]);

  function handleLoad(event) {
    markImageCached(allowedSrc || src);
    setImgState((prev) => ({ ...prev, loaded: true }));
    jobRef.current?.done();
    onLoad?.(event);
  }

  function handleError(event) {
    jobRef.current?.done();
    setImgState((prev) => ({ ...prev, loaded: true }));
    onError?.(event);
  }

  return (
    <span
      ref={hostRef}
      className={`relative block h-full w-full overflow-hidden ${wrapperClassName}`}
    >
      {!loaded && (
        <span
          aria-hidden="true"
          className={`dls-img-skeleton absolute inset-0 block bg-slate-200/80 dark:bg-[#242424]/80 ${skeletonClassName}`}
        />
      )}
      {allowedSrc ? (
        <img
          ref={imgRef}
          src={allowedSrc}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'low'}
          onLoad={handleLoad}
          onError={handleError}
          className={`${className} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          {...rest}
        />
      ) : null}
    </span>
  );
}

ProgressiveImage.propTypes = {
  src: PropTypes.string,
  alt: PropTypes.string,
  className: PropTypes.string,
  wrapperClassName: PropTypes.string,
  skeletonClassName: PropTypes.string,
  onError: PropTypes.func,
  onLoad: PropTypes.func,
  priority: PropTypes.bool,
};

