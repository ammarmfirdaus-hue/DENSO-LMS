import { useEffect, useMemo, useRef, useState } from 'react';
import { api, API_BASE, authToken } from '../api/client';
import JobProgressBody from './jobs-center/JobProgressBody';
import JobSelectorDropdown from './jobs-center/JobSelectorDropdown';
import {
  activeStatuses,
  clampPosition,
  jobTypeLabels,
  loadPosition,
  mergeJobEvents,
  mergeJobSnapshot,
  positionStorageKey,
  statusLabels,
} from './jobs-center/utils';

// Draggable floating background-job monitor supporting SSE progress streams with polling fallback,
// pause/resume/stop controls, per-item error filtering, and persisted viewport position.
export default function JobsCenter() {
  const [jobs, setJobs] = useState([]);
  const [jobId, setJobId] = useState(null);
  const [job, setJob] = useState(null);
  const [events, setEvents] = useState([]);
  const [expanded, setExpanded] = useState(true);
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem('dls_jobs_center_hidden') !== 'false'; } catch { return true; }
  });
  const [position, setPosition] = useState(loadPosition);
  const [busy, setBusy] = useState(false);
  const [typedCurrent, setTypedCurrent] = useState('');
  const [controlError, setControlError] = useState('');
  const [showOnlyErrors, setShowOnlyErrors] = useState(false);
  const [showJobSelector, setShowJobSelector] = useState(false);
  const panelRef = useRef(null);
  const restoreRef = useRef(null);
  const dragRef = useRef(null);
  const lastAutoShownJobIdRef = useRef(0);
  const jobIdRef = useRef(null);
  const settledDispatchedRef = useRef(new Set());

  function notifyJobSettled(targetJobId) {
    const id = Number(targetJobId);
    if (!id || settledDispatchedRef.current.has(id)) return;
    settledDispatchedRef.current.add(id);
    window.dispatchEvent(new CustomEvent('dls_job_settled', { detail: { jobId: id } }));
  }

  useEffect(() => { jobIdRef.current = jobId; }, [jobId]);

  const currentJob = useMemo(() => {
    if (Number(job?.job_id) === Number(jobId)) return job;
    return jobs.find((item) => Number(item.job_id) === Number(jobId)) || job;
  }, [jobs, jobId, job]);

  useEffect(() => {
    if (!currentJob || activeStatuses.has(currentJob.status)) return undefined;
    if (jobs.some((j) => activeStatuses.has(j.status))) return undefined;
    const timer = setTimeout(() => {
      setHidden(true);
      try { localStorage.removeItem('dls_active_job_id'); } catch {}
    }, 6000);
    return () => clearTimeout(timer);
  }, [currentJob?.status, currentJob?.job_id, jobs]);

  async function refreshJobs(preferredJobId = null) {
    try {
      const nextJobs = (await api('/jobs')).jobs || [];
      setJobs(nextJobs);
      nextJobs.forEach((j) => {
        if (!activeStatuses.has(j.status) && Number(j.job_id) === Number(jobIdRef.current)) notifyJobSettled(j.job_id);
      });
      const currentActive = nextJobs.find((item) => Number(item.job_id) === Number(jobIdRef.current) && activeStatuses.has(item.status));
      const activeJob = nextJobs.find((item) => activeStatuses.has(item.status));
      const savedId = Number(preferredJobId || jobIdRef.current || localStorage.getItem('dls_active_job_id'));
      const selected =
        (preferredJobId && nextJobs.find((item) => Number(item.job_id) === Number(preferredJobId))) ||
        currentActive ||
        activeJob ||
        nextJobs.find((item) => Number(item.job_id) === savedId) ||
        nextJobs[0];

      if (selected) {
        const nextId = Number(selected.job_id);
        setJobId(nextId);
        setJob((previous) => mergeJobSnapshot(previous, selected));
        localStorage.setItem('dls_active_job_id', String(nextId));
        if (!activeStatuses.has(selected.status)) notifyJobSettled(nextId);
        if (activeStatuses.has(selected.status) && lastAutoShownJobIdRef.current !== nextId) {
          lastAutoShownJobIdRef.current = nextId;
          setHidden(false);
          setExpanded(true);
        }
      } else {
        setJobId(null);
        setJob(null);
        try { localStorage.removeItem('dls_active_job_id'); } catch {}
      }
    } catch {}
  }

  useEffect(() => {
    void refreshJobs();
    const timer = setInterval(() => refreshJobs(), 2000);
    const onJobCreated = (event) => {
      const nextId = Number(event?.detail?.jobId || event?.detail?.job?.job_id || 0);
      if (nextId > 0) {
        lastAutoShownJobIdRef.current = nextId;
        setJobId(nextId);
        setJob(
          event?.detail?.job || {
            job_id: nextId,
            status: 'queued',
            total_items: event?.detail?.total || 1,
            processed_items: 0,
            success_count: 0,
            failure_count: 0,
            current_item: null,
            updated_at: new Date().toISOString(),
          }
        );
        setHidden(false);
        setExpanded(true);
        void refreshJobs(nextId);
      } else {
        void refreshJobs();
      }
    };
    const onFocus = () => refreshJobs();
    window.addEventListener('dls_job_created', onJobCreated);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('dls_job_created', onJobCreated);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    if (!jobId) return undefined;
    let mounted = true;
    let fallbackTimer = null;
    let lastEventCursor = 0;
    setEvents([]);

    const pollJobEvents = async () => {
      try {
        const result = await api(`/jobs/${jobId}/events?after=${lastEventCursor}`);
        if (!mounted) return;
        if (result.job) {
          setJob((previous) => mergeJobSnapshot(previous, result.job));
          if (!activeStatuses.has(result.job.status)) {
            notifyJobSettled(jobId);
            if (fallbackTimer) clearInterval(fallbackTimer);
          }
        }
        if (Array.isArray(result.events) && result.events.length > 0) {
          setEvents((previous) => mergeJobEvents(previous, result.events));
          const maxId = Math.max(...result.events.map((e) => Number(e.event_id) || 0));
          if (maxId > lastEventCursor) lastEventCursor = maxId;
          result.events.forEach((item) => {
            if (item.item_status === 'completed' || item.item_status === 'failed') {
              window.dispatchEvent(new CustomEvent('dls_job_item_settled', { detail: { jobId, item } }));
            }
          });
        }
      } catch {}
    };
    void pollJobEvents();

    let stream = null;
    try {
      const token = authToken.get();
      stream = new EventSource(`${API_BASE}/jobs/${jobId}/stream${token ? `?token=${encodeURIComponent(token)}` : ''}`, { withCredentials: true });
      stream.addEventListener('progress', (event) => {
        try {
          const value = JSON.parse(event.data);
          setJob((previous) => mergeJobSnapshot(previous, { ...value, job_id: jobId }));
          if (!activeStatuses.has(value.status)) {
            notifyJobSettled(jobId);
            void refreshJobs();
          }
        } catch {}
      });
      stream.addEventListener('item', (event) => {
        try {
          const item = JSON.parse(event.data);
          const eventId = Number(item.event_id) || 0;
          if (eventId > lastEventCursor) lastEventCursor = eventId;
          setEvents((previous) => mergeJobEvents(previous, [item]));
          if (item.item_status === 'completed' || item.item_status === 'failed') {
            window.dispatchEvent(new CustomEvent('dls_job_item_settled', { detail: { jobId, item } }));
          }
        } catch {}
      });
      stream.addEventListener('settled', () => {
        try { stream.close(); } catch {}
        notifyJobSettled(jobId);
        void refreshJobs();
      });
      stream.onerror = () => {};
    } catch {}

    fallbackTimer = setInterval(() => { if (mounted) void pollJobEvents(); }, 1200);
    return () => {
      mounted = false;
      if (fallbackTimer) clearInterval(fallbackTimer);
      if (stream) { try { stream.close(); } catch {} }
    };
  }, [jobId]);

  useEffect(() => {
    const text = currentJob?.current_item || '';
    setTypedCurrent('');
    if (!text) return undefined;
    let index = 0;
    const timer = setInterval(() => {
      index += 1;
      setTypedCurrent(text.slice(0, index));
      if (index >= text.length) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  }, [currentJob?.current_item]);

  useEffect(() => {
    try { localStorage.setItem('dls_jobs_center_hidden', String(hidden)); } catch {}
  }, [hidden]);

  useEffect(() => {
    try {
      if (position) localStorage.setItem(positionStorageKey, JSON.stringify(position));
      else localStorage.removeItem(positionStorageKey);
    } catch {}
  }, [position]);

  const isPositioned = position !== null;
  useEffect(() => {
    if (!isPositioned) return undefined;
    const reposition = () => {
      const element = hidden ? restoreRef.current : panelRef.current;
      setPosition((current) => {
        if (!current) return current;
        const next = clampPosition(current.left, current.top, element);
        return next.left === current.left && next.top === current.top ? current : next;
      });
    };
    window.addEventListener('resize', reposition);
    const observer = !hidden && panelRef.current && 'ResizeObserver' in window ? new ResizeObserver(reposition) : null;
    if (observer) observer.observe(panelRef.current);
    reposition();
    return () => {
      window.removeEventListener('resize', reposition);
      observer?.disconnect();
    };
  }, [hidden, isPositioned]);

  async function control(action) {
    if (!currentJob) return;
    setBusy(true); setControlError('');
    try {
      await api(`/jobs/${currentJob.job_id}/${action}`, { method: 'POST' });
      await refreshJobs();
    } catch (error) { setControlError(error.message); }
    finally { setBusy(false); }
  }

  async function handleClearCompleted() {
    setBusy(true); setControlError('');
    try {
      await api('/jobs/completed', { method: 'DELETE' });
      const nextJobs = (await api('/jobs')).jobs || [];
      setJobs(nextJobs);
      const activeJob = nextJobs.find((item) => activeStatuses.has(item.status));
      if (activeJob) {
        setJobId(Number(activeJob.job_id));
        setJob(activeJob);
        localStorage.setItem('dls_active_job_id', String(activeJob.job_id));
      } else {
        localStorage.removeItem('dls_active_job_id');
        setJobId(null); setJob(null); setHidden(true);
      }
    } catch (error) { setControlError(error.message); }
    finally { setBusy(false); }
  }

  async function handleDeleteJob(event, targetJobId) {
    event.stopPropagation();
    setBusy(true); setControlError('');
    try {
      await api(`/jobs/${targetJobId}`, { method: 'DELETE' });
      const nextJobs = (await api('/jobs')).jobs || [];
      setJobs(nextJobs);
      if (Number(currentJob?.job_id) === Number(targetJobId)) {
        const nextTarget = nextJobs.find((item) => activeStatuses.has(item.status)) || nextJobs[0] || null;
        if (nextTarget) {
          setJobId(Number(nextTarget.job_id));
          setJob(nextTarget);
          localStorage.setItem('dls_active_job_id', String(nextTarget.job_id));
        } else {
          localStorage.removeItem('dls_active_job_id');
          setJobId(null); setJob(null); setHidden(true);
        }
      }
    } catch (error) { setControlError(error.message); }
    finally { setBusy(false); }
  }

  const activeJobList = useMemo(() => jobs.filter((item) => activeStatuses.has(item.status)), [jobs]);
  const completedJobList = useMemo(() => jobs.filter((item) => !activeStatuses.has(item.status)), [jobs]);

  if (!currentJob) return null;
  const percent = currentJob.total_items ? Math.min(100, Math.round((currentJob.processed_items / currentJob.total_items) * 100)) : 0;
  const isActive = activeStatuses.has(currentJob.status);
  const floatingPosition = position ? { left: `${position.left}px`, top: `${position.top}px`, right: 'auto', bottom: 'auto' } : undefined;
  const headerThemeClass = {
    running: 'border-[#B91C1C] bg-[#DC2626]',
    queued: 'border-[#B91C1C] bg-[#DC2626]',
    stopping: 'border-[#B91C1C] bg-[#B91C1C]',
    stopped: 'border-[#B91C1C] bg-[#B91C1C]',
    completed: 'border-[#B91C1C] bg-[#DC2626]',
    completed_with_errors: 'border-[#B91C1C] bg-[#B91C1C]',
    failed: 'border-[#991B1B] bg-[#991B1B]',
  }[currentJob.status] || 'border-[#B91C1C] bg-[#DC2626]';

  function startDrag(event) {
    const element = hidden ? restoreRef.current : panelRef.current;
    if ((event.pointerType === 'mouse' && event.button !== 0) || !element) return;
    event.preventDefault();
    const rect = element.getBoundingClientRect();
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top, element };
    setPosition(clampPosition(rect.left, rect.top, element));
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch {}
  }

  function moveDrag(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setPosition(clampPosition(drag.left + event.clientX - drag.startX, drag.top + event.clientY - drag.startY, drag.element));
  }

  function endDrag(event) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try { if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); } catch {}
  }

  function nudgePosition(event) {
    const offsets = { ArrowUp: [0, -16], ArrowDown: [0, 16], ArrowLeft: [-16, 0], ArrowRight: [16, 0] };
    const offset = offsets[event.key];
    const element = hidden ? restoreRef.current : panelRef.current;
    if (!offset || !element) return;
    event.preventDefault();
    const rect = element.getBoundingClientRect();
    const current = position || { left: rect.left, top: rect.top };
    setPosition(clampPosition(current.left + offset[0], current.top + offset[1], element));
  }

  const displayedEvents = events
    .filter((event) => event.item_no > 0 && event.item_status !== 'processing')
    .filter((event) => !showOnlyErrors || event.item_status === 'failed')
    .slice(-12);

  if (hidden) {
    return (
      <div ref={restoreRef} style={floatingPosition} className={`fixed bottom-20 right-6 z-40 inline-flex min-h-9 max-w-[calc(100vw-1.5rem)] items-center overflow-hidden rounded-full border text-xs font-semibold text-white shadow-lg ${headerThemeClass}`} aria-label="Antrean tersembunyi">
        <button type="button" data-dls-action-ignore="true" onClick={() => setHidden(false)} className="inline-flex min-h-9 min-w-0 items-center gap-1.5 px-3 py-1.5 text-left text-white hover:bg-black/15" aria-label={`Tampilkan antrean ${currentJob.job_id}, progres ${percent}%`} title="Tampilkan progres antrean">
          <span className="material-symbol text-base text-white" aria-hidden="true">{isActive ? 'pending_actions' : 'task_alt'}</span>
          <span className="max-w-40 truncate">Antrean #{currentJob.job_id} · {percent}%</span>
        </button>
        <button type="button" data-dls-action-ignore="true" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={nudgePosition} title="Seret untuk memindahkan; gunakan tombol panah untuk menggeser" aria-label="Pindahkan tombol antrean" className="inline-flex touch-none cursor-move self-stretch border-l border-white/40 px-2 text-white hover:bg-black/15 items-center">
          <span className="material-symbol text-sm" aria-hidden="true">drag_indicator</span>
        </button>
      </div>
    );
  }

  return (
    <aside ref={panelRef} style={floatingPosition} className="fixed bottom-20 right-6 z-40 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-outline bg-white shadow-[0_12px_28px_rgba(0,0,0,0.16)] dark:border-[#3f3f3f] dark:bg-[#1a1a1a] text-xs" aria-label="Progress antrean">
      <div className={`flex items-center justify-between gap-1.5 border-b px-3 py-2 text-white ${headerThemeClass}`}>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
          <span className="material-symbol text-base text-white shrink-0" aria-hidden="true">{isActive ? 'pending_actions' : 'task_alt'}</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <button type="button" data-dls-action-ignore="true" onClick={() => jobs.length > 1 && setShowJobSelector((prev) => !prev)} className="flex items-center gap-0.5 truncate text-xs font-bold text-white hover:underline cursor-pointer" title={jobs.length > 1 ? 'Pilih antrean lain' : undefined}>
                <span>Antrean #{currentJob.job_id}</span>
                {jobs.length > 1 && <span className="material-symbol text-xs">arrow_drop_down</span>}
              </button>
              <span className="truncate rounded-sm bg-white/20 px-1 py-0.2 text-[9.5px] font-medium text-white">{jobTypeLabels[currentJob.job_type] || currentJob.job_type}</span>
            </div>
            <span className="block truncate text-[10px] text-white/90">{statusLabels[currentJob.status] || currentJob.status}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5" data-dls-action-layout-ignore="true">
          <button type="button" data-dls-action-ignore="true" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={nudgePosition} title="Seret untuk memindahkan; gunakan tombol panah untuk menggeser" aria-label="Pindahkan modal antrean" className="inline-flex touch-none cursor-move rounded-md border border-white/60 bg-white/10 p-1 text-white hover:bg-white hover:text-primary transition">
            <span className="material-symbol text-xs" aria-hidden="true">drag_indicator</span>
          </button>
          {['stopped', 'failed'].includes(currentJob.status) && currentJob.processed_items < currentJob.total_items && (
            <button type="button" data-dls-action-ignore="true" disabled={busy} onClick={() => control('resume')} title="Lanjutkan antrean" aria-label="Lanjutkan antrean" className="rounded-md border border-white/60 bg-white/10 p-1 text-white hover:bg-white hover:text-primary disabled:opacity-50 transition">
              <span className="material-symbol text-xs">play_arrow</span>
            </button>
          )}
          {isActive && (
            <button type="button" data-dls-action-ignore="true" disabled={busy || currentJob.status === 'stopping'} onClick={() => control('stop')} title="Hentikan antrean" aria-label="Hentikan antrean" className="rounded-md border border-white/60 bg-white/10 p-1 text-white hover:bg-white hover:text-primary disabled:opacity-50 transition">
              <span className="material-symbol text-xs">stop</span>
            </button>
          )}
          <button type="button" data-dls-action-ignore="true" onClick={() => setExpanded((value) => !value)} title={expanded ? 'Ciutkan progress' : 'Tampilkan progress'} aria-label={expanded ? 'Ciutkan progress' : 'Tampilkan progress'} className="rounded-md border border-white/60 bg-white/10 p-1 text-white hover:bg-white hover:text-primary transition">
            <span className="material-symbol text-xs">{expanded ? 'expand_more' : 'expand_less'}</span>
          </button>
          <button type="button" data-dls-action-ignore="true" onClick={() => { try { localStorage.removeItem('dls_active_job_id'); } catch {} setHidden(true); }} title="Tutup antrean" aria-label="Tutup modal antrean" className="rounded-md border border-white/60 bg-white/10 p-1 text-white hover:bg-white hover:text-primary transition">
            <span className="material-symbol text-xs" aria-hidden="true">close</span>
          </button>
        </div>
      </div>

      {showJobSelector && (
        <JobSelectorDropdown
          jobs={jobs}
          activeJobList={activeJobList}
          completedJobList={completedJobList}
          currentJob={currentJob}
          busy={busy}
          onSelectJob={(item) => {
            setJobId(Number(item.job_id));
            setJob(item);
            localStorage.setItem('dls_active_job_id', String(item.job_id));
            setShowJobSelector(false);
          }}
          onClearCompleted={handleClearCompleted}
          onDeleteJob={handleDeleteJob}
        />
      )}

      {expanded && (
        <JobProgressBody
          currentJob={currentJob}
          percent={percent}
          isActive={isActive}
          typedCurrent={typedCurrent}
          showOnlyErrors={showOnlyErrors}
          setShowOnlyErrors={setShowOnlyErrors}
          controlError={controlError}
          displayedEvents={displayedEvents}
          events={events}
          onDismissBanner={() => {
            try { localStorage.removeItem('dls_active_job_id'); } catch {}
            const remainingActive = jobs.find((item) => activeStatuses.has(item.status));
            if (remainingActive) {
              setJobId(Number(remainingActive.job_id));
              setJob(remainingActive);
              localStorage.setItem('dls_active_job_id', String(remainingActive.job_id));
            } else {
              setHidden(true);
            }
          }}
        />
      )}
    </aside>
  );
}
