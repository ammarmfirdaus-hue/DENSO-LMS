import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

let nextModalZIndex = 50;
const openModalStack = [];
let savedBodyOverflow = null;

/**
 * Accessible Modal Dialog component (design.md dialog shadow + 12px radius + clean hairline header).
 * Mendukung nested/chained modal secara otomatis melalui portal + dynamic z-index stack.
 */
export default function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidth = 'lg',
  size,
  children,
  closeOnBackdrop = true,
  className = ''
}) {
  const modalId = useId();
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [zIndex, setZIndex] = useState(50);

  useLayoutEffect(() => {
    if (!isOpen) return undefined;

    if (!openModalStack.includes(modalId)) {
      openModalStack.push(modalId);
    }
    nextModalZIndex += 10;
    setZIndex(nextModalZIndex);

    if (openModalStack.length === 1) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    return () => {
      const idx = openModalStack.indexOf(modalId);
      if (idx !== -1) openModalStack.splice(idx, 1);
      if (openModalStack.length === 0) {
        nextModalZIndex = 50;
        document.body.style.overflow = savedBodyOverflow ?? '';
        savedBodyOverflow = null;
      }
    };
  }, [isOpen, modalId]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && openModalStack[openModalStack.length - 1] === modalId) {
        e.stopPropagation();
        onCloseRef.current?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, modalId]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-2xl',
    xl: 'max-w-3xl',
    '2xl': 'max-w-4xl',
    '3xl': 'max-w-5xl',
    '4xl': 'max-w-6xl',
    '5xl': 'max-w-7xl',
    '6xl': 'max-w-7xl'
  };
  const resolvedSizeKey = String(size || maxWidth || 'lg').replace(/^max-w-/, '');
  const titleId = `modal-headline-${modalId}`;

  const handleBackdropClick = (e) => {
    if (closeOnBackdrop && e.target === e.currentTarget) {
      onClose();
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 flex items-center justify-center overflow-y-auto bg-black/55 p-3 sm:p-6 backdrop-blur-xs transition-opacity duration-200"
      style={{ zIndex }}
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        ref={dialogRef}
        className={`my-auto flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-2xl border border-outline bg-white text-on-surface shadow-[0_20px_25px_rgba(0,0,0,0.12),0_8px_10px_rgba(0,0,0,0.06)] transition-all dark:border-slate-700/80 dark:bg-[#171e29] dark:text-slate-100 ${
          maxWidthClasses[resolvedSizeKey] || maxWidthClasses.lg
        } ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between border-b border-outline/60 bg-surface-low/50 px-6 py-4 sm:px-7 dark:border-slate-700/70 dark:bg-slate-800/40">
          <div className="min-w-0 pr-4">
            <h2
              id={titleId}
              className="text-lg font-bold tracking-tight text-on-surface dark:text-slate-100"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-xs text-muted sm:text-sm dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClose}
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-outline/80 text-muted transition hover:bg-surface-low hover:text-on-surface dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Tutup dialog"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 sm:p-7">
          {children}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
