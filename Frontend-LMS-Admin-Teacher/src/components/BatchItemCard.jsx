import PropTypes from 'prop-types';
import { ChevronUp, Copy, Pencil, Trash2 } from 'lucide-react';

const STATUS_BADGE_CLASSES = {
  success:
    'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/60',
  danger: 'bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-950/50 dark:text-red-300 dark:ring-red-800/60',
  warning:
    'bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800/60',
  neutral: 'bg-surface-low text-muted ring-1 ring-outline/50 dark:bg-[#242424] dark:text-[#b8b8b8]',
};

// Shared minimalist collapsible card shell for multi-item builders (courses, users, batch imports).
export default function BatchItemCard({
  id,
  index,
  code,
  title,
  meta,
  statusLabel,
  statusTone = 'neutral',
  isExpanded = true,
  showHeader = true,
  canRemove = false,
  canDuplicate = true,
  onToggleExpand,
  onDuplicate,
  onRemove,
  children,
}) {
  const labelNo = String(index + 1).padStart(2, '0');
  const badgeClass = STATUS_BADGE_CLASSES[statusTone] || STATUS_BADGE_CLASSES.neutral;

  if (!showHeader) {
    return (
      <article id={id} className="space-y-6">
        {children}
      </article>
    );
  }

  let articleToneClass =
    'border-outline/75 bg-surface-lowest hover:border-primary/40 dark:border-[#2e2e2e] dark:bg-[#1a1a1a] dark:hover:border-[#444]';
  if (isExpanded) {
    articleToneClass = 'border-primary/40 bg-surface-lowest shadow-sm dark:border-red-900/60 dark:bg-[#1a1a1a]';
  } else if (statusTone === 'danger') {
    articleToneClass = 'border-red-300/80 bg-red-50/20 hover:border-red-400 dark:border-red-900/70 dark:bg-red-950/15';
  }

  let numberToneClass = 'bg-primary/10 text-primary ring-primary/20 dark:bg-red-950/50 dark:text-red-300';
  if (isExpanded) {
    numberToneClass = 'bg-primary text-white ring-primary';
  } else if (statusTone === 'danger') {
    numberToneClass = 'bg-red-100 text-red-700 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-900';
  }

  return (
    <article id={id} className={`overflow-hidden rounded-xl border transition-colors ${articleToneClass}`}>
      <div
        className={`flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
          isExpanded ? 'border-b border-outline/60 bg-surface-low/50 dark:border-[#2e2e2e] dark:bg-[#242424]/45' : ''
        }`}
      >
        <button
          type="button"
          data-dls-action-ignore="true"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
        >
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-xl font-mono text-xs font-extrabold ring-1 ${numberToneClass}`}
          >
            {labelNo}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {code && (
                <span className="rounded-md border border-outline/60 bg-surface-low px-2 py-0.5 font-mono text-[11px] font-bold text-on-surface-variant dark:border-[#3f3f3f] dark:bg-[#242424]">
                  {code}
                </span>
              )}
              {statusLabel && (
                <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${badgeClass}`}>
                  {statusLabel}
                </span>
              )}
            </div>
            <h3 className="mt-1 truncate text-sm font-bold text-on-surface">{title}</h3>
            {meta && (
              <p
                className={`mt-0.5 truncate text-[11.5px] ${statusTone === 'danger' ? 'text-red-600 dark:text-red-400' : 'text-muted'}`}
              >
                {meta}
              </p>
            )}
          </div>
        </button>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onToggleExpand}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
              isExpanded
                ? 'border-outline bg-surface-lowest text-on-surface hover:border-primary/40 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                : 'border-primary/30 bg-primary/10 text-primary hover:bg-primary hover:text-white dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-[#d71920] dark:hover:text-white'
            }`}
          >
            {isExpanded ? <ChevronUp className="size-3.5" /> : <Pencil className="size-3.5" />}
            <span>{isExpanded ? 'Tutup Form' : 'Buka / Edit'}</span>
          </button>
          {canDuplicate && onDuplicate && (
            <button
              type="button"
              data-dls-action-ignore="true"
              title="Duplikat form ini"
              aria-label={`Duplikat item ${labelNo}`}
              onClick={onDuplicate}
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-outline/70 bg-surface-lowest text-muted transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#c8c8c8]"
            >
              <Copy className="size-3.5" />
            </button>
          )}
          {canRemove && onRemove && (
            <button
              type="button"
              data-dls-action-ignore="true"
              title="Hapus form ini"
              aria-label={`Hapus item ${labelNo}`}
              onClick={onRemove}
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-red-200/80 bg-red-50/70 text-red-600 transition hover:bg-red-600 hover:text-white dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-400 dark:hover:bg-red-600 dark:hover:text-white"
            >
              <Trash2 className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {isExpanded && <div className="space-y-5 p-4 sm:p-6">{children}</div>}
    </article>
  );
}

BatchItemCard.propTypes = {
  id: PropTypes.string,
  index: PropTypes.number.isRequired,
  code: PropTypes.string,
  title: PropTypes.string.isRequired,
  meta: PropTypes.string,
  statusLabel: PropTypes.string,
  statusTone: PropTypes.oneOf(['success', 'danger', 'warning', 'neutral']),
  isExpanded: PropTypes.bool,
  showHeader: PropTypes.bool,
  canRemove: PropTypes.bool,
  canDuplicate: PropTypes.bool,
  onToggleExpand: PropTypes.func,
  onDuplicate: PropTypes.func,
  onRemove: PropTypes.func,
  children: PropTypes.node,
};
