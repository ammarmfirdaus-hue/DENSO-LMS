import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Plus, RotateCcw } from 'lucide-react';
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
  const coverInputRef = useRef(null);
  const [draft, setDraft, clearDraft, hasSavedDraft] = usePersistentDraft(CREATE_COURSE_DRAFT_KEY, createInitialCourseDraft);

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
    if (!canCreateCourse) {
      setLoading(false);
      return;
    }
    if (!draft.courseCode) void generateNextCode();
    api('/material-workflow/reviewers').then((result) => setReviewers(result.reviewers || [])).catch(() => {});
    api('/org-units').then((result) => setDepartments((result.departments || []).filter((d) => d.is_active !== false))).catch(() => {});
    if (!canAssignTrainer) {
      setLoading(false);
      return;
    }
    api('/material-workflow/trainers').then((result) => setTrainers(result.trainers || [])).catch((e) => setError(e.message)).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCreateCourse, canAssignTrainer]);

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
        const successMsg =
          effectivePublishMode === 'publish_now'
            ? `Course "${cleanTitle}" beserta ${totalPreparedMaterials} materi berhasil dibuat dan langsung dipublikasikan ke portal Student.`
            : effectivePublishMode === 'submit_review'
              ? `Course "${cleanTitle}" beserta ${totalPreparedMaterials} materi berhasil dibuat dan undangan email telah diterima server SMTP untuk ${reviewerEmail}.`
              : `Course "${cleanTitle}" tersimpan sebagai Draft${totalPreparedMaterials ? ` (${totalPreparedMaterials} materi tersimpan)` : ''}.`;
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

  return (
    <div className="w-full max-w-none min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Manajemen Pembelajaran"
        title="Buat Course Baru"
        description="Lengkapi info course, target peserta, sesi materi, Pretest, dan Post Test."
        actionsAlign="end"
        actions={
          <>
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
          <p className="text-xs text-muted">
            {effectivePublishMode === 'draft'
              ? 'Draft course tersimpan otomatis di browser dan dapat dilanjutkan kapan saja.'
              : builder.contentCompleteness.isComplete
                ? 'Semua syarat kelengkapan sudah terpenuhi. Course siap dikirim.'
                : 'Lengkapi seluruh syarat wajib sebelum mengirim ke Reviewer atau Publish.'}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <Link
              to="/courses"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-outline bg-surface-lowest px-4 text-sm font-semibold text-on-surface transition hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:hover:bg-[#242424]"
            >
              Batal
            </Link>
            <Button type="submit" disabled={busy} loading={busy} icon={<Plus className="size-4" />} className="w-full sm:w-auto sm:min-w-56">
              {effectivePublishMode === 'publish_now'
                ? 'Buat & Langsung Publish ke Student'
                : effectivePublishMode === 'submit_review'
                  ? 'Buat Course & Ajukan ke Reviewer'
                  : 'Simpan sebagai Draft & Tambah Konten'}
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
