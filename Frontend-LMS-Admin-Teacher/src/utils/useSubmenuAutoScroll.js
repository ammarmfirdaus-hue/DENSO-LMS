import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

// Maps the current location hash or /materials?view=published query to a scroll target element ID.
function resolveTargetId(location) {
  const rawHash = location.hash ? location.hash.replace(/^#/, '').trim() : '';
  if (rawHash) return rawHash;

  if (location.pathname === '/materials') {
    const view = new URLSearchParams(location.search).get('view');
    if (view === 'published') return 'published-materials-section';
  }
  return '';
}

function scrollPageToTopInstant() {
  if (typeof window === 'undefined') return;
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  if (document.documentElement) document.documentElement.scrollTop = 0;
  if (document.body) document.body.scrollTop = 0;
}

// Smoothly scrolls to an element by ID; returns false if it is not yet mounted.
export function scrollToTargetById(targetId) {
  if (!targetId) return false;
  const el = document.getElementById(targetId);
  if (!el) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return true;
}

// Tracks explicit submenu hash targets for filter links, or jumps immediately to top on normal page navigation.
export default function useSubmenuAutoScroll() {
  const location = useLocation();
  const prevPathnameRef = useRef(location.pathname);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useEffect(() => {
    const targetId = resolveTargetId(location);
    const pathnameChanged = prevPathnameRef.current !== location.pathname;
    prevPathnameRef.current = location.pathname;

    if (!targetId) {
      if (pathnameChanged) {
        scrollPageToTopInstant();
        const raf = window.requestAnimationFrame(scrollPageToTopInstant);
        return () => window.cancelAnimationFrame(raf);
      }
      return undefined;
    }

    let cancelled = false;
    let mutationObserver = null;
    let resizeObserver = null;
    let settleTimer = null;
    let rafId = 0;
    let scrollScheduled = false;
    let scrollCommandIssued = false;

    const cleanup = () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (settleTimer) window.clearTimeout(settleTimer);
      mutationObserver?.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('wheel', cleanup);
      window.removeEventListener('touchstart', cleanup);
    };

    const alignTarget = () => {
      if (cancelled) return false;
      const el = document.getElementById(targetId);
      if (!el) return false;
      const desiredTop = 80; // Matches scroll-mt-20 clearance under 64px sticky header
      const { top } = el.getBoundingClientRect();
      if (
        Math.abs(top - desiredTop) > 24 &&
        !scrollScheduled &&
        !scrollCommandIssued
      ) {
        scrollScheduled = true;
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(() => {
          if (cancelled) return;
          scrollCommandIssued = true;
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
      return true;
    };

    alignTarget();

    window.addEventListener('wheel', cleanup, { passive: true, once: true });
    window.addEventListener('touchstart', cleanup, { passive: true, once: true });

    mutationObserver = new MutationObserver(() => alignTarget());
    mutationObserver.observe(document.body, { childList: true, subtree: true });

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => alignTarget());
      resizeObserver.observe(document.body);
    }

    settleTimer = window.setTimeout(cleanup, 1500);

    return cleanup;
  }, [location]);
}
