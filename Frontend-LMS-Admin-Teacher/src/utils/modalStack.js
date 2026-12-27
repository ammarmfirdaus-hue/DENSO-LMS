let nextModalZIndex = 50;
const openModalStack = [];
const activeCloseHandlers = new Map();
let savedBodyOverflow = null;
let keydownBound = false;

function handleGlobalKeyDown(event) {
  if (event.key !== 'Escape' || openModalStack.length === 0) return;
  const topId = openModalStack[openModalStack.length - 1];
  const onClose = activeCloseHandlers.get(topId);
  if (typeof onClose === 'function') {
    event.stopPropagation();
    onClose();
  }
}

/**
 * Registers an open modal on the shared z-index, scroll-lock, and Escape stack.
 * Ensures stacked modals (e.g., notification popups over other dialogs) never
 * leak body scroll locks or trigger duplicate Escape closes.
 */
export function registerModalLayer(modalId, onClose, minZIndex = 0) {
  if (!modalId) return { zIndex: Math.max(50, minZIndex), cleanup: () => {} };

  if (typeof onClose === 'function') {
    activeCloseHandlers.set(modalId, onClose);
  }
  if (!openModalStack.includes(modalId)) {
    openModalStack.push(modalId);
  }
  nextModalZIndex = Math.max(nextModalZIndex + 10, minZIndex || 60);
  const assignedZ = nextModalZIndex;

  if (typeof document !== 'undefined') {
    if (openModalStack.length === 1) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    if (!keydownBound) {
      document.addEventListener('keydown', handleGlobalKeyDown, true);
      keydownBound = true;
    }
  }

  return {
    zIndex: assignedZ,
    updateCloseHandler(nextHandler) {
      if (typeof nextHandler === 'function') {
        activeCloseHandlers.set(modalId, nextHandler);
      }
    },
    cleanup() {
      const idx = openModalStack.indexOf(modalId);
      if (idx !== -1) openModalStack.splice(idx, 1);
      activeCloseHandlers.delete(modalId);

      if (typeof document !== 'undefined' && openModalStack.length === 0) {
        nextModalZIndex = 50;
        document.body.style.overflow = savedBodyOverflow ?? '';
        savedBodyOverflow = null;
        if (keydownBound) {
          document.removeEventListener('keydown', handleGlobalKeyDown, true);
          keydownBound = false;
        }
      }
    },
  };
}

export function getOpenModalCount() {
  return openModalStack.length;
}

