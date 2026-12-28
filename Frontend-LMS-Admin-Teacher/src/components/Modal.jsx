import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { registerModalLayer } from '../utils/modalStack';

// Portal-backed modal with shared stacked z-index management, body scroll lock, and top-of-stack Escape handling.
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
  const [zIndex, setZIndex] = useState(50);

  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  // Registers this modal on the global stack to assign z-index and restore body overflow when the last closes.
  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const layer = registerModalLayer(modalId, () => onCloseRef.current?.(), 50);
    setZIndex(layer.zIndex);
    return () => layer.cleanup();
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

  const modalContent = (
    <div
      className="dls-modal-backdrop fixed inset-0 flex items-end justify-center p-0 sm:items-center sm:p-8 md:p-10"
      style={{ zIndex }}
    >
      {closeOnBackdrop && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Area luar dialog"
          data-dls-action-ignore="true"
          className="absolute inset-0 cursor-default border-0 bg-transparent"
          onClick={onClose}
        />
      )}
      <dialog
        open
        ref={dialogRef}
        aria-modal="true"
        aria-labelledby={titleId}
        className={`dls-modal-panel relative z-10 m-0 my-0 flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl rounded-b-none border-0 p-0 text-inherit sm:max-h-[85dvh] sm:rounded-[14px] ${
          maxWidthClasses[resolvedSizeKey] || maxWidthClasses.lg
        } ${className}`}
      >
        <div
          className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300/80 sm:hidden dark:bg-slate-700"
          aria-hidden="true"
        />
        {/* Crisp Pure White Header with Hairline Divider */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#EBECEF] px-4 py-3 sm:px-7 sm:py-5 dark:border-[#2e2e2e]">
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
                className="text-[18px] font-semibold leading-snug tracking-[-0.015em] text-[#1E2329] sm:text-[19px] dark:text-[#ededed]"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#6B7280] sm:text-[13px] dark:text-[#8f8f8f]">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClose}
            className="-mr-1 -mt-0.5 inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#8C939F] transition hover:bg-[#F3F4F6] hover:text-[#111827] sm:size-8 sm:rounded-lg dark:text-[#8f8f8f] dark:hover:bg-[#242424] dark:hover:text-white"
            aria-label="Tutup dialog"
          >
            <X className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="dls-modal-body min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-7 sm:py-6">
          {children}
        </div>

        {/* Optional Sticky Footer Tray */}
        {footer && (
          <div className="dls-modal-footer flex shrink-0 items-center justify-end gap-2.5 border-t border-[#EBECEF] bg-[#FAFBFD]/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-7 sm:py-4 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/90">
            {footer}
          </div>
        )}
      </dialog>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}

Modal.propTypes = {
  isOpen: PropTypes.bool,
  onClose: PropTypes.func,
  title: PropTypes.node,
  subtitle: PropTypes.node,
  eyebrow: PropTypes.node,
  icon: PropTypes.node,
  footer: PropTypes.node,
  maxWidth: PropTypes.string,
  size: PropTypes.string,
  children: PropTypes.node,
  closeOnBackdrop: PropTypes.bool,
  className: PropTypes.string,
};
