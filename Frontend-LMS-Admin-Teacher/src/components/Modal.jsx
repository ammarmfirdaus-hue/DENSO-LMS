import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

let nextModalZIndex = 50;
const openModalStack = [];
let savedBodyOverflow = null;

/**
 * Unified Modern Modal Dialog (Linear × Untitled UI × Dribbble border-first aesthetic).
 * - Crisp white surface (#FFFFFF / #0F172A dark), 14px radius, whisper-thin hairline dividers
 * - Frosted slate backdrop blur(6px) + smooth 170ms entry animation
 * - Automatic nested/stacked modal support via React Portal + dynamic z-index stack
 */
export default function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  eyebrow,
  icon,
  footer,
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
    sm: 'max-w-[440px]',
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
      className="dls-modal-backdrop fixed inset-0 flex items-end justify-center overflow-y-auto p-0 sm:items-center sm:p-6"
      style={{ zIndex }}
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        ref={dialogRef}
        className={`dls-modal-panel my-0 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl rounded-b-none sm:my-auto sm:rounded-[14px] ${
          maxWidthClasses[resolvedSizeKey] || maxWidthClasses.lg
        } ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300/80 sm:hidden dark:bg-slate-700"
          aria-hidden="true"
        />
        {/* Crisp Pure White Header with Hairline Divider */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#EBECEF] px-4 py-3 sm:px-7 sm:py-5 dark:border-slate-800">
          <div className="flex min-w-0 items-start gap-3">
            {icon && (
              <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-[10px] bg-red-50 text-primary dark:bg-red-950/50 dark:text-red-400">
                {icon}
              </span>
            )}
            <div className="min-w-0">
              {eyebrow && (
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-primary dark:text-red-400">
                  {eyebrow}
                </p>
              )}
              <h2
                id={titleId}
                className="text-[18px] font-semibold leading-snug tracking-[-0.015em] text-[#1E2329] sm:text-[19px] dark:text-slate-100"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#6B7280] sm:text-[13px] dark:text-slate-400">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClose}
            className="-mr-1 -mt-0.5 inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#8C939F] transition hover:bg-[#F3F4F6] hover:text-[#111827] sm:size-8 sm:rounded-lg dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Tutup dialog"
          >
            <X className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="dls-modal-body flex-1 overflow-y-auto px-4 py-4 sm:px-7 sm:py-6">
          {children}
        </div>

        {/* Optional Sticky Footer Tray */}
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#EBECEF] bg-[#FAFBFD]/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-7 sm:py-4 dark:border-slate-800 dark:bg-slate-900/90">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
