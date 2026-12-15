import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { BellRing, BookOpen, ClipboardCheck, MessageSquare, Settings, Megaphone, X } from 'lucide-react';
import { resolveNotificationImageUrl } from '../api/client';

/**
 * ModalNotif — popup modal realtime untuk notifikasi broadcast / pemberitahuan.
 * Didesain ulang mengikuti sistem modal terpadu (Linear × Untitled UI border-first).
 */
export default function ModalNotif({ isOpen, notification, onClose }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose?.();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !notification) return null;

  const isImportant = notification.priority === 'important';
  const categoryMeta = {
    course: { label: 'Course', Icon: BookOpen },
    assessment: { label: 'Assessment', Icon: ClipboardCheck },
    forum: { label: 'Forum', Icon: MessageSquare },
    system: { label: 'Sistem', Icon: Settings },
    announcement: { label: 'Pengumuman', Icon: Megaphone }
  };

  const activeCategory = categoryMeta[notification.category] || categoryMeta.announcement;
  const IconComp = isImportant ? BellRing : activeCategory.Icon;
  const dateFormatted = notification.created_at
    ? new Date(notification.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Baru saja';

  const imageUrl = resolveNotificationImageUrl(notification.image_url);

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-notif-title"
      className="dls-modal-backdrop fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto p-4 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="dls-modal-panel relative flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden">
        {/* Clean White Header with Hairline Divider */}
        <div className="flex items-start justify-between gap-4 border-b border-[#EBECEF] px-6 py-4 sm:px-7 sm:py-5 dark:border-slate-800">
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
                <span className="rounded-md border border-[#E6E8EC] bg-[#FAFBFD] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#4B5563] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {activeCategory.label}
                </span>
                {isImportant && (
                  <span className="rounded-md bg-red-600 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.05em] text-white">
                    Penting
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-[12px] text-[#8C939F] dark:text-slate-400">
                {notification.sender_name ? `Dari ${notification.sender_name} · ` : ''}
                {dateFormatted}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClose}
            aria-label="Tutup modal notifikasi"
            className="-mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#8C939F] transition hover:bg-[#F3F4F6] hover:text-[#111827] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 sm:px-7 sm:py-6">
          <h3
            id="modal-notif-title"
            className="break-words text-[18px] font-semibold leading-snug tracking-[-0.015em] text-[#1E2329] sm:text-[19px] dark:text-slate-100"
          >
            {notification.title}
          </h3>

          {imageUrl && (
            <div className="overflow-hidden rounded-[10px] border border-[#E6E8EC] bg-[#FAFBFD] dark:border-slate-800 dark:bg-slate-800/40">
              <img
                src={imageUrl}
                alt={notification.title}
                className="max-h-80 w-full object-contain"
                loading="lazy"
              />
            </div>
          )}

          <div className="whitespace-pre-wrap break-words rounded-[10px] border border-[#EBECEF] bg-[#FAFBFD] p-4 text-[13.5px] leading-relaxed text-[#2B2F36] dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200">
            {notification.message}
          </div>
        </div>

        {/* Hairline Footer */}
        <div className="flex flex-col-reverse items-center justify-between gap-3 border-t border-[#EBECEF] bg-[#FAFBFD]/80 px-6 py-4 sm:flex-row sm:px-7 dark:border-slate-800 dark:bg-slate-900/80">
          <Link
            to="/notifications"
            onClick={onClose}
            className="text-[12.5px] font-medium text-[#6B7280] transition hover:text-primary dark:text-slate-400 dark:hover:text-red-400"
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
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
