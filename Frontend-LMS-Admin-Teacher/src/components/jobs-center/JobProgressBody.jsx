import PropTypes from 'prop-types';
import { labelEvent, normalizeJobProgress } from './utils/jobsCenterUtils';

function ActiveJobStatusLine({ currentJob, typedCurrent }) {
  if (!currentJob.current_item) {
    return (
      <p className="mt-2 text-[11px] font-medium text-slate-500 dark:text-[#8f8f8f]">
        Menjalankan antrean di latar belakang…
      </p>
    );
  }
  return (
    <p className="mt-2 truncate text-[11px] font-medium" title={currentJob.current_item}>
      Sedang diproses: {typedCurrent}
      {typedCurrent.length < currentJob.current_item.length ? '▍' : ''}
    </p>
  );
}

ActiveJobStatusLine.propTypes = {
  currentJob: PropTypes.object.isRequired,
  typedCurrent: PropTypes.string,
};

// Renders the progress bar, settled/active banner, failure toggle, and scrollable event log list.
export default function JobProgressBody({
  currentJob,
  percent,
  isActive,
  typedCurrent,
  showOnlyErrors,
  setShowOnlyErrors,
  controlError,
  displayedEvents,
  events,
  idleSecondsLeft = null,
  onDismissBanner,
}) {
  const counts = normalizeJobProgress(currentJob);
  return (
    <div className="bg-white p-3 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <div className="mb-1.5 flex justify-between text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
        <span>
          {counts.processed} dari {counts.total} diproses
        </span>
        <span className="font-bold text-primary">{percent}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
        <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${percent}%` }} />
      </div>

      {isActive ? (
        <ActiveJobStatusLine currentJob={currentJob} typedCurrent={typedCurrent} />
      ) : (
        <div className="mt-2 flex items-center justify-between gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:bg-[#242424]/70 dark:text-[#dedede]">
          <div className="flex items-center gap-1 min-w-0">
            {currentJob.status === 'completed' && (
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                <span className="material-symbol text-[15px] shrink-0" aria-hidden="true">
                  check_circle
                </span>
                <span>Seluruh {counts.total} item berhasil selesai.</span>
              </span>
            )}
            {currentJob.status === 'completed_with_errors' && (
              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold truncate">
                <span className="material-symbol text-[15px] shrink-0" aria-hidden="true">
                  warning
                </span>
                <span>
                  Selesai ({counts.failure} kendala, {counts.success} berhasil).
                </span>
              </span>
            )}
            {currentJob.status === 'failed' && (
              <span className="flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold truncate">
                <span className="material-symbol text-[15px] shrink-0" aria-hidden="true">
                  error
                </span>
                <span>Antrean terhenti dengan kegagalan.</span>
              </span>
            )}
            {currentJob.status === 'stopped' && (
              <span className="flex items-center gap-1 text-slate-600 dark:text-[#8f8f8f] font-semibold truncate">
                <span className="material-symbol text-[15px] shrink-0" aria-hidden="true">
                  pause_circle
                </span>
                <span>Antrean dihentikan oleh pengguna.</span>
              </span>
            )}
          </div>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onDismissBanner}
            title="Tutup banner antrean ini"
            className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-500 hover:bg-slate-200 hover:text-slate-800 dark:text-[#8f8f8f] dark:hover:bg-[#2e2e2e] dark:hover:text-white transition"
          >
            Tutup
          </button>
        </div>
      )}

      <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-neutral-500 dark:text-neutral-400">
        <span>
          {counts.success} berhasil · {counts.failure} gagal
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {!isActive && idleSecondsLeft !== null && (
            <span
              className="tabular-nums text-[9.5px] text-neutral-400 dark:text-neutral-500"
              title="Panel antrean akan tertutup otomatis setelah 1 menit tidak ada proses"
            >
              Otomatis hilang {idleSecondsLeft}d
            </span>
          )}
          {counts.failure > 0 && (
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={() => setShowOnlyErrors((prev) => !prev)}
              className="font-semibold text-primary hover:underline cursor-pointer"
            >
              {showOnlyErrors ? 'Tampilkan Semua' : 'Lihat Kendala'}
            </button>
          )}
        </div>
      </div>

      {controlError && (
        <p role="alert" className="mt-1 text-[11px] text-red-700">
          {controlError}
        </p>
      )}

      <ol
        className="hidden sm:block mt-2 max-h-32 space-y-1.5 overflow-y-auto border-t border-neutral-200 pt-2 text-[11px] dark:border-neutral-800"
        aria-live="polite"
      >
        {displayedEvents.map((event) => {
          const isFailed = event.item_status === 'failed';
          const isDemoMsg = String(event.message || '').includes('Data demo:');
          return (
            <li
              key={event.event_id}
              className={`flex items-start justify-between gap-2 rounded-md p-1 ${isFailed ? 'bg-red-50 dark:bg-red-950/30' : ''}`}
            >
              <span className="min-w-0">
                <strong className="mr-1 text-neutral-500 dark:text-neutral-400">{event.item_no}.</strong>
                <span className="font-semibold break-words">{event.item_label}</span>
                {event.message && (
                  <span
                    className={`block pl-2 text-[10px] ${isFailed ? 'text-red-700 dark:text-red-400 font-medium' : 'text-neutral-500 dark:text-neutral-400'}`}
                  >
                    {isDemoMsg && (
                      <span className="mr-1 inline-block rounded bg-amber-100 px-1 py-0.2 text-[8.5px] font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                        SIMULASI DEMO
                      </span>
                    )}
                    {event.message}
                  </span>
                )}
              </span>
              <span
                className={`shrink-0 font-semibold text-[10px] ${isFailed ? 'text-red-600 dark:text-red-400' : 'text-neutral-600 dark:text-neutral-400'}`}
              >
                {labelEvent(event)}
              </span>
            </li>
          );
        })}
        {!events.some((event) => event.item_no > 0) && (
          <li className="text-[10px] text-neutral-500 dark:text-neutral-400">Menunggu item pertama…</li>
        )}
      </ol>
    </div>
  );
}

JobProgressBody.propTypes = {
  currentJob: PropTypes.object,
  percent: PropTypes.number,
  isActive: PropTypes.bool,
  typedCurrent: PropTypes.string,
  showOnlyErrors: PropTypes.bool,
  setShowOnlyErrors: PropTypes.func,
  controlError: PropTypes.string,
  displayedEvents: PropTypes.array,
  events: PropTypes.array,
  idleSecondsLeft: PropTypes.number,
  onDismissBanner: PropTypes.func,
};
