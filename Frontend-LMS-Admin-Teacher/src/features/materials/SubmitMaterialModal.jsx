import { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { CheckCircle2, FilePlus2, PlusCircle, Send, X } from 'lucide-react';
import { api } from '../../api/client';
import Button from '../../components/Button';
import StatusBadge from '../../components/StatusBadge';
import usePersistentDraft from '../../hooks/usePersistentDraft';
import showAlert from '../../utils/alert';
import ContentSourceFields from './submit-modal/ContentSourceFields';
import CourseSessionPicker from './submit-modal/CourseSessionPicker';

function resolveMaterialModalDraftKey(initialCourseId, initialSessionId) {
  if (initialSessionId) return `dls_draft_submit_material_modal_s_${initialSessionId}`;
  if (initialCourseId) return `dls_draft_submit_material_modal_c_${initialCourseId}`;
  return 'dls_draft_submit_material_modal_global';
}

function resolveMaterialVideoUrl(urlInput, setUrlInput) {
  let normalized = urlInput.trim();
  if (!normalized) {
    void showAlert.warning('URL Video Diperlukan', 'Silakan masukkan URL video yang valid (YouTube, Vimeo, atau tautan MP4).');
    return null;
  }
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
    setUrlInput(normalized);
  }
  try {
    new URL(normalized);
    return normalized;
  } catch {
    void showAlert.warning('URL Tidak Valid', 'Format URL video tidak valid.');
    return null;
  }
}

function resolveContentAndType({ type, videoSource, htmlContent, urlInput, setUrlInput, file }) {
  if (type === 'text') {
    if (!htmlContent.trim()) {
      void showAlert.warning('Isi Materi Diperlukan', 'Silakan ketikkan konten materi pada editor teks TinyMCE.');
      return null;
    }
    return { finalContent: htmlContent, resolvedType: type };
  }
  if (type === 'video' && videoSource === 'url') {
    const finalContent = resolveMaterialVideoUrl(urlInput, setUrlInput);
    return finalContent ? { finalContent, resolvedType: type } : null;
  }
  if (type === 'video' && videoSource === 'file' && !file) {
    void showAlert.warning('File Video Diperlukan', 'Silakan pilih file video (MP4/WebM/MOV) dari komputer.');
    return null;
  }
  if (type === 'document') {
    if (!file) {
      void showAlert.warning('File Dokumen Diperlukan', 'Silakan unggah file dokumen (PDF/Word/PPT/Excel).');
      return null;
    }
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    return { finalContent: '', resolvedType: isPdf ? 'pdf' : 'document' };
  }
  return { finalContent: '', resolvedType: type };
}

function validateAndPrepareMaterialPayload({
  selectedCourseId,
  selectedSessionId,
  title,
  type,
  videoSource,
  htmlContent,
  urlInput,
  setUrlInput,
  file,
  minReadMinutes,
  titleInputRef,
}) {
  if (!selectedCourseId) { void showAlert.warning('Course Belum Dipilih', 'Silakan pilih course terlebih dahulu.'); return null; }
  if (!selectedSessionId) { void showAlert.warning('Sesi Belum Dipilih', 'Silakan pilih atau buat sesi pembelajaran terlebih dahulu.'); return null; }
  const trimmedTitle = title.trim();
  if (!trimmedTitle) { void showAlert.warning('Judul Wajib Diisi', 'Silakan masukkan judul materi pembelajaran.'); titleInputRef.current?.focus(); return null; }

  const resolved = resolveContentAndType({ type, videoSource, htmlContent, urlInput, setUrlInput, file });
  if (!resolved) return null;

  const needsFile = type === 'document' || (type === 'video' && videoSource === 'file');
  const formData = new FormData();
  formData.set('title', trimmedTitle);
  formData.set('type', resolved.resolvedType);
  formData.set('content', resolved.finalContent);
  formData.set('minReadMinutes', String(Math.max(0, Math.min(180, Number(minReadMinutes || 0)))));
  formData.set('sortOrder', '0');
  if (needsFile && file) formData.set('file', file);

  return { trimmedTitle, formData };
}

// Material creation/submission modal supporting direct course-session writes and queued admin review submissions.
export default function SubmitMaterialModal({
  onClose,
  onSuccess,
  initialCourseId = '',
  initialSessionId = '',
  initialCourseTitle = '',
  initialSessionTitle = '',
  directCourseMode = Boolean(initialCourseId && initialSessionId),
}) {
  const modalDraftKey = resolveMaterialModalDraftKey(initialCourseId, initialSessionId);
  const [modalDraft, setModalDraft, clearModalDraft] = usePersistentDraft(modalDraftKey, () => ({
    selectedCourseId: initialCourseId ? String(initialCourseId) : '',
    selectedSessionId: initialSessionId ? String(initialSessionId) : '',
    title: '',
    minReadMinutes: 1,
    type: 'text',
    videoSource: 'url',
    htmlContent: '',
    urlInput: '',
  }));

  const [courses, setCourses] = useState([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const selectedCourseId = modalDraft.selectedCourseId || (initialCourseId ? String(initialCourseId) : '');
  const setSelectedCourseId = useCallback((val) =>
    setModalDraft((prev) => ({ ...prev, selectedCourseId: typeof val === 'function' ? val(prev.selectedCourseId || '') : val })), [setModalDraft]);

  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const selectedSessionId = modalDraft.selectedSessionId || (initialSessionId ? String(initialSessionId) : '');
  const setSelectedSessionId = useCallback((val) =>
    setModalDraft((prev) => ({ ...prev, selectedSessionId: typeof val === 'function' ? val(prev.selectedSessionId || '') : val })), [setModalDraft]);

  const [showNewSessionInput, setShowNewSessionInput] = useState(false);
  const [newSessionTitle, setNewSessionTitle] = useState('');
  const [creatingSession, setCreatingSession] = useState(false);

  const title = modalDraft.title || '';
  const setTitle = (val) => setModalDraft((prev) => ({ ...prev, title: typeof val === 'function' ? val(prev.title || '') : val }));
  const minReadMinutes = modalDraft.minReadMinutes ?? 1;
  const setMinReadMinutes = (val) =>
    setModalDraft((prev) => ({ ...prev, minReadMinutes: typeof val === 'function' ? val(prev.minReadMinutes ?? 1) : val }));
  const type = modalDraft.type || 'text';
  const setType = (val) => setModalDraft((prev) => ({ ...prev, type: typeof val === 'function' ? val(prev.type || 'text') : val }));
  const videoSource = modalDraft.videoSource || 'url';
  const setVideoSource = (val) =>
    setModalDraft((prev) => ({ ...prev, videoSource: typeof val === 'function' ? val(prev.videoSource || 'url') : val }));
  const htmlContent = modalDraft.htmlContent || '';
  const setHtmlContent = (val) =>
    setModalDraft((prev) => ({ ...prev, htmlContent: typeof val === 'function' ? val(prev.htmlContent || '') : val }));
  const urlInput = modalDraft.urlInput || '';
  const setUrlInput = (val) =>
    setModalDraft((prev) => ({ ...prev, urlInput: typeof val === 'function' ? val(prev.urlInput || '') : val }));
  const [file, setFile] = useState(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submittedCount, setSubmittedCount] = useState(0);
  const [keepOpenAfterSave, setKeepOpenAfterSave] = useState(false);

  const fileInputRef = useRef(null);
  const titleInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    async function loadCourses() {
      try {
        setLoadingCourses(true);
        const res = await api('/courses');
        if (active) {
          const list = res.courses || [];
          setCourses(list);
          if (initialCourseId) setSelectedCourseId(String(initialCourseId));
          else if (list.length === 1) setSelectedCourseId(String(list[0].course_id));
        }
      } catch (err) {
        if (active) {
          const msg = err.message || 'Gagal memuat daftar course.';
          setError(msg);
          void showAlert.error('Gagal Memuat Course', msg);
        }
      } finally { if (active) setLoadingCourses(false); }
    }
    void loadCourses();
    return () => { active = false; };
  }, [initialCourseId, setSelectedCourseId]);

  useEffect(() => {
    if (!selectedCourseId) return undefined;
    let active = true;
    async function loadSessions() {
      try {
        const res = await api(`/courses/${selectedCourseId}/detail`);
        if (!active) return;
        const sessList = res.sessions || [];
        setSessions(sessList);
        if (initialSessionId && String(selectedCourseId) === String(initialCourseId) && sessList.some((s) => String(s.session_id) === String(initialSessionId))) {
          setSelectedSessionId(String(initialSessionId));
          setShowNewSessionInput(false);
        } else if (sessList.length > 0) {
          setSelectedSessionId(String(sessList[0].session_id));
          setShowNewSessionInput(false);
        } else {
          setSelectedSessionId('');
          setShowNewSessionInput(true);
        }
      } catch (err) {
        if (active) {
          const msg = err.message || 'Gagal memuat sesi course.';
          setError(msg);
          void showAlert.error('Gagal Memuat Sesi', msg);
        }
      } finally { if (active) setLoadingSessions(false); }
    }
    void loadSessions();
    return () => { active = false; };
  }, [selectedCourseId, initialCourseId, initialSessionId, setSelectedSessionId]);

  const handleSelectCourse = useCallback((nextCourseId) => {
    setSelectedCourseId(nextCourseId);
    if (!nextCourseId) {
      setSessions([]);
      setSelectedSessionId('');
      setLoadingSessions(false);
      return;
    }
    setLoadingSessions(true);
  }, [setSelectedCourseId, setSelectedSessionId]);

  async function handleCreateSession(e) {
    e.preventDefault();
    if (!selectedCourseId || !newSessionTitle.trim()) return;
    setCreatingSession(true);
    try {
      await api(`/courses/${selectedCourseId}/sessions`, { method: 'POST', body: JSON.stringify({ title: newSessionTitle.trim() }) });
      const res = await api(`/courses/${selectedCourseId}/detail`);
      const sessList = res.sessions || [];
      setSessions(sessList);
      const created = sessList.find((s) => s.title === newSessionTitle.trim()) || sessList[sessList.length - 1];
      if (created) setSelectedSessionId(String(created.session_id));
      setNewSessionTitle('');
      setShowNewSessionInput(false);
      void showAlert.success('Sesi Berhasil Dibuat', 'Sesi pembelajaran baru telah ditambahkan ke course.');
    } catch (err) {
      void showAlert.error('Gagal Membuat Sesi', err.message);
    } finally { setCreatingSession(false); }
  }

  async function handleSubmit(e, continueAdding = false) {
    e.preventDefault();
    const prepared = validateAndPrepareMaterialPayload({
      selectedCourseId,
      selectedSessionId,
      title,
      type,
      videoSource,
      htmlContent,
      urlInput,
      setUrlInput,
      file,
      minReadMinutes,
      titleInputRef,
    });
    if (!prepared) return;

    const { trimmedTitle, formData } = prepared;
    setBusy(true); setError('');
    try {
      const endpoint = directCourseMode ? `/courses/sessions/${selectedSessionId}/materials` : `/material-workflow/sessions/${selectedSessionId}/submissions`;
      await api(endpoint, { method: 'POST', body: formData });

      const nextCount = submittedCount + 1;
      setSubmittedCount(nextCount);
      clearModalDraft();
      onSuccess?.();

      if (continueAdding || keepOpenAfterSave) {
        setTitle(''); setMinReadMinutes(1); setHtmlContent(''); setUrlInput(''); setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setNotice(`Materi "${trimmedTitle}" berhasil diajukan (${nextCount} materi tersimpan). Form siap untuk materi berikutnya.`);
        void showAlert.success('Materi Berhasil Diajukan', `"${trimmedTitle}" telah diajukan. Silakan isi materi berikutnya.`);
        setTimeout(() => { titleInputRef.current?.focus(); }, 100);
      } else {
        void showAlert.success('Materi Berhasil Diajukan', `Materi "${trimmedTitle}" telah berhasil dikirimkan ke antrean persetujuan Admin.`);
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Gagal mengajukan materi.');
      void showAlert.error('Gagal Mengajukan Materi', err.message);
    } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Area luar modal"
        data-dls-action-ignore="true"
        onClick={onClose}
        className="dls-modal-backdrop absolute inset-0 cursor-default border-0"
      />
      <dialog
        open
        aria-modal="true"
        aria-label="Tambah materi pembelajaran"
        className="dls-modal-panel absolute inset-x-0 bottom-0 m-0 flex max-h-[88dvh] w-full flex-col overflow-hidden border-0 p-0 text-inherit !rounded-b-none sm:inset-0 sm:m-auto sm:max-h-[85dvh] sm:max-w-5xl sm:!rounded-[14px] lg:max-w-6xl"
      >
        <div className="flex shrink-0 justify-center pb-1 pt-2.5 sm:hidden" aria-hidden="true">
          <div className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#EBECEF] px-5 py-4 sm:px-7 sm:py-5 dark:border-[#2e2e2e]">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-[10px] bg-red-50 text-primary dark:bg-red-950/50 dark:text-red-400">
              <FilePlus2 className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-[#1E2329] sm:text-[19px] dark:text-[#ededed]">
                  {directCourseMode ? 'Tambah Konten ke Sesi' : 'Tambah & Ajukan Materi Pembelajaran'}
                </h3>
                {submittedCount > 0 && <StatusBadge status="success" label={`${submittedCount} konten tersimpan`} />}
              </div>
              <p className="mt-1 text-[12.5px] text-[#6B7280] dark:text-[#8f8f8f]">
                {directCourseMode
                  ? 'Konten langsung tersimpan ke dalam sesi course ini (urutan dapat diatur ulang kapan saja).'
                  : 'Pilih course & sesi untuk mengajukan satu atau beberapa materi ke antrean persetujuan Admin.'}
              </p>
            </div>
          </div>
          <button type="button" data-dls-action-ignore="true" onClick={onClose} className="-mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#8C939F] transition hover:bg-[#F3F4F6] hover:text-[#111827] dark:text-[#8f8f8f] dark:hover:bg-[#242424] dark:hover:text-white" aria-label="Tutup modal">
            <X className="size-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-7 sm:py-6">
          {notice && (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              <div className="flex min-w-0 items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                <span className="break-words font-semibold">{notice}</span>
              </div>
              <button type="button" data-dls-action-ignore="true" onClick={() => setNotice('')} className="shrink-0 rounded-md px-2 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50">
                Tutup
              </button>
            </div>
          )}

          {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{error}</div>}

          <CourseSessionPicker
            directCourseMode={directCourseMode}
            initialCourseTitle={initialCourseTitle}
            initialSessionTitle={initialSessionTitle}
            selectedCourseId={selectedCourseId}
            setSelectedCourseId={handleSelectCourse}
            selectedSessionId={selectedCourseId ? selectedSessionId : ''}
            setSelectedSessionId={setSelectedSessionId}
            courses={courses}
            sessions={selectedCourseId ? sessions : []}
            loadingCourses={loadingCourses}
            loadingSessions={loadingSessions}
            busy={busy}
            showNewSessionInput={showNewSessionInput}
            setShowNewSessionInput={setShowNewSessionInput}
            newSessionTitle={newSessionTitle}
            setNewSessionTitle={setNewSessionTitle}
            creatingSession={creatingSession}
            onCreateSession={handleCreateSession}
          />

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
            <div>
              <label htmlFor="submitmaterialmodal-f528" className="mb-1.5 block text-xs font-bold text-on-surface-variant">
                Judul Materi Pembelajaran <span className="text-red-600">*</span>
              </label>
              <input
                id="submitmaterialmodal-f528"
                ref={titleInputRef}
                type="text"
                required
                maxLength={200}
                placeholder="Contoh: Pengenalan Standar Kualitas 5S di Area Produksi"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3.5 text-sm text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
              />
            </div>
            <div>
              <label htmlFor="submitmaterialmodal-f543" className="mb-1.5 block text-xs font-bold text-on-surface-variant">
                Waktu Baca &amp; Pahami (Menit)
              </label>
              <input
                id="submitmaterialmodal-f543"
                type="number"
                name="minReadMinutes"
                min={0}
                max={180}
                value={minReadMinutes}
                onChange={(e) => setMinReadMinutes(e.target.value)}
                className="h-10 w-full rounded-md border border-outline bg-surface-lowest px-3.5 text-sm font-semibold tabular-nums text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
              />
              <p className="mt-1 text-[11px] text-muted">Durasi wajib sebelum tombol Tandai Selesai aktif (0 = tanpa batas).</p>
            </div>
          </div>

          <ContentSourceFields
            type={type}
            setType={setType}
            videoSource={videoSource}
            setVideoSource={setVideoSource}
            htmlContent={htmlContent}
            setHtmlContent={setHtmlContent}
            urlInput={urlInput}
            setUrlInput={setUrlInput}
            file={file}
            setFile={setFile}
            fileInputRef={fileInputRef}
          />
        </div>

        <div className="flex shrink-0 flex-col-reverse items-stretch gap-2.5 border-t border-outline/40 bg-surface-low/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-4 dark:border-[#2e2e2e] dark:bg-[#242424]/60">
          <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs font-semibold text-on-surface-variant">
            <input type="checkbox" checked={keepOpenAfterSave} onChange={(e) => setKeepOpenAfterSave(e.target.checked)} className="size-4 rounded accent-primary" />
            <span>Tetap buka modal untuk isi materi berikutnya</span>
          </label>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={busy}>
              {submittedCount > 0 ? 'Selesai & Tutup' : 'Batal'}
            </Button>
            <Button type="button" variant="secondary" size="sm" disabled={busy || !selectedCourseId || !selectedSessionId || !title.trim()} icon={<PlusCircle className="size-4" />} onClick={(e) => handleSubmit(e, true)} title="Simpan materi ini dan bersihkan form untuk langsung menambah materi baru">
              Simpan &amp; Tambah Lagi
            </Button>
            <Button type="button" variant="primary" size="sm" loading={busy} disabled={busy || !selectedCourseId || !selectedSessionId || !title.trim()} icon={<Send className="size-4" />} onClick={(e) => handleSubmit(e, false)}>
              Simpan &amp; Selesai
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

SubmitMaterialModal.propTypes = {
  onClose: PropTypes.func.isRequired,
  onSuccess: PropTypes.func,
  initialCourseId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  initialSessionId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  initialCourseTitle: PropTypes.string,
  initialSessionTitle: PropTypes.string,
  directCourseMode: PropTypes.bool,
};
