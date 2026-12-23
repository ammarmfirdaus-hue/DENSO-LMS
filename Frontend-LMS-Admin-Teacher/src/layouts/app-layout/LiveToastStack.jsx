import { BellRing, History, Maximize2, Minimize2, X } from 'lucide-react';
import { Link } from 'react-router-dom';

// Floating toast banner for real-time incoming notifications and activity events.
export default function LiveToastStack({
  notificationToast,
  notificationToastWide,
  setNotificationToastWide,
  onCloseNotificationToast,
  activityToast,
  activityToastWide,
  setActivityToastWide,
  onCloseActivityToast,
}) {
  return (
    <>
      {notificationToast && (
        <div
          className={`fixed right-3 top-20 z-[61] w-[calc(100vw-1.5rem)] sm:right-6 ${notificationToastWide ? 'max-w-xl' : 'max-w-sm'}`}
          role="status"
          aria-live="polite"
        >
          <div className="dls-card-surface overflow-hidden rounded-xl border-l-4 border-l-primary shadow-[0_12px_28px_rgba(0,0,0,0.16)]">
            <div className="flex items-start gap-3 p-3.5 sm:p-4">
              <BellRing className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="pt-0.5 text-sm font-bold text-on-surface">
                    Notifikasi baru{notificationToast.count > 1 ? ` · ${notificationToast.count}` : ''}
                  </p>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" data-dls-action-ignore="true" onClick={() => setNotificationToastWide((v) => !v)} className="grid size-7 cursor-pointer place-items-center rounded-md border border-outline text-muted hover:bg-surface-low" aria-label={notificationToastWide ? 'Perkecil notifikasi' : 'Lebarkan notifikasi'}>
                      {notificationToastWide ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                    </button>
                    <button type="button" data-dls-action-ignore="true" onClick={onCloseNotificationToast} className="grid size-7 cursor-pointer place-items-center rounded-md border border-outline text-muted hover:bg-surface-low" aria-label="Tutup notifikasi">
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-1 break-words text-sm font-semibold text-on-surface">{notificationToast.notification.title}</p>
                <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-muted">{notificationToast.notification.message}</p>
                <Link to="/notifications" onClick={onCloseNotificationToast} className="mt-2 inline-flex h-8 items-center rounded-md border border-primary/30 px-2.5 text-xs font-semibold text-primary hover:bg-primary/5">
                  Lihat notifikasi
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {activityToast && (
        <div
          className={`fixed right-3 ${notificationToast ? 'top-64' : 'top-20'} z-[60] w-[calc(100vw-1.5rem)] sm:right-6 ${activityToastWide ? 'max-w-xl' : 'max-w-sm'}`}
          role="status"
          aria-live="polite"
        >
          <div className="dls-card-surface overflow-hidden rounded-xl border-l-4 border-l-secondary shadow-[0_12px_28px_rgba(0,0,0,0.16)]">
            <div className="flex items-start gap-3 p-3.5 sm:p-4">
              <History className="mt-0.5 size-5 shrink-0 text-secondary dark:text-[#b8b8b8]" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="pt-0.5 text-sm font-bold text-on-surface">
                    Aktivitas baru{activityToast.count > 1 ? ` · ${activityToast.count}` : ''}
                  </p>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" data-dls-action-ignore="true" onClick={() => setActivityToastWide((v) => !v)} className="grid size-7 cursor-pointer place-items-center rounded-md border border-outline text-muted hover:bg-surface-low" aria-label={activityToastWide ? 'Perkecil pemberitahuan aktivitas' : 'Lebarkan pemberitahuan aktivitas'}>
                      {activityToastWide ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                    </button>
                    <button type="button" data-dls-action-ignore="true" onClick={onCloseActivityToast} className="grid size-7 cursor-pointer place-items-center rounded-md border border-outline text-muted hover:bg-surface-low" aria-label="Tutup pemberitahuan aktivitas">
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-1 line-clamp-2 break-words text-sm text-on-surface">{activityToast.activity.description || 'Aktivitas baru tercatat'}</p>
                <p className="mt-1 text-xs text-muted">
                  {activityToast.activity.actor_name ? `${activityToast.activity.actor_name} · ` : ''}
                  {activityToast.activity.activity_type || 'Aktivitas'}
                </p>
                <Link to="/activity" onClick={onCloseActivityToast} className="mt-2 inline-flex h-8 items-center rounded-md border border-outline px-2.5 text-xs font-semibold text-on-surface hover:bg-surface-low">
                  Lihat aktivitas
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

