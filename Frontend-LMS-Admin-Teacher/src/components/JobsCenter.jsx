import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, API_BASE, authToken } from '../api/client';
import JobProgressBody from './jobs-center/JobProgressBody';
import JobSelectorDropdown from './jobs-center/JobSelectorDropdown';
import {
  activeStatuses,
  clampPosition,
  getJobSettledAtMs,
  IDLE_AUTO_DISMISS_MS,
  jobTypeLabels,
  loadPosition,
  mergeJobEvents,
  mergeJobSnapshot,
  normalizeJobProgress,
  positionStorageKey,
  statusLabels,
} from './jobs-center/utils/jobsCenterUtils';

const DISMISSED_JOB_ID_KEY = 'dls_jobs_dismissed_job_id';

function readDismissedJobId() {
  try {
    return Number(localStorage.getItem(DISMISSED_JOB_ID_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function writeDismissedJobId(id) {
  try {
    if (id > 0) localStorage.setItem(DISMISSED_JOB_ID_KEY, String(id));
    else localStorage.removeItem(DISMISSED_JOB_ID_KEY);
  } catch {}
}

// Draggable floating background-job monitor supporting SSE progress streams with polling fallback,
// pause/resume/stop controls, 1-minute idle auto-dismiss, per-item error filtering, and persisted position.
export default function JobsCenter() {
  const [jobs, setJobs] = useState([]);
  const [jobId, setJobId] = useState(null);
  const [job, setJob] = useState(null);
  const [events, setEvents] = useState([]);
  const [expanded, setExpanded] = useState(true);
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem('dls_jobs_center_hidden') === 'true';
    } catch {
      return false;
    }
  });
  const [dismissedIdle, setDismissedIdle] = useState(false);
  const [idleSecondsLeft, setIdleSecondsLeft] = useState(null);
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
  const streamRunRef = useRef(0);
  const settledDispatchedRef = useRef(new Set());
  const settledObservedAtRef = useRef({});
  const dismissedJobIdRef = useRef(readDismissedJobId());

  const notifyJobSettled = useCallback((targetJobId) => {
    const id = Number(targetJobId);
    if (!id) return;
    if (!settledObservedAtRef.current[id]) settledObservedAtRef.current[id] = Date.now();
    if (settledDispatchedRef.current.has(id)) return;
    settledDispatchedRef.current.add(id);
    window.dispatchEvent(new CustomEvent('dls_job_settled', { detail: { jobId: id } }));
  }, []);

  const dismissQueuePanel = useCallback((maxId = 0) => {
    const targetId = Math.max(dismissedJobIdRef.current, Number(maxId) || 0, Number(jobIdRef.current) || 0);
    if (targetId > 0) {
      dismissedJobIdRef.current = targetId;
      writeDismissedJobId(targetId);
    }
    setDismissedIdle(true);
    setIdleSecondsLeft(null);
    setShowJobSelector(false);
    setHidden(true);
    setJobId(null);
    setJob(null);
    try {
      localStorage.removeItem('dls_active_job_id');
    } catch {}
  }, []);

  useEffect(() => {
    jobIdRef.current = jobId;
  }, [jobId]);

  const currentJob = useMemo(() => {
    if (Number(job?.job_id) === Number(jobId)) return job;
    return jobs.find((item) => Number(item.job_id) === Number(jobId)) || job;
  }, [jobs, jobId, job]);

  const hasActiveJobs = useMemo(
    () =>
      Boolean((currentJob && activeStatuses.has(currentJob.status)) || jobs.some((j) => activeStatuses.has(j.status))),
    [currentJob, jobs]
  );

  // Completely hides the finished queue UI after 1 minute with no active background jobs.
  useEffect(() => {
    if (!currentJob || hasActiveJobs) return undefined;
    const id = Number(currentJob.job_id || 0);
    const settledAtMs = getJobSettledAtMs(currentJob, settledObservedAtRef.current[id] || null);
    const updateRemaining = () => {
      const elapsed = Math.max(0, Date.now() - settledAtMs);
      const remaining = IDLE_AUTO_DISMISS_MS - elapsed;
      if (remaining <= 0) {
        const latestId = Math.max(id, ...jobs.map((j) => Number(j.job_id) || 0));
        dismissQueuePanel(latestId);
        return false;
      }
      setIdleSecondsLeft(Math.ceil(remaining / 1000));
      return true;
    };
    const ticker = setInterval(() => {
      if (!updateRemaining()) clearInterval(ticker);
    }, 1000);
    return () => clearInterval(ticker);
  }, [currentJob, hasActiveJobs, jobs, dismissQueuePanel]);

  const resolveCandidateJob = (nextJobs, preferredJobId) => {
    const currentActive = nextJobs.find(
      (item) => Number(item.job_id) === Number(jobIdRef.current) && activeStatuses.has(item.status)
    );
    const activeJob = nextJobs.find((item) => activeStatuses.has(item.status));
    const savedId = Number(preferredJobId || jobIdRef.current || localStorage.getItem('dls_active_job_id'));
    const candidate =
      (preferredJobId && nextJobs.find((item) => Number(item.job_id) === Number(preferredJobId))) ||
      currentActive ||
      activeJob ||
      nextJobs.find((item) => Number(item.job_id) === savedId) ||
      nextJobs[0];
    return { candidate, activeJob };
  };

  const shouldIgnoreStaleCandidate = (candidate, targetPreferred) => {
    const pendingJobId = Math.max(targetPreferred, Number(jobIdRef.current) || 0);
    return (
      pendingJobId > 0 &&
      Number(candidate.job_id) < pendingJobId &&
      !activeStatuses.has(candidate.status) &&
      lastAutoShownJobIdRef.current === pendingJobId
    );
  };

  const applyIdleCountdown = useCallback(
    (candidate, nextId) => {
      if (activeStatuses.has(candidate.status)) {
        setIdleSecondsLeft(null);
        return;
      }
      notifyJobSettled(nextId);
      const settledAtMs = getJobSettledAtMs(candidate, settledObservedAtRef.current[nextId] || null);
      const remaining = Math.max(0, IDLE_AUTO_DISMISS_MS - Math.max(0, Date.now() - settledAtMs));
      setIdleSecondsLeft(Math.ceil(remaining / 1000));
    },
    [notifyJobSettled]
  );

  const refreshJobs = useCallback(
    async (preferredJobId = null) => {
      try {
        const nextJobs = (await api('/jobs')).jobs || [];
        setJobs(nextJobs);
        nextJobs.forEach((j) => {
          if (!activeStatuses.has(j.status) && Number(j.job_id) === Number(jobIdRef.current))
            notifyJobSettled(j.job_id);
        });
        const targetPreferred = Number(preferredJobId || 0);
        const { candidate, activeJob } = resolveCandidateJob(nextJobs, preferredJobId);
        if (!candidate) {
          if (targetPreferred > 0) return;
          setJobId(null);
          setJob(null);
          try {
            localStorage.removeItem('dls_active_job_id');
          } catch {}
          return;
        }

        if (shouldIgnoreStaleCandidate(candidate, targetPreferred)) return;

        const nextId = Number(candidate.job_id);
        const candidateActive = activeStatuses.has(candidate.status) || Boolean(activeJob);
        if (!candidateActive) {
          const staleMs = Date.now() - getJobSettledAtMs(candidate, settledObservedAtRef.current[nextId] || null);
          if (nextId <= dismissedJobIdRef.current || (!preferredJobId && staleMs >= IDLE_AUTO_DISMISS_MS)) {
            dismissQueuePanel(nextId);
            return;
          }
        } else {
          setDismissedIdle(false);
        }

        setJobId(nextId);
        setJob((previous) => mergeJobSnapshot(previous, candidate));
        localStorage.setItem('dls_active_job_id', String(nextId));
        applyIdleCountdown(candidate, nextId);
        if (activeStatuses.has(candidate.status) && lastAutoShownJobIdRef.current !== nextId) {
          lastAutoShownJobIdRef.current = nextId;
          setDismissedIdle(false);
          setHidden(false);
          setExpanded(true);
        }
      } catch {}
    },
    [applyIdleCountdown, dismissQueuePanel, notifyJobSettled]
  );

  useEffect(() => {
    void Promise.resolve().then(() => refreshJobs());
    const onJobCreated = (event) => {
      const nextId = Number(event?.detail?.jobId || event?.detail?.job?.job_id || 0);
      if (nextId > 0) {
        lastAutoShownJobIdRef.current = nextId;
        if (nextId > dismissedJobIdRef.current) {
          dismissedJobIdRef.current = 0;
          writeDismissedJobId(0);
        }
        delete settledObservedAtRef.current[nextId];
        setDismissedIdle(false);
        setIdleSecondsLeft(null);
        setShowOnlyErrors(false);
        setJobId(nextId);
        setJob(
          event?.detail?.job || {
            job_id: nextId,
            job_type: event?.detail?.jobType || 'users',
            status: 'queued',
            total_items: Number(event?.detail?.total) || 1,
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
        setDismissedIdle(false);
        void refreshJobs();
      }
    };
    const onFocus = () => refreshJobs();
    window.addEventListener('dls_job_created', onJobCreated);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('dls_job_created', onJobCreated);
      window.removeEventListener('focus', onFocus);
    };
  }, [refreshJobs]);

  // Poll the job summary list only while at least one background job is still active.
  useEffect(() => {
    if (!hasActiveJobs) return undefined;
    const timer = setInterval(() => {
      void refreshJobs();
    }, 2500);
    return () => clearInterval(timer);
  }, [hasActiveJobs, refreshJobs]);

  const [lastStreamJobId, setLastStreamJobId] = useState(jobId);
  if (lastStreamJobId !== jobId) {
    setLastStreamJobId(jobId);
    setEvents([]);
    setShowOnlyErrors(false);
  }

  useEffect(() => {
    if (!jobId) return undefined;
    let mounted = true;
    const runId = ++streamRunRef.current;
    const isStaleRun = () => !mounted || streamRunRef.current !== runId;
    let fallbackTimer = null;
    let settled = false;
    let lastEventCursor = 0;

    const stopPolling = () => {
      settled = true;
      if (fallbackTimer) {
        clearInterval(fallbackTimer);
        fallbackTimer = null;
      }
    };

    const pollJobEvents = async () => {
      try {
        const result = await api(`/jobs/${jobId}/events?after=${lastEventCursor}`);
        if (isStaleRun()) return;
        if (result.job) {
          setJob((previous) => mergeJobSnapshot(previous, result.job));
          if (!activeStatuses.has(result.job.status)) {
            stopPolling();
            notifyJobSettled(jobId);
            const settledAtMs = getJobSettledAtMs(result.job, settledObservedAtRef.current[jobId] || null);
            const remaining = Math.max(0, IDLE_AUTO_DISMISS_MS - Math.max(0, Date.now() - settledAtMs));
            setIdleSecondsLeft(Math.ceil(remaining / 1000));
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
      const tokenQuery = token ? `?token=${encodeURIComponent(token)}` : '';
      stream = new EventSource(`${API_BASE}/jobs/${jobId}/stream${tokenQuery}`, { withCredentials: true });
      stream.addEventListener('progress', (event) => {
        if (isStaleRun()) return;
        try {
          const value = JSON.parse(event.data);
          setJob((previous) => mergeJobSnapshot(previous, { ...value, job_id: jobId }));
          if (!activeStatuses.has(value.status)) {
            stopPolling();
            notifyJobSettled(jobId);
            const settledAtMs = getJobSettledAtMs(
              { ...value, job_id: jobId },
              settledObservedAtRef.current[jobId] || null
            );
            const remaining = Math.max(0, IDLE_AUTO_DISMISS_MS - Math.max(0, Date.now() - settledAtMs));
            setIdleSecondsLeft(Math.ceil(remaining / 1000));
            void refreshJobs();
          }
        } catch {}
      });
      stream.addEventListener('item', (event) => {
        if (isStaleRun()) return;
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
        if (isStaleRun()) return;
        stopPolling();
        try {
          stream.close();
        } catch {}
        notifyJobSettled(jobId);
        void refreshJobs();
      });
      stream.onerror = () => {};
    } catch {}

    if (!settled && !isStaleRun()) {
      fallbackTimer = setInterval(() => {
        if (isStaleRun() || settled) {
          stopPolling();
          return;
        }
        void pollJobEvents();
      }, 1200);
    }
    return () => {
      mounted = false;
      if (fallbackTimer) clearInterval(fallbackTimer);
      if (stream) {
        try {
          stream.close();
        } catch {}
      }
    };
  }, [jobId, refreshJobs, notifyJobSettled]);

  const [lastTypedSource, setLastTypedSource] = useState(currentJob?.current_item || '');
  const currentText = currentJob?.current_item || '';
  if (lastTypedSource !== currentText) {
    setLastTypedSource(currentText);
    setTypedCurrent('');
  }

  useEffect(() => {
    if (!currentText) return undefined;
    let index = 0;
    const timer = setInterval(() => {
      index += 1;
      setTypedCurrent(currentText.slice(0, index));
      if (index >= currentText.length) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  }, [currentText]);

  useEffect(() => {
    try {
      localStorage.setItem('dls_jobs_center_hidden', String(hidden));
    } catch {}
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
    setBusy(true);
    setControlError('');
    try {
      await api(`/jobs/${currentJob.job_id}/${action}`, { method: 'POST' });
      await refreshJobs();
    } catch (error) {
      setControlError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleClearCompleted() {
    setBusy(true);
    setControlError('');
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
        setJobId(null);
        setJob(null);
        setHidden(true);
      }
    } catch (error) {
      setControlError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteJob(event, targetJobId) {
    event.stopPropagation();
    setBusy(true);
    setControlError('');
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
          setJobId(null);
          setJob(null);
          setHidden(true);
        }
      }
    } catch (error) {
      setControlError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const activeJobList = useMemo(() => jobs.filter((item) => activeStatuses.has(item.status)), [jobs]);
  const completedJobList = useMemo(() => jobs.filter((item) => !activeStatuses.has(item.status)), [jobs]);

  const effectiveIdleSeconds = !currentJob || hasActiveJobs ? null : idleSecondsLeft;

  if (!currentJob || (dismissedIdle && !hasActiveJobs)) return null;
  const { percent } = normalizeJobProgress(currentJob);
  const isActive = activeStatuses.has(currentJob.status);
  const floatingPosition = position
    ? { left: `${position.left}px`, top: `${position.top}px`, right: 'auto', bottom: 'auto' }
    : undefined;
  const headerThemeClass =
    {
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
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      element,
    };
    setPosition(clampPosition(rect.left, rect.top, element));
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {}
  }

  function moveDrag(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setPosition(
      clampPosition(drag.left + event.clientX - drag.startX, drag.top + event.clientY - drag.startY, drag.element)
    );
  }

  function endDrag(event) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId))
        event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {}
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
      <div
        ref={restoreRef}
        style={floatingPosition}
        className={`fixed bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+4.25rem))] right-[max(0.75rem,env(safe-area-inset-right))] z-[60] inline-flex min-h-9 max-w-[calc(100vw-1.5rem)] items-center overflow-hidden rounded-full border text-xs font-semibold text-white shadow-lg sm:bottom-20 sm:right-6 ${headerThemeClass}`}
        aria-label="Antrean tersembunyi"
      >
        <button
          type="button"
          data-dls-action-ignore="true"
          onClick={() => setHidden(false)}
          className="inline-flex min-h-9 min-w-0 items-center gap-1.5 px-3 py-1.5 text-left text-white hover:bg-black/15"
          aria-label={`Tampilkan antrean ${currentJob.job_id}, progres ${percent}%`}
          title="Tampilkan progres antrean"
        >
          <span className="material-symbol text-base text-white" aria-hidden="true">
            {isActive ? 'pending_actions' : 'task_alt'}
          </span>
          <span className="max-w-40 truncate">
            Antrean #{currentJob.job_id} · {percent}%
          </span>
        </button>
        <button
          type="button"
          data-dls-action-ignore="true"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={nudgePosition}
          title="Seret untuk memindahkan; gunakan tombol panah untuk menggeser"
          aria-label="Pindahkan tombol antrean"
          className="inline-flex touch-none cursor-move self-stretch border-l border-white/40 px-2 text-white hover:bg-black/15 items-center"
        >
          <span className="material-symbol text-sm" aria-hidden="true">
            drag_indicator
          </span>
        </button>
      </div>
    );
  }

  return (
    <aside
      ref={panelRef}
      style={floatingPosition}
      className="fixed bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+4.25rem))] right-[max(0.75rem,env(safe-area-inset-right))] z-[60] w-[min(22rem,calc(100vw-1.5rem))] max-h-[min(28rem,calc(100dvh-7rem))] overflow-hidden rounded-xl border border-outline bg-white shadow-[0_12px_28px_rgba(0,0,0,0.16)] sm:bottom-20 sm:right-6 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] text-xs"
      aria-label="Progress antrean"
    >
      <div className={`flex items-center justify-between gap-1.5 border-b px-3 py-2 text-white ${headerThemeClass}`}>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
          <span className="material-symbol text-base text-white shrink-0" aria-hidden="true">
            {isActive ? 'pending_actions' : 'task_alt'}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={() => jobs.length > 1 && setShowJobSelector((prev) => !prev)}
                className="flex items-center gap-0.5 truncate text-xs font-bold text-white hover:underline cursor-pointer"
                title={jobs.length > 1 ? 'Pilih antrean lain' : undefined}
              >
                <span>Antrean #{currentJob.job_id}</span>
                {jobs.length > 1 && <span className="material-symbol text-xs">arrow_drop_down</span>}
              </button>
              <span className="truncate rounded-sm bg-white/20 px-1 py-0.2 text-[9.5px] font-medium text-white">
                {jobTypeLabels[currentJob.job_type] || currentJob.job_type}
              </span>
            </div>
            <span className="block truncate text-[10px] text-white/90">
              {statusLabels[currentJob.status] || currentJob.status}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5" data-dls-action-layout-ignore="true">
          <button
            type="button"
            data-dls-action-ignore="true"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={nudgePosition}
            title="Seret untuk memindahkan; gunakan tombol panah untuk menggeser"
            aria-label="Pindahkan modal antrean"
            className="inline-flex touch-none cursor-move rounded-md border border-white/60 bg-white/10 p-1 text-white hover:bg-white hover:text-primary transition"
          >
            <span className="material-symbol text-xs" aria-hidden="true">
              drag_indicator
            </span>
          </button>
          {['stopped', 'failed'].includes(currentJob.status) && currentJob.processed_items < currentJob.total_items && (
            <button
              type="button"
              data-dls-action-ignore="true"
              disabled={busy}
              onClick={() => control('resume')}
              title="Lanjutkan antrean"
              aria-label="Lanjutkan antrean"
              className="rounded-md border border-white/60 bg-white/10 p-1 text-white hover:bg-white hover:text-primary disabled:opacity-50 transition"
            >
              <span className="material-symbol text-xs">play_arrow</span>
            </button>
          )}
          {isActive && (
            <button
              type="button"
              data-dls-action-ignore="true"
              disabled={busy || currentJob.status === 'stopping'}
              onClick={() => control('stop')}
              title="Hentikan antrean"
              aria-label="Hentikan antrean"
              className="rounded-md border border-white/60 bg-white/10 p-1 text-white hover:bg-white hover:text-primary disabled:opacity-50 transition"
            >
              <span className="material-symbol text-xs">stop</span>
            </button>
          )}
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => setExpanded((value) => !value)}
            title={expanded ? 'Ciutkan progress' : 'Tampilkan progress'}
            aria-label={expanded ? 'Ciutkan progress' : 'Tampilkan progress'}
            className="rounded-md border border-white/60 bg-white/10 p-1 text-white hover:bg-white hover:text-primary transition"
          >
            <span className="material-symbol text-xs">{expanded ? 'expand_more' : 'expand_less'}</span>
          </button>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => {
              if (!hasActiveJobs) {
                dismissQueuePanel(Math.max(Number(currentJob.job_id) || 0, ...jobs.map((j) => Number(j.job_id) || 0)));
              } else {
                try {
                  localStorage.removeItem('dls_active_job_id');
                } catch {}
                setHidden(true);
              }
            }}
            title={!hasActiveJobs ? 'Tutup antrean' : 'Kecilkan antrean'}
            aria-label="Tutup modal antrean"
            className="rounded-md border border-white/60 bg-white/10 p-1 text-white hover:bg-white hover:text-primary transition"
          >
            <span className="material-symbol text-xs" aria-hidden="true">
              close
            </span>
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
          idleSecondsLeft={effectiveIdleSeconds}
          onDismissBanner={() => {
            const remainingActive = jobs.find((item) => activeStatuses.has(item.status));
            if (remainingActive) {
              try {
                localStorage.removeItem('dls_active_job_id');
              } catch {}
              setJobId(Number(remainingActive.job_id));
              setJob(remainingActive);
              localStorage.setItem('dls_active_job_id', String(remainingActive.job_id));
            } else {
              dismissQueuePanel(Math.max(Number(currentJob.job_id) || 0, ...jobs.map((j) => Number(j.job_id) || 0)));
            }
          }}
        />
      )}
    </aside>
  );
}
