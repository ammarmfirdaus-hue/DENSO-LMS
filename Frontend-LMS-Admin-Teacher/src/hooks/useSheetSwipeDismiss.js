import { useCallback, useEffect, useRef } from 'react';

const DISMISS_DISTANCE_MIN = 110;
const DISMISS_HEIGHT_RATIO = 0.28;
const DISMISS_VELOCITY_THRESHOLD = 0.55; // px/ms
const FLICK_MIN_DISTANCE = 40;
const SETTLE_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const INTERACTIVE_EXCLUDE =
  'button, a, input, select, textarea, label, [contenteditable="true"], .tox-tinymce, [data-no-swipe="true"]';

function setInlineStyles(el, styles) {
  if (!el) return;
  for (const [prop, val] of Object.entries(styles)) {
    el.style[prop] = val;
  }
}

function findScrollableAncestor(target, boundary) {
  let el = target;
  while (el && el !== boundary) {
    if (el.nodeType === 1) {
      const style = window.getComputedStyle(el);
      const canScrollY = /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
      if (canScrollY) return el;
    }
    el = el.parentElement;
  }
  return null;
}

/**
 * Vaul-inspired swipe-down-to-dismiss gesture for modals & mobile bottom sheets.
 * Mutates DOM transform/opacity directly during drags to avoid React re-renders per frame.
 */
export default function useSheetSwipeDismiss({ enabled = true, panelRef, backdropRef, onClose }) {
  const onCloseRef = useRef(onClose);
  const closeTimerRef = useRef(null);
  const dragStateRef = useRef({
    active: false,
    pointerId: null,
    startY: 0,
    startX: 0,
    lastY: 0,
    lastTime: 0,
    velocity: 0,
    offsetY: 0,
    lockedAxis: null,
  });

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(
    () => () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    },
    []
  );

  const resetStyles = useCallback(
    (animate = false) => {
      setInlineStyles(panelRef?.current, {
        transition: animate ? `transform 260ms ${SETTLE_EASE}` : '',
        transform: animate ? 'translate3d(0, 0, 0)' : '',
        willChange: animate ? 'transform' : '',
      });
      setInlineStyles(backdropRef?.current, {
        transition: animate ? `opacity 260ms ${SETTLE_EASE}` : '',
        opacity: animate ? '1' : '',
      });
      if (animate) {
        window.setTimeout(() => {
          if (dragStateRef.current.active) return;
          setInlineStyles(panelRef?.current, { transition: '', transform: '', willChange: '' });
          setInlineStyles(backdropRef?.current, { transition: '', opacity: '' });
        }, 280);
      }
    },
    [panelRef, backdropRef]
  );

  const dismissAnimated = useCallback(() => {
    const panel = panelRef?.current;
    if (!panel) {
      onCloseRef.current?.();
      return;
    }
    setInlineStyles(panel, {
      transition: `transform 220ms ${SETTLE_EASE}`,
      transform: 'translate3d(0, 100%, 0)',
    });
    setInlineStyles(backdropRef?.current, {
      transition: `opacity 220ms ${SETTLE_EASE}`,
      opacity: '0',
    });
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current?.();
    }, 210);
  }, [panelRef, backdropRef]);

  const canStartDrag = useCallback(
    (target, panel, pointerType) => {
      if (!enabled || !panel || !target) return false;
      const onHandle = Boolean(target.closest?.('[data-sheet-handle="true"]'));
      if (onHandle) return true;
      const onHeader = Boolean(target.closest?.('[data-sheet-header="true"]'));
      if (onHeader) return !target.closest?.(INTERACTIVE_EXCLUDE);
      // Body drag-to-dismiss only activates on touch when nested scroll containers are already at top.
      if (pointerType !== 'touch') return false;
      if (target.closest?.(INTERACTIVE_EXCLUDE)) return false;
      const scroller = findScrollableAncestor(target, panel);
      if (scroller && scroller.scrollTop > 1) return false;
      return true;
    },
    [enabled]
  );

  useEffect(() => {
    const panel = panelRef?.current;
    if (!enabled || !panel) return undefined;

    const handlePointerDown = (event) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      if (!canStartDrag(event.target, panel, event.pointerType)) return;

      const state = dragStateRef.current;
      state.active = true;
      state.pointerId = event.pointerId;
      state.startY = event.clientY;
      state.startX = event.clientX;
      state.lastY = event.clientY;
      state.lastTime = performance.now();
      state.velocity = 0;
      state.offsetY = 0;
      state.lockedAxis = null;
      panel.style.willChange = 'transform';
    };

    const handlePointerMove = (event) => {
      const state = dragStateRef.current;
      if (!state.active || event.pointerId !== state.pointerId) return;

      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;

      if (!state.lockedAxis) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        state.lockedAxis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x';
        if (state.lockedAxis === 'x' || (dy < 0 && !event.target?.closest?.('[data-sheet-handle="true"]'))) {
          state.active = false;
          panel.style.willChange = '';
          return;
        }
      }

      if (state.lockedAxis !== 'y') return;
      if (event.cancelable) event.preventDefault();

      const now = performance.now();
      const dt = Math.max(1, now - state.lastTime);
      state.velocity = (event.clientY - state.lastY) / dt;
      state.lastY = event.clientY;
      state.lastTime = now;

      // Subtle rubber-band resistance above 0; 1:1 follow when dragging downward.
      const offset = dy >= 0 ? dy : Math.max(-24, dy * 0.18);
      state.offsetY = offset;

      panel.style.transition = 'none';
      panel.style.transform = `translate3d(0, ${offset}px, 0)`;

      const backdrop = backdropRef?.current;
      if (backdrop && dy >= 0) {
        const sheetH = Math.max(240, panel.getBoundingClientRect().height || 480);
        const progress = Math.min(1, dy / (sheetH * 0.9));
        backdrop.style.transition = 'none';
        backdrop.style.opacity = String(Math.max(0.15, 1 - progress * 0.85));
      }
    };

    const finishDrag = (event) => {
      const state = dragStateRef.current;
      if (!state.active || (event && event.pointerId !== state.pointerId)) return;
      const { offsetY, velocity } = state;
      state.active = false;
      state.pointerId = null;
      state.lockedAxis = null;

      const sheetH = Math.max(240, panel.getBoundingClientRect().height || 480);
      const distanceThreshold = Math.min(DISMISS_DISTANCE_MIN, sheetH * DISMISS_HEIGHT_RATIO);
      const shouldDismiss =
        offsetY >= distanceThreshold || (velocity > DISMISS_VELOCITY_THRESHOLD && offsetY > FLICK_MIN_DISTANCE);

      if (shouldDismiss) {
        dismissAnimated();
      } else if (offsetY !== 0) {
        resetStyles(true);
      } else {
        resetStyles(false);
      }
    };

    panel.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);

    return () => {
      panel.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, [enabled, panelRef, backdropRef, canStartDrag, dismissAnimated, resetStyles]);

  return { dismissAnimated };
}
