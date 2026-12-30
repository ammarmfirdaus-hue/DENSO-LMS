import PropTypes from 'prop-types';
import { jobTypeLabels, statusLabels } from './utils/jobsCenterUtils';

// Dropdown panel listing active and completed background jobs with delete/clear actions.
export default function JobSelectorDropdown({
  jobs,
  activeJobList,
  completedJobList,
  currentJob,
  busy,
  onSelectJob,
  onClearCompleted,
  onDeleteJob,
}) {
  return (
    <div className="max-h-56 overflow-y-auto border-b border-outline bg-slate-50 p-2 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
      <div className="flex items-center justify-between pb-1.5 pt-0.5 border-b border-slate-200 dark:border-[#2e2e2e] mb-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Daftar Antrean ({jobs.length})
        </span>
        {completedJobList.length > 0 && (
          <button
            type="button"
            data-dls-action-ignore="true"
            disabled={busy}
            onClick={onClearCompleted}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-600 hover:text-red-700 dark:text-red-400 hover:underline cursor-pointer disabled:opacity-50"
            title="Hapus semua antrean yang sudah selesai"
          >
            <span className="material-symbol text-xs">delete_sweep</span>
            <span>Bersihkan Selesai</span>
          </button>
        )}
      </div>

      {activeJobList.length > 0 && (
        <div className="mb-2">
          <p className="px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Antrean Berjalan / Menunggu ({activeJobList.length})
          </p>
          <div className="space-y-1">
            {activeJobList.map((item) => {
              const isSelected = Number(item.job_id) === Number(currentJob.job_id);
              return (
                <button
                  key={item.job_id}
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => onSelectJob(item)}
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] transition ${
                    isSelected
                      ? 'bg-primary text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-200 dark:text-[#dedede] dark:hover:bg-[#242424]'
                  }`}
                >
                  <span className="truncate">
                    #{item.job_id} · {jobTypeLabels[item.job_type] || item.job_type}
                  </span>
                  <span className="text-[10px] opacity-80 shrink-0 ml-1.5 font-medium">
                    {statusLabels[item.status] || item.status}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {completedJobList.length > 0 && (
        <div>
          <p className="px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-400">
            Riwayat Selesai ({completedJobList.length})
          </p>
          <div className="space-y-1">
            {completedJobList.map((item) => {
              const isSelected = Number(item.job_id) === Number(currentJob.job_id);
              return (
                <div
                  key={item.job_id}
                  className={`group flex w-full items-center justify-between rounded-lg px-2 py-1 text-[11px] transition ${
                    isSelected
                      ? 'bg-slate-200 dark:bg-[#242424] font-semibold text-slate-900 dark:text-white'
                      : 'text-slate-600 hover:bg-slate-200/70 dark:text-[#b8b8b8] dark:hover:bg-[#242424]/70'
                  }`}
                >
                  <button
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => onSelectJob(item)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center justify-between text-left"
                  >
                    <span className="truncate">
                      #{item.job_id} · {jobTypeLabels[item.job_type] || item.job_type}
                    </span>
                    <span className="ml-1.5 shrink-0 text-[10px] opacity-75">
                      {statusLabels[item.status] || item.status}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-dls-action-ignore="true"
                    disabled={busy}
                    onClick={(e) => onDeleteJob(e, item.job_id)}
                    title="Hapus riwayat antrean ini"
                    aria-label="Hapus riwayat antrean ini"
                    className="ml-1.5 shrink-0 rounded p-0.5 text-slate-400 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-900/50 dark:hover:text-red-300 transition"
                  >
                    <span className="material-symbol text-xs">delete</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

JobSelectorDropdown.propTypes = {
  jobs: PropTypes.array,
  activeJobList: PropTypes.array,
  completedJobList: PropTypes.array,
  currentJob: PropTypes.object,
  busy: PropTypes.bool,
  onSelectJob: PropTypes.func,
  onClearCompleted: PropTypes.func,
  onDeleteJob: PropTypes.func,
};
