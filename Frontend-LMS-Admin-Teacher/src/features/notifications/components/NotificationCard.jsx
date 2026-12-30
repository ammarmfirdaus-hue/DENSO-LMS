import PropTypes from 'prop-types';
import { Check, ChevronDown, ChevronUp, Eye, Megaphone, Trash2 } from 'lucide-react';
import { resolveNotificationImageUrl } from '../../../api/client';
import Button from '../../../components/Button';
import ProgressiveImage from '../../../components/ProgressiveImage';
import StatusBadge from '../../../components/StatusBadge';
import { CATEGORY_ICON, CATEGORY_NAME, parseNotificationMessage } from '../utils/notificationsUtils';

// Formats a notification timestamp, falling back to a dash for invalid dates.
function formatNotificationDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

function buildNotificationBlockRows(blocks) {
  return blocks.map((block, bIdx) => ({
    ...block,
    blockKey: `notif-block-${bIdx}-${block.type}`,
    itemRows: block.items ? block.items.map((bText, iIdx) => ({ bText, itemKey: `notif-item-${bIdx}-${iIdx}` })) : [],
  }));
}

// Collapsible notification item displaying metadata, formatted blocks, attachments, and quick actions.
export default function NotificationCard({ item, isExpanded, onToggleExpand, onMarkRead, onDelete, onOpenPopup }) {
  const IconComp = CATEGORY_ICON[item.category] || Megaphone;
  const { blocks, snippet } = parseNotificationMessage(item.message);
  const blockRows = buildNotificationBlockRows(blocks);

  return (
    <article
      className={`dls-card-surface overflow-hidden rounded-xl border transition-colors ${
        !item.is_read
          ? 'border-red-200/90 border-l-4 border-l-primary bg-red-50/20 dark:border-red-900/60 dark:border-l-primary dark:bg-red-950/15'
          : 'border-outline/60 dark:border-[#2e2e2e]'
      }`}
    >
      <div className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-surface-low/60 dark:hover:bg-[#242424]/50">
        <button
          type="button"
          data-dls-action-ignore="true"
          aria-expanded={isExpanded}
          onClick={() => onToggleExpand(item.notification_id)}
          className="group flex min-w-0 flex-1 cursor-pointer appearance-none items-start gap-3 border-0 bg-transparent p-0 text-left focus:outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span
            className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border ${
              item.is_read
                ? 'border-outline/40 bg-surface-low text-muted dark:border-[#343434] dark:bg-[#242424] dark:text-[#b8b8b8]'
                : 'border-red-200/80 bg-red-50 text-primary dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
            }`}
          >
            <IconComp className="size-[18px]" aria-hidden="true" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {!item.is_read && (
                <>
                  <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                  <span className="sr-only">Belum dibaca</span>
                </>
              )}
              <h3
                className="min-w-0 break-words text-sm font-bold text-on-surface transition-colors group-hover:text-primary dark:group-hover:text-red-400"
                data-no-i18n="true"
              >
                {item.title}
              </h3>
              {item.priority === 'important' && <StatusBadge status="important" label="Penting" />}
              <span className="rounded-md border border-outline/40 bg-surface-low px-2 py-0.5 text-[10.5px] font-semibold text-muted dark:border-[#343434] dark:bg-[#242424] dark:text-[#b8b8b8]">
                {CATEGORY_NAME[item.category] || item.category}
              </span>
            </div>

            <p className="mt-1 font-mono text-[11.5px] text-muted">
              Dari {item.sender_name || 'Sistem'} · {formatNotificationDate(item.created_at)}
            </p>

            {!isExpanded && snippet && (
              <p className="mt-1 line-clamp-1 text-xs text-on-surface-variant/85" data-no-i18n="true">
                {snippet}
              </p>
            )}
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1.5 self-center" data-dls-action-ignore="true">
          {!item.is_read && (
            <button
              type="button"
              data-dls-action-ignore="true"
              title="Tandai sudah dibaca"
              aria-label={`Tandai dibaca ${item.title}`}
              onClick={() => void onMarkRead(item.notification_id)}
              className="hidden size-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-surface-lowest text-primary transition hover:bg-red-50 sm:inline-flex dark:border-red-900/60 dark:bg-[#1a1a1a] dark:text-red-300 dark:hover:bg-red-950/50"
            >
              <Check className="size-4" />
            </button>
          )}

          <button
            type="button"
            data-dls-action-ignore="true"
            aria-expanded={isExpanded}
            title={isExpanded ? 'Sembunyikan isi notifikasi' : 'Lihat isi notifikasi'}
            onClick={() => onToggleExpand(item.notification_id)}
            className={`inline-flex min-h-10 min-w-10 sm:min-h-0 sm:min-w-0 sm:h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
              isExpanded
                ? 'border-red-200 bg-red-50 text-primary dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
                : 'border-outline/70 bg-surface-lowest text-on-surface-variant hover:border-outline hover:text-on-surface dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8]'
            }`}
          >
            <span className="hidden sm:inline">{isExpanded ? 'Tutup' : 'Detail'}</span>
            {isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="space-y-3 border-t border-outline/40 bg-surface-low/40 px-4 pb-4 pt-3.5 sm:pl-[64px] dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/40">
          {blockRows.map((block) =>
            block.type === 'text' ? (
              <p
                key={block.blockKey}
                className="whitespace-pre-line break-words text-[13.5px] leading-relaxed text-on-surface-variant"
              >
                {block.value}
              </p>
            ) : (
              <div key={block.blockKey} className="space-y-1.5">
                {block.itemRows.map(({ bText, itemKey }) => {
                  const passMatch = /\((Lulus KKM)\)\s*$/i.exec(bText);
                  const failMatch = /\((Belum Mencapai KKM)\)\s*$/i.exec(bText);
                  const badgeLabel = passMatch?.[1] || failMatch?.[1] || '';
                  const mainText = badgeLabel ? bText.slice(0, bText.lastIndexOf(`(${badgeLabel})`)).trim() : bText;
                  return (
                    <div
                      key={itemKey}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline/40 bg-surface-lowest px-3 py-2 text-xs dark:border-[#3f3f3f]/70 dark:bg-[#242424]/60"
                    >
                      <span className="break-words font-medium text-on-surface">{mainText}</span>
                      {badgeLabel && (
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                            passMatch
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {badgeLabel}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}

          {item.image_url && (
            <div className="max-w-sm overflow-hidden rounded-lg border border-outline bg-surface-lowest dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
              <ProgressiveImage
                src={resolveNotificationImageUrl(item.image_url)}
                alt={item.title}
                className="max-h-48 w-full bg-slate-50 object-contain transition hover:opacity-90 dark:bg-[#1a1a1a]/50"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline/30 pt-3 dark:border-[#2e2e2e]">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="xs"
                variant="outline"
                icon={<Eye className="size-3.5" />}
                onClick={() => onOpenPopup(item)}
              >
                Buka Popup
              </Button>
            </div>

            <Button
              type="button"
              size="xs"
              variant="danger"
              icon={<Trash2 className="size-3.5" />}
              onClick={() => onDelete(item.notification_id)}
              aria-label={`Hapus notifikasi ${item.title}`}
            >
              Hapus
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}

NotificationCard.propTypes = {
  item: PropTypes.shape({
    notification_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    category: PropTypes.string,
    message: PropTypes.string,
    is_read: PropTypes.oneOfType([PropTypes.bool, PropTypes.number]),
    title: PropTypes.string,
    priority: PropTypes.string,
    sender_name: PropTypes.string,
    created_at: PropTypes.string,
    image_url: PropTypes.string,
    show_popup: PropTypes.oneOfType([PropTypes.bool, PropTypes.number]),
  }).isRequired,
  isExpanded: PropTypes.bool,
  onToggleExpand: PropTypes.func.isRequired,
  onMarkRead: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onOpenPopup: PropTypes.func.isRequired,
};
