import { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { RefreshCw } from 'lucide-react';
import { api } from '../../../../api/client';
import BatchItemCard from '../../../../components/BatchItemCard';
import showAlert from '../../../../utils/alert';
import { compressImageToWebP } from '../../../../utils/compress-forum-image';
import CourseBuilderSessionsCard from '../CourseBuilderSessionsCard';
import { SESSION_CATEGORIES, normalizeQuizQuestionsForApi } from '../../constants/createCourseConstants';
import { CourseCreateStepper, CourseInfoCard, CoursePublishOptionsCard } from './CourseCreateFlowCards';
import { CourseQuizEditorModal, MaterialFormModal, SessionFormModal } from './CourseCreateModals';
import { useCreateCourseState } from '../../hooks/useCreateCourseState';

// Self-contained course builder form unit used for single or multi-course creation and batch Excel imports.
export default function CourseDraftFormCard({
  index,
  totalCourses,
  courseDraft,
  isExpanded,
  onToggleExpand,
  onChangeDraft,
  onDuplicate,
  onRemove,
  onRegisterRuntime,
  departments,
  trainers,
  reviewers,
  loading,
  isAdmin,
  canAssignTrainer,
  showBatchHeader = false,
}) {
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState('');
  const [generatingCode, setGeneratingCode] = useState(false);
  const coverInputRef = useRef(null);

  const {
    courseCode,
    title,
    category,
    targetDivision,
    trainerNpk,
    description,
    enrollmentScope,
    targetStudentNpks,
    targetStudentBulkText,
    publishMode,
    reviewerEmail,
    reviewComment,
  } = courseDraft;
  const effectivePublishMode = !isAdmin && publishMode === 'publish_now' ? 'draft' : publishMode || 'draft';

  const patchDraft = useCallback(
    (updater) => {
      onChangeDraft(courseDraft._key, updater);
    },
    [courseDraft._key, onChangeDraft]
  );

  const builder = useCreateCourseState({
    draft: courseDraft,
    setDraft: patchDraft,
    trainerNpk,
    canAssignTrainer,
  });
  const { materialFiles, contentCompleteness, setMaterialFiles } = builder;

  useEffect(
    () => () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    },
    [coverPreview]
  );

  useEffect(() => {
    onRegisterRuntime(courseDraft._key, {
      coverFile,
      materialFiles,
      contentCompleteness,
      effectivePublishMode,
      resetFiles: () => {
        if (coverPreview) URL.revokeObjectURL(coverPreview);
        setCoverFile(null);
        setCoverPreview('');
        if (coverInputRef.current) coverInputRef.current.value = '';
        setMaterialFiles({});
      },
    });
  }, [
    courseDraft._key,
    coverFile,
    coverPreview,
    materialFiles,
    contentCompleteness,
    setMaterialFiles,
    effectivePublishMode,
    onRegisterRuntime,
  ]);

  async function generateNextCode() {
    setGeneratingCode(true);
    try {
      const res = await api('/courses/next-code');
      if (res?.code) patchDraft({ courseCode: res.code });
    } catch {
      /* keep current input if offline */
    } finally {
      setGeneratingCode(false);
    }
  }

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

  const displayTitle = title?.trim() || 'Kursus Baru (belum diberi judul)';
  const displayCode = courseCode?.trim() || 'KODE-?';
  const metCount = [
    builder.contentCompleteness.hasTrainer,
    builder.contentCompleteness.hasPretest,
    builder.contentCompleteness.hasModuleMaterial,
    builder.contentCompleteness.hasPostTest,
    builder.contentCompleteness.allQuizScoresValid,
  ].filter(Boolean).length;
  const categoryLabel = category === 'Pilihan' ? 'Opsional' : 'Mandatory';
  const divisionPart = targetDivision ? ` · ${targetDivision}` : '';
  const metaText = `${categoryLabel}${divisionPart} · ${builder.sessions.length} sesi · ${builder.filledMaterialCount} materi`;

  return (
    <BatchItemCard
      id={`course-draft-card-${courseDraft._key}`}
      index={index}
      code={displayCode}
      title={displayTitle}
      meta={metaText}
      statusLabel={`${metCount}/5 syarat`}
      statusTone={builder.contentCompleteness.isComplete ? 'success' : 'neutral'}
      isExpanded={isExpanded}
      showHeader={showBatchHeader}
      canRemove={totalCourses > 1}
      onToggleExpand={() => onToggleExpand(courseDraft._key)}
      onDuplicate={() => onDuplicate(courseDraft._key)}
      onRemove={() => onRemove(courseDraft._key)}
    >
      <CourseCreateStepper
        courseCode={courseCode}
        title={title}
        sessionsCount={builder.sessions.length}
        filledMaterialCount={builder.filledMaterialCount}
        contentCompleteness={builder.contentCompleteness}
        effectivePublishMode={effectivePublishMode}
      />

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
        setDraft={patchDraft}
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
        setDraft={patchDraft}
      />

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
        onChangeQuiz={(nextQuiz) => {
          if (builder.activeQuizModalSession) {
            builder.updateSession(builder.activeQuizModalSession.key, { quiz: nextQuiz, hasQuiz: true });
          }
        }}
      />

      {generatingCode && !showBatchHeader && (
        <span className="sr-only">
          <RefreshCw className="size-3" />
          Membuat kode course...
        </span>
      )}
    </BatchItemCard>
  );
}

CourseDraftFormCard.propTypes = {
  index: PropTypes.number.isRequired,
  totalCourses: PropTypes.number.isRequired,
  courseDraft: PropTypes.object.isRequired,
  isExpanded: PropTypes.bool,
  onToggleExpand: PropTypes.func.isRequired,
  onChangeDraft: PropTypes.func.isRequired,
  onDuplicate: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  onRegisterRuntime: PropTypes.func.isRequired,
  departments: PropTypes.array.isRequired,
  trainers: PropTypes.array.isRequired,
  reviewers: PropTypes.array.isRequired,
  loading: PropTypes.bool,
  isAdmin: PropTypes.bool,
  canAssignTrainer: PropTypes.bool,
  showBatchHeader: PropTypes.bool,
};
