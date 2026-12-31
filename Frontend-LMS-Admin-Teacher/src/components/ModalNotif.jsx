import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { BellRing, BookOpen, ClipboardCheck, MessageSquare, Settings, Megaphone, X } from 'lucide-react';
import { resolveNotificationImageUrl } from '../api/client';
import useSheetSwipeDismiss from '../hooks/useSheetSwipeDismiss';
import { useLang } from '../context/i18n';
import { registerModalLayer } from '../utils/modalStack';

// Portal modal for broadcast/important realtime notifications with swipe-down dismiss & stacked Escape support.
export default function ModalNotif({ isOpen, notification, onClose, queueRemaining = 0, autoCloseMs = 0 }) {
  const modalId = useId();
  const backdropRef = useRef(null);
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const timerBarRef = useRef(null);
  const [zIndex, setZIndex] = useState(90);
  const { locale } = useLang();

  useSheetSwipeDismiss({
    enabled: Boolean(isOpen && notification && onClose),
    panelRef: dialogRef,
    backdropRef,
    onClose,
  });

  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  useLayoutEffect(() => {
    if (!isOpen || !notification) return undefined;
    const layer = registerModalLayer(modalId, () => onCloseRef.current?.(), 90, backdropRef.current);
    setZIndex(layer.zIndex);
    layer.setContainer(backdropRef.current);
    return () => layer.cleanup();
  }, [isOpen, notification, modalId]);

  useEffect(() => {
    const bar = timerBarRef.current;
    if (!isOpen || !notification || autoCloseMs <= 0 || !bar) return undefined;
    bar.style.transition = 'none';
    bar.style.width = '100%';
    const frame = window.requestAnimationFrame(() => {
      if (timerBarRef.current) {
        timerBarRef.current.style.transition = `width ${autoCloseMs}ms linear`;
        timerBarRef.current.style.width = '0%';
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, notification, autoCloseMs]);

  if (!isOpen || !notification) return null;

  const isImportant = notification.priority === 'important';
  const categoryMeta = {
    course: { label: 'Kursus', Icon: BookOpen },
    assessment: { label: 'Assessment', Icon: ClipboardCheck },
    forum: { label: 'Forum', Icon: MessageSquare },
    system: { label: 'Sistem', Icon: Settings },
    announcement: { label: 'Pengumuman', Icon: Megaphone },
  };

  const activeCategory = categoryMeta[notification.category] || categoryMeta.announcement;
  const IconComp = isImportant ? BellRing : activeCategory.Icon;
  const dateLocale = locale === 'en' ? 'en-US' : 'id-ID';
  const dateFormatted = notification.created_at
    ? new Date(notification.created_at).toLocaleString(dateLocale, { dateStyle: 'medium', timeStyle: 'short' })
    : 'Baru saja';

  const imageUrl = resolveNotificationImageUrl(notification.image_url);

  const content = (
    <div
      ref={backdropRef}
      data-modal-layer="true"
      style={{ zIndex }}
      className="dls-modal-backdrop fixed inset-0 flex items-end justify-center p-0 sm:items-center sm:p-6 md:p-10"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Area luar notifikasi"
        data-dls-action-ignore="true"
        className="absolute inset-0 cursor-default border-0 bg-transparent"
        onClick={() => onClose?.()}
      />
      <dialog
        open
        ref={dialogRef}
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby="modal-notif-title"
        className="dls-modal-panel relative z-10 m-0 my-0 flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[16px] rounded-b-none border-0 p-0 text-inherit focus:outline-none sm:max-h-[86dvh] sm:rounded-[12px]"
      >
        <div
          data-sheet-handle="true"
          className="dls-sheet-handle flex shrink-0 items-center justify-center pb-1 pt-2.5 sm:hidden"
          aria-hidden="true"
        >
          <span className="h-1 w-10 rounded-full bg-slate-300/90 dark:bg-white/25" />
        </div>
        {/* Clean Typography-First Header */}
        <div
          data-sheet-header="true"
          className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-2.5 sm:px-6 sm:pb-3.5 sm:pt-5"
        >
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={`grid size-9 shrink-0 place-items-center rounded-[10px] ${
                isImportant
                  ? 'bg-red-600 text-white shadow-[0_2px_8px_rgba(220,38,38,0.25)]'
                  : 'bg-red-50 text-primary dark:bg-red-950/50 dark:text-red-400'
              }`}
            >
              <IconComp className="size-[18px]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md border border-[#E6E8EC] bg-[#FAFBFD] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#4B5563] dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8]">
                  {activeCategory.label}
                </span>
                {isImportant && (
                  <span className="rounded-md bg-red-600 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.05em] text-white">
                    Penting
                  </span>
                )}
                {queueRemaining > 0 && (
                  <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                    {`+${queueRemaining} lagi`}
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-[12px] text-[#8C939F] dark:text-[#8f8f8f]">
                {notification.sender_name ? (
                  <>
                    Dari <span data-no-i18n="true">{notification.sender_name}</span> ·{' '}
                  </>
                ) : null}
                {dateFormatted}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClose}
            aria-label="Tutup modal notifikasi"
            className="-mr-1 -mt-0.5 inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#8C939F] transition hover:bg-[#F3F4F6] hover:text-[#111827] sm:size-8 sm:rounded-lg dark:text-[#8f8f8f] dark:hover:bg-[#242424] dark:hover:text-white"
          >
            <X className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {autoCloseMs > 0 && (
          <div className="h-[3px] w-full shrink-0 overflow-hidden bg-red-600/15" aria-hidden="true">
            <div ref={timerBarRef} className="h-full w-full bg-primary" />
          </div>
        )}

        {/* Body */}
        <div className="dls-modal-body min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-7 sm:py-6">
          <h3
            id="modal-notif-title"
            data-no-i18n="true"
            className="break-words text-[17px] font-semibold leading-snug tracking-[-0.015em] text-[#1E2329] sm:text-[19px] dark:text-[#ededed]"
          >
            {notification.title}
          </h3>

          {imageUrl && (
            <div className="overflow-hidden rounded-[10px] border border-[#E6E8EC] bg-[#FAFBFD] dark:border-[#2e2e2e] dark:bg-[#242424]/40">
              <img
                src={imageUrl}
                alt={notification.title}
                className="max-h-72 w-full object-contain sm:max-h-80"
                loading="lazy"
              />
            </div>
          )}

          <div
            data-no-i18n="true"
            className="whitespace-pre-wrap break-words rounded-[10px] border border-[#EBECEF] bg-[#FAFBFD] p-3.5 text-[13.5px] leading-relaxed text-[#2B2F36] sm:p-4 dark:border-[#2e2e2e] dark:bg-[#242424]/50 dark:text-[#dedede]"
          >
            {notification.message}
          </div>
        </div>

        {/* Hairline Footer */}
        <div className="dls-modal-footer flex shrink-0 flex-col-reverse items-center justify-between gap-2.5 border-t border-[#EBECEF] bg-[#FAFBFD]/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:gap-3 sm:px-7 sm:py-4 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/90">
          <Link
            to="/notifications"
            onClick={onClose}
            className="text-[12.5px] font-medium text-[#6B7280] transition hover:text-primary dark:text-[#8f8f8f] dark:hover:text-red-400"
          >
            Buka Halaman Notifikasi →
          </Link>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClose}
            className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-[7px] bg-primary px-5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(215,25,32,0.22)] transition hover:bg-primary-container sm:w-auto"
          >
            Saya Mengerti
          </button>
        </div>
      </dialog>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

ModalNotif.propTypes = {
  isOpen: PropTypes.bool,
  notification: PropTypes.object,
  onClose: PropTypes.func,
  queueRemaining: PropTypes.number,
  autoCloseMs: PropTypes.number,
};
