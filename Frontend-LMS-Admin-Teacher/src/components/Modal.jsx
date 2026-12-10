import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * Accessible Modal Dialog component (design.md dialog shadow + 12px radius + clean hairline header).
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
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const originalStyle = window.getComputedStyle(document.body).overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalStyle;
    };
  }, [isOpen]);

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

  const handleBackdropClick = (e) => {
    if (closeOnBackdrop && e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-3 sm:p-6 backdrop-blur-xs transition-opacity duration-200"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-headline-title"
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
              id="modal-headline-title"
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
}
