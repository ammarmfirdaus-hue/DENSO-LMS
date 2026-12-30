import { useId, useLayoutEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import useSheetSwipeDismiss from '../hooks/useSheetSwipeDismiss';
import { registerModalLayer } from '../utils/modalStack';

const MAX_WIDTH_CLASSES = {
  sm: 'max-w-[400px]',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-3xl',
  '2xl': 'max-w-4xl',
  '3xl': 'max-w-5xl',
  '4xl': 'max-w-6xl',
  '5xl': 'max-w-7xl',
  '6xl': 'max-w-7xl',
};

// Portal-backed dialog (desktop) / swipe-to-dismiss bottom sheet (mobile) modeled on Vaul & shadcn/ui.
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
  disableSwipeDismiss = false,
  className = '',
  bodyClassName = '',
}) {
  const modalId = useId();
  const backdropRef = useRef(null);
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const [zIndex, setZIndex] = useState(50);

  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  // Registers this modal on the global stack to assign z-index, lock background with inert, and trap Escape/Tab.
  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const layer = registerModalLayer(modalId, () => onCloseRef.current?.(), 50, backdropRef.current);
    setZIndex(layer.zIndex);
    layer.setContainer(backdropRef.current);
    if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) {
      try {
        dialogRef.current.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }
    return () => layer.cleanup();
  }, [isOpen, modalId]);

  useSheetSwipeDismiss({
    enabled: Boolean(isOpen && !disableSwipeDismiss && onClose),
    panelRef: dialogRef,
    backdropRef,
    onClose,
  });

  if (!isOpen) return null;

  const resolvedSizeKey = String(size || maxWidth || 'lg').replace(/^max-w-/, '');
  const titleId = `modal-headline-${modalId}`;

  const modalContent = (
    <div
      ref={backdropRef}
      data-modal-layer="true"
      className="dls-modal-backdrop fixed inset-0 flex items-end justify-center p-0 sm:items-center sm:p-6 md:p-8"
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
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby={titleId}
        className={`dls-modal-panel relative z-10 m-0 my-0 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[16px] rounded-b-none border-0 p-0 text-inherit focus:outline-none sm:max-h-[86dvh] sm:rounded-[12px] ${
          MAX_WIDTH_CLASSES[resolvedSizeKey] || MAX_WIDTH_CLASSES.lg
        } ${className}`}
      >
        {/* Vaul-style grab handle — generous touch zone for effortless swipe-down-to-close */}
        <div
          data-sheet-handle="true"
          aria-hidden="true"
          className="dls-sheet-handle flex shrink-0 items-center justify-center pb-1 pt-2.5 sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-slate-300/90 dark:bg-white/25" />
        </div>

        {/* Calm, typography-first header (no loud eyebrow pills or boxed icons) */}
        <div
          data-sheet-header="true"
          className="flex shrink-0 items-start justify-between gap-4 px-5 pb-3 pt-2.5 sm:px-6 sm:pb-4 sm:pt-5"
        >
          <div className="min-w-0 flex-1">
            {eyebrow && (
              <p className="mb-1 truncate font-mono text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                {eyebrow}
              </p>
            )}
            <div className="flex items-center gap-2">
              {icon && (
                <span
                  className="inline-flex shrink-0 text-slate-500 dark:text-zinc-400 [&_svg]:size-[17px]"
                  aria-hidden="true"
                >
                  {icon}
                </span>
              )}
              <h2
                id={titleId}
                className="truncate text-[16px] font-semibold leading-snug tracking-[-0.02em] text-slate-900 sm:text-[17px] dark:text-zinc-100"
              >
                {title}
              </h2>
            </div>
            {subtitle && (
              <p className="mt-1 text-[13px] leading-relaxed text-slate-500 dark:text-zinc-400">{subtitle}</p>
            )}
          </div>

          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClose}
            className="-mr-1 -mt-0.5 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 active:translate-y-px dark:text-zinc-500 dark:hover:bg-white/10 dark:hover:text-zinc-200"
            aria-label="Tutup modal"
          >
            <X className="size-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div
          className={`dls-modal-body min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-1 sm:px-6 sm:pb-6 sm:pt-1 ${bodyClassName}`}
        >
          {children}
        </div>

        {/* Quiet tinted footer tray with single hairline divider */}
        {footer && (
          <div className="dls-modal-footer flex shrink-0 flex-col-reverse items-stretch gap-2 border-t border-slate-200/80 bg-slate-50/90 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-end sm:gap-2.5 sm:px-6 sm:py-3.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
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
  disableSwipeDismiss: PropTypes.bool,
  className: PropTypes.string,
  bodyClassName: PropTypes.string,
};
