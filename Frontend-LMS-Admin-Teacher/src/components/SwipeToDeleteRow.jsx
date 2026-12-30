import { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Trash2 } from 'lucide-react';

const REVEAL_WIDTH = 96;
const OPEN_THRESHOLD = 48;
const AUTO_DELETE_THRESHOLD = 148;
const MAX_DRAG = 176;

// Reusable swipe-left-to-delete wrapper for mobile touch and desktop pointer drag gestures.
export default function SwipeToDeleteRow({
  children,
  onDelete,
  disabled = false,
  deleteLabel = 'Hapus',
  ariaLabel = 'Hapus item',
  className = '',
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef(null);
  const suppressClickUntilRef = useRef(0);

  if (disabled || typeof onDelete !== 'function') {
    return <div className={className}>{children}</div>;
  }

  const isOpen = offset <= -OPEN_THRESHOLD;

  const handlePointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target?.closest?.('button, a, input, select, textarea, [data-swipe-ignore="true"]')) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startOffset: offset,
      axis: null,
    };
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (drag.axis === null) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        drag.axis = 'y';
        dragRef.current = null;
        return;
      }
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        drag.axis = 'x';
        setDragging(true);
        try {
          event.currentTarget.setPointerCapture?.(event.pointerId);
        } catch {}
      } else {
        return;
      }
    }

    const nextOffset = Math.max(-MAX_DRAG, Math.min(0, drag.startOffset + dx));
    setOffset(nextOffset);
  };

  const settleGesture = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const wasHorizontal = drag.axis === 'x';
    dragRef.current = null;
    setDragging(false);

    if (!wasHorizontal) return;
    suppressClickUntilRef.current = Date.now() + 260;

    if (offset <= -AUTO_DELETE_THRESHOLD) {
      setOffset(0);
      onDelete();
      return;
    }
    setOffset(offset <= -OPEN_THRESHOLD ? -REVEAL_WIDTH : 0);
  };

  const handleClickCapture = (event) => {
    if (event.target?.closest?.('[data-swipe-delete-btn="true"]')) return;
    if (Date.now() < suppressClickUntilRef.current) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (isOpen) {
      event.preventDefault();
      event.stopPropagation();
      setOffset(0);
    }
  };

  return (
    <div
      data-testid="swipe-to-delete-row"
      className={`relative overflow-hidden ${className}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={settleGesture}
      onPointerCancel={settleGesture}
      onClickCapture={handleClickCapture}
    >
      <div
        aria-hidden={!isOpen}
        className={`absolute inset-y-0 right-0 flex w-24 items-center justify-center bg-red-600 transition-opacity dark:bg-red-700 ${
          offset < -4 ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <button
          type="button"
          data-dls-action-ignore="true"
          data-swipe-delete-btn="true"
          tabIndex={isOpen ? 0 : -1}
          aria-label={ariaLabel}
          onClick={(event) => {
            event.stopPropagation();
            setOffset(0);
            onDelete();
          }}
          className="flex size-full cursor-pointer flex-col items-center justify-center gap-1 px-2 text-xs font-bold text-white transition hover:bg-red-700 dark:hover:bg-red-800"
        >
          <Trash2 className="size-4" aria-hidden="true" />
          <span>{deleteLabel}</span>
        </button>
      </div>

      <div
        style={{
          touchAction: 'pan-y',
          transform: offset ? `translate3d(${offset}px, 0, 0)` : undefined,
          transition: dragging ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative bg-surface-lowest dark:bg-[#1a1a1a]"
      >
        {children}
      </div>
    </div>
  );
}

SwipeToDeleteRow.propTypes = {
  children: PropTypes.node,
  onDelete: PropTypes.func,
  disabled: PropTypes.bool,
  deleteLabel: PropTypes.string,
  ariaLabel: PropTypes.string,
  className: PropTypes.string,
};
