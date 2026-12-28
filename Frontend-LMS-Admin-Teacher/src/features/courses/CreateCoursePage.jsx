import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, FileSpreadsheet, Plus, RotateCcw, Upload, X } from 'lucide-react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../../api/client';
import Button from '../../components/Button';
import PageHeader from '../../components/PageHeader';
import showAlert from '../../utils/alert';
import { hasPermission } from '../../utils/access-control';
import { compressImageToWebP } from '../../utils/compress-forum-image';
import usePersistentDraft from '../../hooks/usePersistentDraft';
import CourseBuilderSessionsCard from './CourseBuilderSessionsCard';
import {
  CREATE_COURSE_DRAFT_KEY,
  SESSION_CATEGORIES,
  createInitialCourseDraft,
  normalizeQuizQuestionsForApi
} from './create-course/constants';
import { CourseCreateStepper, CourseInfoCard, CoursePublishOptionsCard } from './create-course/CourseCreateFlowCards';
import { CourseQuizEditorModal, MaterialFormModal, SessionFormModal } from './create-course/CourseCreateModals';
import { executeCreateCourseSequence, prepareCourseSessionsForSubmit } from './create-course/submitCreateCourse';
import { useCreateCourseState } from './create-course/useCreateCourseState';
import { downloadCourseTemplateXlsx, parseCourseWorkbook } from './create-course/course-excel';
import { readXlsxWorkbookMatrices } from '../quizzes/quiz-excel';

function formatCreateCourseSuccessMsg({ effectivePublishMode, cleanTitle, totalPreparedMaterials, reviewerEmail }) {
  if (effectivePublishMode === 'publish_now') {
    return `Course "${cleanTitle}" beserta ${totalPreparedMaterials} materi berhasil dibuat dan langsung dipublikasikan ke portal Student.`;
  }
  if (effectivePublishMode === 'submit_review') {
    return `Course "${cleanTitle}" beserta ${totalPreparedMaterials} materi berhasil dibuat dan undangan email telah diterima server SMTP untuk ${reviewerEmail}.`;
  }
  const materialsNote = totalPreparedMaterials ? ` (${totalPreparedMaterials} materi tersimpan)` : '';
  return `Course "${cleanTitle}" tersimpan sebagai Draft${materialsNote}.`;
}

function getPublishFooterInfo(effectivePublishMode, isComplete) {
  let footerHint = 'Lengkapi seluruh syarat wajib sebelum mengirim ke Reviewer atau Publish.';
  if (effectivePublishMode === 'draft') {
    footerHint = 'Draft course tersimpan otomatis di browser dan dapat dilanjutkan kapan saja.';
  } else if (isComplete) {
    footerHint = 'Semua syarat kelengkapan sudah terpenuhi. Course siap dikirim.';
  }

  let buttonLabel = 'Simpan sebagai Draft & Tambah Konten';
  if (effectivePublishMode === 'publish_now') buttonLabel = 'Buat & Langsung Publish ke Student';
  else if (effectivePublishMode === 'submit_review') buttonLabel = 'Buat Course & Ajukan ke Reviewer';
  return { footerHint, buttonLabel };
}

// Full course builder wizard: persists draft state, validates exact-100 scoring, creates sessions/materials/quizzes sequentially, then triggers review or publish.
export default function CreateCoursePage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';
  const canCreateCourse = hasPermission(user, 'courses.create');
  const canAssignTrainer = hasPermission(user, 'courses.assign_trainer');
  const [trainers, setTrainers] = useState([]);
  const [reviewers, setReviewers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState('');
  const [generatingCode, setGeneratingCode] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const courseImportRef = useRef(null);
  const coverInputRef = useRef(null);
  const [draft, setDraft, clearDraft, hasSavedDraft] = usePersistentDraft(CREATE_COURSE_DRAFT_KEY, createInitialCourseDraft);
  const initialHasCodeRef = useRef(Boolean(draft?.courseCode));

  const {
    courseCode, title, category, targetDivision, trainerNpk, description,
    enrollmentScope, targetStudentNpks, targetStudentBulkText,
    publishMode, reviewerEmail, reviewComment
  } = draft;
  const effectivePublishMode = !isAdmin && publishMode === 'publish_now' ? 'draft' : (publishMode || 'draft');

  const builder = useCreateCourseState({ draft, setDraft, trainerNpk, canAssignTrainer });

  async function generateNextCode() {
    setGeneratingCode(true);
    try {
      const res = await api('/courses/next-code');
      if (res?.code) setDraft({ courseCode: res.code });
    } catch { /* keep current input if offline */ } finally {
      setGeneratingCode(false);
    }
  }

  useEffect(() => {
    if (!canCreateCourse) return undefined;
    let active = true;
    void (async () => {
      if (!initialHasCodeRef.current) {
        try {
          const res = await api('/courses/next-code');
          if (active && res?.code) setDraft({ courseCode: res.code });
        } catch {
          /* keep current input if offline */
        } finally {
          if (active) setGeneratingCode(false);
        }
      }
      api('/material-workflow/reviewers').then((result) => { if (active) setReviewers(result.reviewers || []); }).catch(() => {});
      api('/org-units').then((result) => { if (active) setDepartments((result.departments || []).filter((d) => d.is_active !== false)); }).catch(() => {});
      if (!canAssignTrainer) {
        if (active) setLoading(false);
        return;
      }
      api('/material-workflow/trainers')
        .then((result) => { if (active) setTrainers(result.trainers || []); })
        .catch((e) => { if (active) setError(e.message); })
        .finally(() => { if (active) setLoading(false); });
    })();
    return () => { active = false; };
  }, [canCreateCourse, canAssignTrainer, setDraft]);

  useEffect(() => () => coverPreview && URL.revokeObjectURL(coverPreview), [coverPreview]);

  async function handleSelectCover(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      void showAlert.error('Format Tidak Didukung', 'Pilih file gambar JPG, PNG, GIF, atau WebP.');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      void showAlert.error('Ukuran Terlalu Besar', 'Ukuran foto sampul maksimal 5 MB.');
      event.target.value = '';
      return;
    }
    const optimized = await compressImageToWebP(file);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(optimized);
    setCoverPreview(URL.createObjectURL(optimized));
  }

  function clearSelectedCover() {
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(null);
    setCoverPreview('');
    if (coverInputRef.current) coverInputRef.current.value = '';
  }

  async function handleImportCourse(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImportBusy(true);
    setImportResult(null);
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error('Gunakan file template Excel .xlsx untuk impor course.');
      const matrices = await readXlsxWorkbookMatrices(file);
      if (matrices.length < 4) throw new Error('Workbook tidak lengkap. Gunakan template course DENSO LMS dengan sheet Course, Sesi, Materi, dan Soal.');
      const parsed = parseCourseWorkbook(matrices);
      if (parsed.errors.length) {
        setImportResult({ errors: parsed.errors });
        return;
      }
      setImportResult({ draft: parsed.draft, summary: `${parsed.draft.sessions.length} sesi · ${parsed.draft.sessions.reduce((n, s) => n + s.materials.length, 0)} materi · ${parsed.draft.sessions.reduce((n, s) => n + s.quiz.questions.length, 0)} soal` });
    } catch (e) {
      setImportResult({ errors: [e.message || 'File Excel tidak dapat dibaca.'] });
    } finally {
      setImportBusy(false);
    }
  }

  function applyImportedCourse() {
    if (!importResult?.draft) return;
    setDraft((current) => ({ ...current, ...importResult.draft }));
    builder.setMaterialFiles({});
    clearSelectedCover();
    setImportResult(null);
  }

  async function createCourse(event) {
    event.preventDefault();
    const cleanCourseCode = String(courseCode || '').trim().toUpperCase();
    const cleanTitle = String(title || '').trim();
    if (cleanCourseCode.length < 2) {
      void showAlert.warning('Kode Course Wajib Diisi', 'Masukkan kode course minimal 2 karakter (atau klik tombol Generate).');
      return;
    }
    if (cleanTitle.length < 2) {
      void showAlert.warning('Judul Course Wajib Diisi', 'Masukkan judul course minimal 2 karakter.');
      return;
    }
    if (enrollmentScope === 'specific' && targetStudentNpks.length === 0) {
      void showAlert.warning('Pilih Student', 'Pilih minimal satu student untuk enrollment Specific.');
      return;
    }

    const prep = prepareCourseSessionsForSubmit(builder.sessions, builder.materialFiles);
    if (prep.warning) {
      void showAlert.warning(prep.warning.title, prep.warning.text);
      return;
    }
    if (effectivePublishMode !== 'draft' && !builder.contentCompleteness.isComplete) {
      void showAlert.warning(
        'Konten Wajib Course Belum Lengkap',
        `Wajib melengkapi komponen berikut sebelum mengirim ke Reviewer atau mempublikasikan course:\n• ${builder.contentCompleteness.missing.join('\n• ')}\n\nAtau pilih "Simpan sebagai Draft" terlebih dahulu.`
      );
      return;
    }
    if (effectivePublishMode === 'submit_review' && !reviewerEmail) {
      void showAlert.warning('Pilih Reviewer', 'Pilih akun Reviewer tujuan sebelum mengajukan review course.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const preparedSessions = prep.preparedSessions;
      const totalPreparedMaterials = preparedSessions.reduce((sum, s) => sum + s.materials.length, 0);
      const { publicId, reviewSendResult } = await executeCreateCourseSequence({
        courseCode: cleanCourseCode,
        title: cleanTitle,
        category: category || 'Wajib',
        targetDivision,
        trainerNpk: String(trainerNpk || '').trim(),
        description: String(description || '').trim(),
        enrollmentScope,
        targetStudentNpks,
        coverFile,
        preparedSessions,
        materialFiles: builder.materialFiles,
        effectivePublishMode,
        reviewerEmail,
        reviewComment
      });

      clearDraft();
      builder.setMaterialFiles({});
      if (effectivePublishMode === 'submit_review' && reviewSendResult && !reviewSendResult.emailSent) {
        void showAlert.warning(
          'Course Dibuat, Email Reviewer Gagal Terkirim',
          `Course "${cleanTitle}" sudah masuk antrean portal Reviewer, namun email ke ${reviewerEmail} GAGAL dikirim: ${reviewSendResult.emailDelivery?.error || 'Periksa alamat email reviewer & konfigurasi SMTP.'}`
        );
      } else {
        const successMsg = formatCreateCourseSuccessMsg({ effectivePublishMode, cleanTitle, totalPreparedMaterials, reviewerEmail });
        void showAlert.success('Course Berhasil Dibuat', successMsg);
      }
      void navigate(`/courses/view/${publicId}`);
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Membuat Course', e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!canCreateCourse) return null;
  const { footerHint, buttonLabel } = getPublishFooterInfo(effectivePublishMode, builder.contentCompleteness.isComplete);

  return (
    <div className="w-full max-w-none min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Manajemen Pembelajaran"
        title="Buat Course Baru"
        description="Lengkapi info course, target peserta, sesi materi, Pretest, dan Post Test."
        actionsAlign="end"
        actions={
          <>
            <Button type="button" size="sm" variant="outline" icon={<Download className="size-3.5" />} onClick={() => downloadCourseTemplateXlsx({ departments: departments.map((item) => item.name), trainers: trainers.map((item) => item.employee_npk) })}>
              Unduh Template Excel
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={importBusy} icon={<Upload className="size-3.5" />} onClick={() => courseImportRef.current?.click()}>
              {importBusy ? 'Memproses…' : 'Import Excel'}
            </Button>
            <input ref={courseImportRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={handleImportCourse} className="sr-only" />
            {hasSavedDraft && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-dls-action-ignore="true"
                icon={<RotateCcw className="size-3.5" />}
                onClick={() => {
                  clearDraft();
                  clearSelectedCover();
                  builder.setMaterialFiles({});
                  void generateNextCode();
                }}
                title="Hapus draft tersimpan dan reset form"
              >
                Reset Draft
              </Button>
            )}
            <Link
              to="/courses"
              className="inline-flex min-h-10 sm:min-h-0 h-10 sm:h-8 items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-semibold text-red-700 transition hover:bg-red-100 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950/80"
            >
              <ArrowLeft className="size-3.5" />
              Kembali ke Course
            </Link>
          </>
        }
      />

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{error}</div>}

      {importResult && <section className={`rounded-xl border px-4 py-3 ${importResult.errors ? 'border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40' : 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/30'}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5"><FileSpreadsheet className={`mt-0.5 size-4 shrink-0 ${importResult.errors ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'}`} /><div className="min-w-0 text-sm">
            {importResult.errors ? <><p className="font-bold text-red-800 dark:text-red-200">Periksa template Excel</p><ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-red-800 dark:text-red-200">{importResult.errors.slice(0, 12).map((item, i) => <li key={`${i}-${item}`}>{item}</li>)}</ul>{importResult.errors.length > 12 && <p className="mt-1 text-xs">dan {importResult.errors.length - 12} kesalahan lainnya.</p>}</> : <><p className="font-bold text-emerald-800 dark:text-emerald-200">Data siap dimuat: {importResult.summary}</p><p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-200">Memuat data akan mengganti isi draft course yang sedang terbuka.</p><Button type="button" size="sm" className="mt-2" onClick={applyImportedCourse}>Muat ke Form</Button></>}
          </div></div><button type="button" onClick={() => setImportResult(null)} aria-label="Tutup ringkasan impor" className="rounded p-1 text-muted hover:bg-black/5"><X className="size-4" /></button>
        </div>
      </section>}

      <CourseCreateStepper
        courseCode={courseCode}
        title={title}
        sessionsCount={builder.sessions.length}
        filledMaterialCount={builder.filledMaterialCount}
        contentCompleteness={builder.contentCompleteness}
        effectivePublishMode={effectivePublishMode}
      />

      <form data-persist-managed="true" onSubmit={createCourse} className="space-y-6">
        <CourseInfoCard
          courseCode={courseCode}
          title={title}
          category={category}
          targetDivision={targetDivision}
          trainerNpk={trainerNpk}
          description={description}
          enrollmentScope={enrollmentScope}
          targetStudentNpks={targetStudentNpks}
          targetStudentBulkText={targetStudentBulkText}
          departments={departments}
          trainers={trainers}
          loading={loading}
          generatingCode={generatingCode}
          effectivePublishMode={effectivePublishMode}
          canAssignTrainer={canAssignTrainer}
          coverFile={coverFile}
          coverPreview={coverPreview}
          coverInputRef={coverInputRef}
          setDraft={setDraft}
          onGenerateCode={generateNextCode}
          onSelectCover={handleSelectCover}
          onClearCover={clearSelectedCover}
        />

        <CourseBuilderSessionsCard
          courseTitle={title}
          sessions={builder.sessions}
          filledMaterialCount={builder.filledMaterialCount}
          contentCompleteness={builder.contentCompleteness}
          sessionCategories={SESSION_CATEGORIES}
          materialFiles={builder.materialFiles}
          normalizeQuizQuestions={normalizeQuizQuestionsForApi}
          onOpenAddSession={builder.openAddSessionModal}
          onOpenEditSession={builder.openEditSessionModal}
          onToggleSessionStatus={(sessionKey, nextStatus) => builder.updateSession(sessionKey, { status: nextStatus })}
          onRemoveSession={builder.removeSessionRow}
          onOpenQuizModal={(sessionKey) => {
            builder.updateSession(sessionKey, { hasQuiz: true });
            builder.setQuizModalSessionKey(sessionKey);
          }}
          onOpenMaterialModal={builder.openMaterialModal}
          onRemoveMaterial={builder.removeMaterialRow}
          onMoveMaterial={builder.moveMaterialRow}
        />

        <CoursePublishOptionsCard
          isAdmin={isAdmin}
          effectivePublishMode={effectivePublishMode}
          reviewerEmail={reviewerEmail}
          reviewComment={reviewComment}
          reviewers={reviewers}
          setDraft={setDraft}
        />

        <div className="flex flex-col gap-3 rounded-xl border border-outline/75 bg-surface-lowest px-4 py-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
          <p className="text-xs text-muted">{footerHint}</p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <Link
              to="/courses"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-outline bg-surface-lowest px-4 text-sm font-semibold text-on-surface transition hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:hover:bg-[#242424]"
            >
              Batal
            </Link>
            <Button type="submit" disabled={busy} loading={busy} icon={<Plus className="size-4" />} className="w-full sm:w-auto sm:min-w-56">
              {buttonLabel}
            </Button>
          </div>
        </div>
      </form>

      <SessionFormModal
        isOpen={builder.addSessionOpen}
        editingSessionKey={builder.editingSessionKey}
        newSessionCategory={builder.newSessionCategory}
        newSessionTitle={builder.newSessionTitle}
        newSessionStatus={builder.newSessionStatus}
        hasOtherPretestSession={builder.hasOtherPretestSession}
        hasOtherPosttestSession={builder.hasOtherPosttestSession}
        onClose={() => {
          builder.setAddSessionOpen(false);
          builder.setEditingSessionKey(null);
        }}
        onChangeCategory={builder.setNewSessionCategory}
        onChangeTitle={builder.setNewSessionTitle}
        onChangeStatus={builder.setNewSessionStatus}
        onSubmit={builder.handleConfirmAddSession}
      />

      <MaterialFormModal
        materialModalState={builder.materialModalState}
        setMaterialModalState={builder.setMaterialModalState}
        onSave={builder.handleSaveMaterialModal}
      />

      <CourseQuizEditorModal
        session={builder.activeQuizModalSession}
        onClose={() => builder.setQuizModalSessionKey(null)}
        onChangeQuiz={(nextQuiz) => builder.updateSession(builder.activeQuizModalSession.key, { quiz: nextQuiz, hasQuiz: true })}
      />
    </div>
  );
}
