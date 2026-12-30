import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, ChevronUp, Heart, ImagePlus, MessageSquare, Send, X } from 'lucide-react';
import { API_BASE } from '../../../api/client';
import Button from '../../../components/Button';
import StatusBadge from '../../../components/StatusBadge';
import ProgressiveImage from '../../../components/ProgressiveImage';
import { AuthorAvatar, RoleBadge } from './ForumBadges';
import ForumReplyBranch from './ForumReplyBranch';
import { TEXTAREA_CLASS, THREAD_STATUS_META, formatDate, formatRelativeDate } from '../utils/forum-utils';

function getInteractionButtonClass(enabled, isActive, baseActive, baseIdle, disabledClass) {
  if (!enabled) return disabledClass;
  return isActive ? baseActive : baseIdle;
}

// Single hairline-divided thread row with expandable replies and inline reply composer.
export default function ForumThreadRow({
  thread,
  detail,
  isExpanded,
  sessionIsOpen,
  canParticipate,
  canModerate,
  busy,
  onToggleExpand,
  onReply,
  onLike,
  onUpdateStatus,
}) {
  const [replyPreview, setReplyPreview] = useState('');
  const statusMeta = THREAD_STATUS_META[thread.status] || THREAD_STATUS_META.visible;
  const needsReply = thread.status === 'visible' && Number(thread.replies_count || 0) === 0;

  useEffect(() => {
    return () => {
      if (replyPreview) URL.revokeObjectURL(replyPreview);
    };
  }, [replyPreview]);

  return (
    <article className="min-w-0 p-4 transition hover:bg-surface-low/30 sm:p-5 dark:hover:bg-[#242424]/25">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <AuthorAvatar name={thread.author_name} role={thread.author_role} avatar={thread.author_avatar} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={onToggleExpand}
                data-no-i18n="true"
                className="min-w-0 cursor-pointer break-words text-left text-[15px] font-bold leading-snug text-on-surface transition hover:text-primary"
              >
                {thread.title}
              </button>
              <StatusBadge status={statusMeta.badge} label={statusMeta.label} />
              {needsReply && <StatusBadge status="pending" label="Belum dijawab" />}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span className="font-semibold text-on-surface-variant" data-no-i18n="true">
                {thread.author_name}
              </span>
              <RoleBadge role={thread.author_role} />
              <time title={formatDate(thread.created_at)}>{formatRelativeDate(thread.created_at)}</time>
            </div>

            <p
              data-no-i18n="true"
              className={`mt-2.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-on-surface-variant ${
                isExpanded ? '' : 'line-clamp-3'
              }`}
            >
              {thread.body}
            </p>

            {thread.attachment_path && (
              <div className="mt-3 max-h-80 w-full max-w-xl overflow-hidden rounded-lg border border-outline/40 dark:border-[#3f3f3f]">
                <ProgressiveImage
                  crossOrigin="use-credentials"
                  src={`${API_BASE}${thread.attachment_path}`}
                  alt="Lampiran diskusi"
                  className="max-h-80 w-full object-contain"
                />
              </div>
            )}

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={!canParticipate}
                  onClick={() => canParticipate && onLike('thread', thread.thread_id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums transition ${getInteractionButtonClass(
                    canParticipate,
                    thread.liked_by_me,
                    'border-primary/25 bg-primary/10 text-primary',
                    'border-outline/50 bg-surface-lowest text-muted hover:border-primary/40 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]',
                    'cursor-not-allowed border-outline/40 text-muted/60'
                  )}`}
                >
                  <Heart className={`size-3.5 ${thread.liked_by_me ? 'fill-current' : ''}`} />
                  <span>{thread.likes_count || 0} Suka</span>
                </button>

                <button
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={onToggleExpand}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums transition ${
                    isExpanded
                      ? 'border-secondary/30 bg-secondary/10 text-secondary dark:border-[#4b5563] dark:bg-[#242424] dark:text-[#ededed]'
                      : 'border-outline/50 bg-surface-lowest text-on-surface-variant hover:border-outline dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#c8c8c8]'
                  }`}
                >
                  <MessageSquare className="size-3.5" />
                  <span>{thread.replies_count || 0} Balasan</span>
                  {isExpanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                </button>
              </div>
            </div>
          </div>
        </div>

        {canModerate && (
          <select
            aria-label={`Status ${thread.title}`}
            value={thread.status}
            onChange={(event) => onUpdateStatus(event.target.value)}
            className="h-9 w-full shrink-0 rounded-lg border border-outline bg-surface-lowest px-2.5 text-xs font-medium text-on-surface outline-none focus:border-primary sm:w-auto dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
          >
            <option value="visible">Terbuka</option>
            <option value="locked">Ditutup</option>
            <option value="hidden">Disembunyikan</option>
          </select>
        )}
      </div>

      {/* Expandable Replies Timeline (max 1 nested indent for clean readability) */}
      {isExpanded && (
        <div className="mt-4 space-y-3 border-t border-outline/50 pt-4 sm:pl-12 dark:border-[#2e2e2e]">
          {detail?.replies?.length ? (
            <div className="space-y-3 rounded-xl border border-outline/50 bg-surface-low/40 p-3.5 dark:border-[#2e2e2e] dark:bg-[#1f1f1f]/60">
              {detail.replies.map((reply, replyIdx) => (
                <ForumReplyBranch key={reply.reply_id} hasNext={replyIdx < detail.replies.length - 1}>
                  <div className="rounded-lg border border-outline/40 bg-surface-lowest p-3.5 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <AuthorAvatar
                          name={reply.author_name}
                          role={reply.author_role}
                          size="sm"
                          avatar={reply.author_avatar}
                        />
                        <strong className="break-words text-xs font-bold text-on-surface" data-no-i18n="true">
                          {reply.author_name}
                        </strong>
                        <RoleBadge role={reply.author_role} />
                      </div>
                      <time className="text-[11px] text-muted" title={formatDate(reply.created_at)}>
                        {formatRelativeDate(reply.created_at)}
                      </time>
                    </div>

                    <p
                      className="mt-2 whitespace-pre-wrap break-words pl-9 text-sm leading-6 text-on-surface-variant"
                      data-no-i18n="true"
                    >
                      {reply.body}
                    </p>

                    {reply.attachment_path && (
                      <div className="mt-2 ml-9 max-h-72 max-w-lg overflow-hidden rounded-lg border border-outline/40 dark:border-[#3f3f3f]">
                        <ProgressiveImage
                          crossOrigin="use-credentials"
                          src={`${API_BASE}${reply.attachment_path}`}
                          alt="Lampiran balasan"
                          className="max-h-72 w-full object-contain"
                        />
                      </div>
                    )}

                    <div className="mt-2 pl-9">
                      <button
                        type="button"
                        data-dls-action-ignore="true"
                        disabled={!canParticipate}
                        onClick={() => canParticipate && onLike('reply', reply.reply_id, thread.thread_id)}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold tabular-nums transition ${getInteractionButtonClass(
                          canParticipate,
                          reply.liked_by_me,
                          'bg-primary/10 text-primary',
                          'text-muted hover:bg-surface-low hover:text-primary dark:hover:bg-[#2e2e2e]',
                          'cursor-not-allowed text-muted/60'
                        )}`}
                      >
                        <Heart className={`size-3 ${reply.liked_by_me ? 'fill-current' : ''}`} />
                        <span>{reply.likes_count || 0} Suka</span>
                      </button>
                    </div>
                  </div>
                </ForumReplyBranch>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-outline/60 px-4 py-3 text-xs text-muted dark:border-[#3f3f3f]">
              Belum ada balasan. Jadilah yang pertama menanggapi topik ini.
            </p>
          )}

          {canParticipate && sessionIsOpen && thread.status === 'visible' ? (
            <form
              data-persist-form="true"
              onSubmit={async (event) => {
                const ok = await onReply(event);
                if (ok && replyPreview) {
                  URL.revokeObjectURL(replyPreview);
                  setReplyPreview('');
                }
              }}
              className="sticky bottom-4 z-10 rounded-xl border border-outline/60 bg-surface-lowest/95 p-3 shadow-lg backdrop-blur-md dark:border-[#3f3f3f] dark:bg-[#1a1a1a]/95"
            >
              <textarea
                name="body"
                data-persist-key={`forum-reply-body-${thread.thread_id}`}
                required
                maxLength="2000"
                rows="2"
                placeholder="Tulis balasan yang jelas dan membantu peserta..."
                className={TEXTAREA_CLASS}
              />

              {replyPreview && (
                <div className="relative mt-2 inline-block">
                  <img
                    src={replyPreview}
                    alt="Pratinjau balasan"
                    className="max-h-32 rounded-lg border border-outline/60 object-contain"
                  />
                  <button
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => {
                      URL.revokeObjectURL(replyPreview);
                      setReplyPreview('');
                    }}
                    className="absolute -right-2 -top-2 grid size-5 cursor-pointer place-items-center rounded-full bg-slate-900 text-white"
                    aria-label="Hapus pratinjau balasan"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              )}

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted hover:text-primary">
                  <ImagePlus className="size-4 text-primary" />
                  <span>Lampiran gambar (JPG, PNG, GIF, WebP · Maks. 1920 px · Maks. 5 MB)</span>
                  <input
                    name="image"
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (replyPreview) URL.revokeObjectURL(replyPreview);
                      setReplyPreview(file ? URL.createObjectURL(file) : '');
                    }}
                    className="sr-only"
                  />
                </label>

                <Button type="submit" size="sm" variant="primary" disabled={busy} icon={<Send className="size-3.5" />}>
                  Kirim Balasan
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-muted">Balasan dinonaktifkan karena forum sesi atau topik ini sedang ditutup.</p>
          )}
        </div>
      )}
    </article>
  );
}

ForumThreadRow.propTypes = {
  thread: PropTypes.shape({
    thread_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    title: PropTypes.string,
    body: PropTypes.string,
    status: PropTypes.string,
    replies_count: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    likes_count: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    liked_by_me: PropTypes.oneOfType([PropTypes.bool, PropTypes.number]),
    author_name: PropTypes.string,
    author_role: PropTypes.string,
    author_avatar: PropTypes.string,
    created_at: PropTypes.string,
    attachment_path: PropTypes.string,
    attachment_url: PropTypes.string,
  }).isRequired,
  detail: PropTypes.shape({
    replies: PropTypes.array,
  }),
  isExpanded: PropTypes.bool,
  sessionIsOpen: PropTypes.bool,
  canParticipate: PropTypes.bool,
  canModerate: PropTypes.bool,
  busy: PropTypes.bool,
  onToggleExpand: PropTypes.func.isRequired,
  onReply: PropTypes.func.isRequired,
  onLike: PropTypes.func.isRequired,
  onUpdateStatus: PropTypes.func.isRequired,
};
