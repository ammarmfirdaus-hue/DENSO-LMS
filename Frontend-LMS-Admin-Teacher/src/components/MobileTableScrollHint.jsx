import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const SESSION_PREFIX = 'dls_tbl_nudge_v1:';

function isMobileViewport() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Skips empty, colspan placeholder, or skeleton-only tables when deciding whether to nudge.
function hasRealTableRows(table) {
  if (!table || table.closest('[aria-hidden="true"]')) return false;
  const rows = table.querySelectorAll('tbody tr');
  if (!rows.length) return false;
  if (rows.length === 1) {
    const firstTd = rows[0].querySelector('td');
    if (firstTd?.hasAttribute('colspan')) return false;
    if (rows[0].querySelector('.animate-pulse, .dls-skel-box')) return false;
  }
  const visibleSkeletonOnly = Array.from(rows).every((r) => Boolean(r.querySelector('.dls-skel-box')));
  if (visibleSkeletonOnly) return false;
  return true;
}

function findScrollContainer(table) {
  let node = table.parentElement;
  for (let depth = 0; depth < 3 && node && node !== document.body; depth += 1) {
    const style = window.getComputedStyle(node);
    const ox = style.overflowX;
    if (ox === 'auto' || ox === 'scroll' || node.classList.contains('overflow-x-auto')) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

function getTableSessionKey(table, wrap, pathname) {
  const dialog = table.closest('[role="dialog"]');
  const dialogTitle = dialog
    ? String(dialog.querySelector('h1,h2,h3')?.textContent || 'modal')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 36)
    : '';
  const explicitLabel = wrap.getAttribute('aria-label') || table.getAttribute('aria-label') || '';
  const headers = Array.from(table.querySelectorAll('thead th'))
    .slice(0, 3)
    .map((th) =>
      String(th.textContent || '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .join('|')
    .slice(0, 60);
  const sig = explicitLabel || headers || 'table';
  const dialogPart = dialogTitle ? `|${dialogTitle}` : '';
  return `${SESSION_PREFIX}${pathname}${dialogPart}::${sig}`;
}

function showFloatingHintPill(wrap) {
  if (typeof document === 'undefined' || !wrap?.isConnected) return () => {};
  const rect = wrap.getBoundingClientRect();
  if (rect.width < 120 || rect.height < 40) return () => {};

  const pill = document.createElement('div');
  pill.setAttribute('aria-hidden', 'true');
  pill.className = 'dls-mobile-table-hint-pill';
  pill.textContent = '↔ Geser tabel';
  const top = Math.max(68, Math.min(window.innerHeight - 84, rect.top + 8));
  const right = Math.max(12, window.innerWidth - rect.right + 10);
  pill.style.top = `${Math.round(top)}px`;
  pill.style.right = `${Math.round(right)}px`;
  document.body.appendChild(pill);

  let removed = false;
  const cleanup = () => {
    if (removed) return;
    removed = true;
    pill.classList.add('is-fading');
    window.setTimeout(() => pill.remove(), 240);
  };

  const timer = window.setTimeout(cleanup, 1750);
  return () => {
    window.clearTimeout(timer);
    cleanup();
  };
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Runs a single gentle horizontal scroll peek + floating pill hint; cancels immediately on user input.
function runOneTimeNudge(wrap) {
  const maxScroll = wrap.scrollWidth - wrap.clientWidth;
  if (maxScroll <= 12 || wrap.scrollLeft > 4) return;

  const dismissPill = showFloatingHintPill(wrap);
  if (prefersReducedMotion()) return;

  const targetX = Math.min(58, maxScroll);
  const prevBehavior = wrap.style.scrollBehavior;
  wrap.style.scrollBehavior = 'auto';

  let rafId = 0;
  let cancelled = false;
  const startWait = 200;
  const forwardMs = 420;
  const pauseMs = 170;
  const backMs = 420;
  const t0 = performance.now();

  const stop = () => {
    if (cancelled) return;
    cancelled = true;
    if (rafId) cancelAnimationFrame(rafId);
    wrap.style.scrollBehavior = prevBehavior;
    wrap.removeEventListener('touchstart', stop, true);
    wrap.removeEventListener('pointerdown', stop, true);
    wrap.removeEventListener('wheel', stop, true);
    dismissPill();
  };

  wrap.addEventListener('touchstart', stop, { passive: true, capture: true });
  wrap.addEventListener('pointerdown', stop, { passive: true, capture: true });
  wrap.addEventListener('wheel', stop, { passive: true, capture: true });

  const step = (now) => {
    if (cancelled || !wrap.isConnected) {
      stop();
      return;
    }
    const elapsed = now - t0;
    if (elapsed < startWait) {
      rafId = requestAnimationFrame(step);
      return;
    }
    const animTime = elapsed - startWait;
    if (animTime < forwardMs) {
      wrap.scrollLeft = targetX * easeInOutCubic(animTime / forwardMs);
      rafId = requestAnimationFrame(step);
      return;
    }
    if (animTime < forwardMs + pauseMs) {
      wrap.scrollLeft = targetX;
      rafId = requestAnimationFrame(step);
      return;
    }
    const backTime = animTime - forwardMs - pauseMs;
    if (backTime < backMs) {
      wrap.scrollLeft = targetX * (1 - easeInOutCubic(backTime / backMs));
      rafId = requestAnimationFrame(step);
      return;
    }
    wrap.scrollLeft = 0;
    wrap.style.scrollBehavior = prevBehavior;
    wrap.removeEventListener('touchstart', stop, true);
    wrap.removeEventListener('pointerdown', stop, true);
    wrap.removeEventListener('wheel', stop, true);
  };

  rafId = requestAnimationFrame(step);
}

// Adds a right-edge scroll shadow and one-time nudge hint on horizontally overflowing mobile tables.
export default function MobileTableScrollHint() {
  const location = useLocation();

  useEffect(() => {
    const observers = new Map();
    const scrollHandlers = new Map();

    const updateScrollEdgeIndicator = (wrap) => {
      if (!wrap?.isConnected) return;
      const canScrollRight = isMobileViewport() && wrap.scrollWidth - wrap.clientWidth - wrap.scrollLeft > 8;
      if (canScrollRight) {
        wrap.dataset.dlsCanScrollRight = 'true';
      } else {
        delete wrap.dataset.dlsCanScrollRight;
      }
    };

    const evaluateTable = (table) => {
      const wrap = findScrollContainer(table);
      if (!wrap) return;

      if (!scrollHandlers.has(wrap)) {
        const onScroll = () => updateScrollEdgeIndicator(wrap);
        wrap.addEventListener('scroll', onScroll, { passive: true });
        scrollHandlers.set(wrap, onScroll);
      }

      updateScrollEdgeIndicator(wrap);

      if (!isMobileViewport()) return;
      if (!hasRealTableRows(table)) return;
      if (wrap.scrollWidth <= wrap.clientWidth + 12) return;
      if (wrap.dataset.dlsTableNudged === '1') return;

      const sKey = getTableSessionKey(table, wrap, location.pathname);
      try {
        if (window.sessionStorage.getItem(sKey) === '1') {
          wrap.dataset.dlsTableNudged = '1';
          return;
        }
      } catch {}

      if (observers.has(wrap)) return;

      const triggerNudge = () => {
        if (!wrap.isConnected || !isMobileViewport()) return;
        if (!hasRealTableRows(table) || wrap.scrollWidth <= wrap.clientWidth + 12) return;
        if (wrap.dataset.dlsTableNudged === '1') return;
        wrap.dataset.dlsTableNudged = '1';
        try {
          window.sessionStorage.setItem(sKey, '1');
        } catch {}
        runOneTimeNudge(wrap);
      };

      if (typeof IntersectionObserver !== 'undefined') {
        const io = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting && entry.intersectionRatio >= 0.2) {
                io.disconnect();
                observers.delete(wrap);
                triggerNudge();
                break;
              }
            }
          },
          { threshold: [0.2] }
        );
        observers.set(wrap, io);
        io.observe(wrap);
      } else {
        triggerNudge();
      }
    };

    const scanTables = () => {
      document.querySelectorAll('table').forEach(evaluateTable);
    };

    let scanTimer = null;
    const scheduleScan = () => {
      if (scanTimer) window.clearTimeout(scanTimer);
      scanTimer = window.setTimeout(scanTables, 90);
    };

    scanTables();
    const t1 = window.setTimeout(scanTables, 280);
    const t2 = window.setTimeout(scanTables, 750);

    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.addedNodes?.length || m.type === 'childList') {
          scheduleScan();
          break;
        }
      }
    });
    if (document.body) {
      mo.observe(document.body, { childList: true, subtree: true });
    }

    window.addEventListener('resize', scheduleScan, { passive: true });

    return () => {
      if (scanTimer) window.clearTimeout(scanTimer);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      mo.disconnect();
      window.removeEventListener('resize', scheduleScan);
      observers.forEach((io) => io.disconnect());
      observers.clear();
      scrollHandlers.forEach((fn, wrap) => wrap.removeEventListener('scroll', fn));
      scrollHandlers.clear();
    };
  }, [location.pathname, location.search]);

  return null;
}
