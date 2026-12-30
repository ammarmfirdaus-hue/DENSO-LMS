let nextModalZIndex = 50;
const openModalStack = [];
const activeCloseHandlers = new Map();
const layerContainers = new Map();
let savedBodyOverflow = null;
let savedBodyOverscroll = null;
let savedHtmlOverflow = null;
let savedHtmlOverscroll = null;
let savedActiveElement = null;
let rootWasInert = false;
let keydownBound = false;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled]):not([tabindex="-1"])',
  'input:not([disabled]):not([type="hidden"]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getTopLayerId() {
  return openModalStack.length ? openModalStack.at(-1) : null;
}

function isSweetAlertOpen() {
  return typeof document !== 'undefined' && Boolean(document.querySelector('.swal2-container'));
}

function setNodeInert(el, inert) {
  if (!el) return;
  if ('inert' in el) el.inert = inert;
  if (inert) {
    el.setAttribute('aria-hidden', 'true');
    el.dataset.dlsInert = 'true';
  } else if (el.dataset.dlsInert === 'true') {
    el.removeAttribute('aria-hidden');
    delete el.dataset.dlsInert;
  }
}

function syncRootInteractivity(rootEl, topContainer) {
  if (!rootEl) return;
  const containsTop = topContainer ? rootEl.contains(topContainer) : false;
  if (!containsTop) {
    rootWasInert = true;
    setNodeInert(rootEl, true);
  } else if (rootWasInert) {
    setNodeInert(rootEl, false);
    rootWasInert = false;
  }
}

// Locks background #root and lower stacked modals with inert so focus/clicks/scroll stay inside the active modal.
function syncBackgroundInteractivity() {
  if (typeof document === 'undefined') return;
  const rootEl = document.getElementById('root');
  const topId = getTopLayerId();

  if (!topId) {
    if (rootEl && rootWasInert) {
      setNodeInert(rootEl, false);
      rootWasInert = false;
    }
    return;
  }

  syncRootInteractivity(rootEl, layerContainers.get(topId) || null);

  for (const id of openModalStack) {
    const container = layerContainers.get(id);
    if (container) setNodeInert(container, id !== topId);
  }
}

function trapFocusInTopModal(event) {
  if (isSweetAlertOpen()) return;
  const topId = getTopLayerId();
  if (!topId) return;
  const container = layerContainers.get(topId);
  if (!container) return;
  const scope = container.matches?.('dialog, [role="dialog"]')
    ? container
    : container.querySelector('dialog, [role="dialog"]') || container;

  const focusables = Array.from(scope.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
    if (el.offsetParent === null && el.getClientRects().length === 0) return false;
    return true;
  });

  if (!focusables.length) {
    event.preventDefault();
    scope.focus?.();
    return;
  }

  const first = focusables[0];
  const last = focusables.at(-1);
  const active = document.activeElement;
  if (!scope.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
    return;
  }
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

function handleGlobalKeyDown(event) {
  if (openModalStack.length === 0) return;
  if (event.key === 'Tab') {
    trapFocusInTopModal(event);
    return;
  }
  if (event.key !== 'Escape') return;
  if (isSweetAlertOpen()) return;
  const topId = getTopLayerId();
  const onClose = activeCloseHandlers.get(topId);
  if (typeof onClose === 'function') {
    event.stopPropagation();
    onClose();
  }
}

/**
 * Registers an open modal on the shared z-index, scroll-lock, inert background, focus-trap, and Escape stack.
 * Ensures stacked modals (e.g., notification popups over other dialogs) never leak background scroll/actions.
 */
export function registerModalLayer(modalId, onClose, minZIndex = 0, containerEl = null) {
  if (!modalId) {
    return {
      zIndex: Math.max(50, minZIndex),
      updateCloseHandler() {},
      setContainer() {},
      cleanup() {},
    };
  }

  if (typeof onClose === 'function') {
    activeCloseHandlers.set(modalId, onClose);
  }
  if (containerEl) {
    layerContainers.set(modalId, containerEl);
  }
  if (!openModalStack.includes(modalId)) {
    openModalStack.push(modalId);
  }
  nextModalZIndex = Math.max(nextModalZIndex + 10, minZIndex || 60);
  const assignedZ = nextModalZIndex;

  if (typeof document !== 'undefined') {
    if (openModalStack.length === 1) {
      savedActiveElement = document.activeElement;
      savedBodyOverflow = document.body.style.overflow;
      savedBodyOverscroll = document.body.style.overscrollBehavior;
      savedHtmlOverflow = document.documentElement.style.overflow;
      savedHtmlOverscroll = document.documentElement.style.overscrollBehavior;
      document.body.style.overflow = 'hidden';
      document.body.style.overscrollBehavior = 'none';
      document.documentElement.style.overflow = 'hidden';
      document.documentElement.style.overscrollBehavior = 'none';
      document.documentElement.dataset.modalOpen = 'true';
    }
    if (!keydownBound) {
      window.addEventListener('keydown', handleGlobalKeyDown, true);
      keydownBound = true;
    }
    syncBackgroundInteractivity();
  }

  return {
    zIndex: assignedZ,
    updateCloseHandler(nextHandler) {
      if (typeof nextHandler === 'function') {
        activeCloseHandlers.set(modalId, nextHandler);
      }
    },
    setContainer(nextContainer) {
      if (nextContainer) {
        layerContainers.set(modalId, nextContainer);
      } else {
        layerContainers.delete(modalId);
      }
      syncBackgroundInteractivity();
    },
    cleanup() {
      const container = layerContainers.get(modalId);
      if (container) setNodeInert(container, false);
      layerContainers.delete(modalId);

      const idx = openModalStack.indexOf(modalId);
      if (idx !== -1) openModalStack.splice(idx, 1);
      activeCloseHandlers.delete(modalId);

      if (typeof document === 'undefined') return;
      if (openModalStack.length === 0) {
        nextModalZIndex = 50;
        document.body.style.overflow = savedBodyOverflow ?? '';
        document.body.style.overscrollBehavior = savedBodyOverscroll ?? '';
        document.documentElement.style.overflow = savedHtmlOverflow ?? '';
        document.documentElement.style.overscrollBehavior = savedHtmlOverscroll ?? '';
        delete document.documentElement.dataset.modalOpen;
        savedBodyOverflow = null;
        savedBodyOverscroll = null;
        savedHtmlOverflow = null;
        savedHtmlOverscroll = null;
        if (keydownBound) {
          window.removeEventListener('keydown', handleGlobalKeyDown, true);
          keydownBound = false;
        }
        syncBackgroundInteractivity();
        const prevEl = savedActiveElement;
        savedActiveElement = null;
        if (prevEl && document.contains(prevEl) && typeof prevEl.focus === 'function') {
          try {
            prevEl.focus({ preventScroll: true });
          } catch {
            /* ignore */
          }
        }
      } else {
        syncBackgroundInteractivity();
      }
    },
  };
}

export function getOpenModalCount() {
  return openModalStack.length;
}
