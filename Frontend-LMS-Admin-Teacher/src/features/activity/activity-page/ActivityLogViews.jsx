import { AlertCircle, ChevronDown, ChevronUp, Clock, Eye, Trash2 } from 'lucide-react';
import Button from '../../../components/Button';
import Modal from '../../../components/Modal';
import StatusBadge from '../../../components/StatusBadge';
import { formatActivityDate, formatActivityTypeLabel, getActivityIcon } from './utils';

// Activity feed item row showing header bar always and click-to-toggle middle description/operator body.
export function ActivityFeedRow({ item, onSelect, onDelete, isContentHidden = false, onToggleContent }) {
  const isJob = item.activity_source === 'job' || Boolean(item.job_id);
  const isFailed = item.item_status === 'failed' || String(item.activity_type).toLowerCase().includes('gagal');
  const isCompleted = item.item_status === 'completed' || String(item.activity_type).toLowerCase().includes('berhasil');
  const isStopped = item.item_status === 'stopped';
  const IconComp = getActivityIcon(item.activity_type, item.activity_source, item.item_status);
  const canToggle = typeof onToggleContent === 'function';
  const handleRowActivate = () => {
    if (canToggle) onToggleContent(item);
    else onSelect(item);
  };

  return (
    <div
      onClick={handleRowActivate}
      title={canToggle ? (isContentHidden ? 'Klik untuk menampilkan isi log' : 'Klik untuk menyembunyikan isi log') : 'Klik untuk melihat detail aktivitas'}
      tabIndex={0}
      role="button"
      aria-expanded={canToggle ? !isContentHidden : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleRowActivate();
        }
      }}
      className={`flex cursor-pointer gap-4 px-5 ${isContentHidden ? 'py-3.5 items-center' : 'py-5'} transition hover:bg-surface-low/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:hover:bg-[#242424]/40 ${
        isFailed ? 'bg-red-50/30 dark:bg-red-950/15' : ''
      }`}
    >
      <span className={`${isContentHidden ? '' : 'mt-1 '}flex shrink-0 items-center justify-center`}>
        <IconComp
          className={`size-6 shrink-0 ${
            isFailed
              ? 'text-red-600 dark:text-red-400'
              : isCompleted
                ? 'text-emerald-600 dark:text-emerald-400'
                : isStopped
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-primary dark:text-red-400'
          }`}
        />
      </span>

      <div className={`min-w-0 flex-1 ${isContentHidden ? '' : 'space-y-2'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {isJob && (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#f3f1ee] px-2 py-0.5 font-mono text-xs font-bold text-[#25292e] border border-[#e2dfda] dark:bg-[#242424] dark:text-[#ededed] dark:border-[#3f3f3f]">
                Antrean #{item.job_id}
              </span>
            )}
            {isJob && item.item_label && (
              <span className="inline-flex items-center gap-1 rounded-md border border-outline/40 bg-surface-low px-2 py-0.5 font-mono text-xs font-semibold text-on-surface dark:border-[#3f3f3f] dark:bg-[#242424]">
                <span className="text-muted">Item:</span> {item.item_label}
              </span>
            )}
            {isFailed ? (
              <StatusBadge status="failed" label="Gagal / Terkendala" />
            ) : isCompleted ? (
              <StatusBadge status="completed" label="Berhasil" />
            ) : isStopped ? (
              <StatusBadge status="dropped" label="Dihentikan" />
            ) : (
              <span className="rounded-md bg-surface-low px-2.5 py-0.5 text-[11px] font-semibold text-on-surface-variant dark:bg-[#242424] dark:text-[#b8b8b8]">
                {formatActivityTypeLabel(item.activity_type)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <Clock className="size-3.5" />
              {formatActivityDate(item.created_at)}
            </p>
            {canToggle && (
              <>
                <button
                  type="button"
                  title="Lihat detail modal"
                  aria-label={`Detail log ${item.activity_id || ''}`.trim()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(item);
                  }}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md border border-outline/40 text-muted transition hover:border-outline hover:bg-surface-low hover:text-on-surface dark:border-[#3f3f3f] dark:hover:bg-[#242424] dark:hover:text-[#ededed]"
                >
                  <Eye className="size-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-expanded={!isContentHidden}
                  title={isContentHidden ? 'Tampilkan isi konten' : 'Sembunyikan isi konten'}
                  aria-label={`${isContentHidden ? 'Tampilkan isi' : 'Sembunyikan isi'} ${item.activity_id || ''}`.trim()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleContent(item);
                  }}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md border border-outline/40 text-muted transition hover:border-outline hover:bg-surface-low hover:text-on-surface dark:border-[#3f3f3f] dark:hover:bg-[#242424] dark:hover:text-[#ededed]"
                >
                  {isContentHidden ? <ChevronDown className="size-3.5" aria-hidden="true" /> : <ChevronUp className="size-3.5" aria-hidden="true" />}
                </button>
              </>
            )}
            {typeof onDelete === 'function' && (
              <button
                type="button"
                title="Hapus catatan log"
                aria-label={`Hapus log ${item.activity_id || ''}`.trim()}
                onClick={(e) => {
                  e.stopPropagation();
                  void onDelete(item);
                }}
                className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md border border-outline/40 text-muted transition hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-[#3f3f3f] dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-300"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {!isContentHidden && (
          <div className="space-y-2" data-activity-body="true">
            <p className="break-words text-sm font-semibold leading-relaxed text-on-surface">{item.description || 'Aktivitas tercatat'}</p>

            {isJob && item.message && (
              <div
                className={`rounded-lg p-3 font-mono text-xs leading-relaxed ${
                  isFailed
                    ? 'border border-red-200 bg-red-50/90 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
                    : 'border border-outline/40 bg-surface-low/80 text-on-surface-variant dark:border-[#3f3f3f] dark:bg-[#242424]/80 dark:text-[#b8b8b8]'
                }`}
              >
                <div className="mb-1 flex items-center gap-1.5 font-bold">
                  <AlertCircle className="size-3.5" />
                  <span>{isFailed ? 'Keterangan Kendala / Alasan Gagal:' : 'Keterangan Proses:'}</span>
                </div>
                <p className="whitespace-pre-wrap break-words">{item.message}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-2 pt-0.5 text-xs text-muted">
              {item.actor_name && (
                <span>
                  Operator: <span className="font-semibold text-on-surface">{item.actor_name}</span>{' '}
                  <span className="capitalize">({item.actor_role || (item.activity_source === 'student' ? 'student' : 'akun')})</span>
                </span>
              )}
              {item.employee_npk && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">NPK: {item.employee_npk}</span>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Detail inspection modal for a single activity or background job log entry.
export function ActivityDetailModal({ activity, onClose, onDelete }) {
  if (!activity) return null;
  const IconComp = getActivityIcon(activity.activity_type, activity.activity_source, activity.item_status);
  const isFailed = activity.item_status === 'failed' || String(activity.activity_type).toLowerCase().includes('gagal');
  const isCompleted = activity.item_status === 'completed' || String(activity.activity_type).toLowerCase().includes('berhasil');
  const isStopped = activity.item_status === 'stopped';

  return (
    <Modal isOpen={Boolean(activity)} onClose={onClose} title="Detail Aktivitas & Log Sistem" maxWidth="2xl">
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-lg border border-outline/40 bg-surface-low p-3.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <span className="flex shrink-0 items-center justify-center">
            <IconComp
              className={`size-8 ${
                isFailed
                  ? 'text-red-600 dark:text-red-400'
                  : isCompleted
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : isStopped
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-primary'
              }`}
            />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-muted">ID #{activity.activity_id || '—'}</span>
              {activity.activity_source === 'job' && activity.job_id && (
                <span className="rounded bg-[#f3f1ee] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#25292e] border border-[#e2dfda] dark:bg-[#242424] dark:text-[#ededed] dark:border-[#3f3f3f]">
                  Antrean #{activity.job_id}
                </span>
              )}
              {activity.item_status ? (
                <StatusBadge status={activity.item_status === 'failed' ? 'failed' : activity.item_status === 'completed' ? 'completed' : 'pending'} label={activity.item_status} />
              ) : (
                <span className="rounded bg-surface-container px-2 py-0.5 text-xs font-semibold capitalize text-on-surface-variant">
                  {activity.activity_type || 'Aktivitas'}
                </span>
              )}
            </div>
            <h4 className="mt-1 break-words font-semibold text-on-surface">{activity.description || activity.activity_type}</h4>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 rounded-lg border border-outline/40 bg-surface-low p-3.5 sm:grid-cols-2 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <div>
            <span className="text-xs text-muted">Pelaku / Operator</span>
            <p className="mt-0.5 text-sm font-semibold text-on-surface">{activity.actor_name || 'Sistem Otomatis'}</p>
            {activity.actor_role && <span className="text-xs capitalize text-muted">Peran: {activity.actor_role}</span>}
          </div>
          <div>
            <span className="text-xs text-muted">NPK</span>
            <p className="mt-0.5 font-mono text-sm font-semibold text-on-surface">{activity.employee_npk || activity.actor_npk || '—'}</p>
          </div>
          <div>
            <span className="text-xs text-muted">Sumber Log</span>
            <p className="mt-0.5 text-sm font-semibold capitalize text-on-surface">{activity.activity_source || 'Portal LMS'}</p>
          </div>
          <div>
            <span className="text-xs text-muted">Waktu Pencatatan</span>
            <p className="mt-0.5 text-sm font-semibold text-on-surface">{formatActivityDate(activity.created_at)}</p>
          </div>
        </div>

        {activity.item_label && (
          <div className="rounded-lg border border-outline/40 bg-surface-low p-3 text-xs text-on-surface-variant dark:border-[#2e2e2e] dark:bg-[#242424]/40">
            <span className="font-semibold text-muted">Target Item / Resource: </span>
            <span className="font-mono font-medium text-on-surface">{activity.item_label}</span>
          </div>
        )}

        {activity.message && (
          <div className="space-y-1">
            <span className="text-xs font-semibold text-muted">Pesan Log / Detail Output:</span>
            <div className="max-h-48 overflow-y-auto rounded-lg border border-outline/40 bg-white p-3 font-mono text-xs leading-relaxed text-on-surface dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <pre className="whitespace-pre-wrap break-words font-mono">{activity.message}</pre>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          {typeof onDelete === 'function' && (
            <Button type="button" variant="danger" icon={<Trash2 className="size-3.5" />} onClick={() => void onDelete(activity)}>
              Hapus Log
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose}>Tutup</Button>
        </div>
      </div>
    </Modal>
  );
}

