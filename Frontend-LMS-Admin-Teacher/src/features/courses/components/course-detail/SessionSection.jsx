import { useState } from 'react';
import PropTypes from 'prop-types';
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCheck,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import ListSkeleton from '../../../../components/ListSkeleton';
import Pagination from '../../../../components/Pagination';
import MaterialRow from './MaterialRow';
import SessionQuickPublishBar from './SessionQuickPublishBar';
import SessionTreeBranch from './SessionTreeBranch';

function resolveSessionCatBadgeClass(isPretest, isPosttest) {
  if (isPretest) {
    return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200';
  }
  if (isPosttest) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200';
  }
  return 'border-[#cfd8e3] bg-[#e8eef5] text-[#173e67] dark:border-[#2c5282]/50 dark:bg-[#2c5282]/20 dark:text-[#93c5fd]';
}

function resolveSessionHeaderSubtext({ isPretest, isPosttest, modQuizCount, postTestCount, visibleMaterialsCount }) {
  if (isPretest) return `${modQuizCount} soal Pretest`;
  if (isPosttest) return `${postTestCount} soal Post Test`;
  const quizPart = modQuizCount ? ` · ${modQuizCount} soal Quiz Modul` : '';
  return `${visibleMaterialsCount} konten materi${quizPart}`;
}

function resolveToggleStatusTooltip(isCourseEditLocked, editLockTitle, isSessionDraft) {
  if (isCourseEditLocked) return editLockTitle;
  return isSessionDraft
    ? 'Aktifkan agar sesi ini tampil saat dikirim ke Reviewer'
    : 'Jadikan Draft agar sesi ini disembunyikan dari Reviewer';
}

function SessionEvalActions({
  isPretest,
  isPosttest,
  modQuiz,
  modQuizCount,
  postTestCount,
  isCourseEditLocked,
  busy,
  editLockTitle,
  session,
  openModuleQuizModal,
  setActiveTab,
  setSubmitModalSession,
}) {
  if (isPretest) {
    return (
      <Button
        type="button"
        size="sm"
        variant="primary"
        disabled={isCourseEditLocked || busy}
        title={isCourseEditLocked ? editLockTitle : undefined}
        icon={<ClipboardCheck className="size-3.5" />}
        onClick={() => openModuleQuizModal(session)}
      >
        {modQuizCount ? `Kelola Soal Pretest (${modQuizCount})` : '+ Tambah Soal Pretest'}
      </Button>
    );
  }
  if (isPosttest) {
    return (
      <Button
        type="button"
        size="sm"
        variant="primary"
        disabled={isCourseEditLocked || busy}
        title={isCourseEditLocked ? editLockTitle : undefined}
        icon={<ClipboardCheck className="size-3.5" />}
        onClick={() => setActiveTab('post-test')}
      >
        {postTestCount ? `Kelola Post Test (${postTestCount} soal)` : 'Atur Soal Post Test'}
      </Button>
    );
  }
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={isCourseEditLocked || busy}
        title={isCourseEditLocked ? editLockTitle : undefined}
        icon={<ClipboardCheck className="size-3.5" />}
        onClick={() => openModuleQuizModal(session)}
      >
        {modQuiz ? `Quiz Modul (${modQuizCount} soal)` : '+ Quiz Modul'}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="primary"
        disabled={isCourseEditLocked || busy}
        title={isCourseEditLocked ? editLockTitle : undefined}
        icon={<Plus className="size-3.5" />}
        onClick={() => setSubmitModalSession(session)}
      >
        Tambah Konten
      </Button>
    </>
  );
}

SessionEvalActions.propTypes = {
  isPretest: PropTypes.bool,
  isPosttest: PropTypes.bool,
  modQuiz: PropTypes.object,
  modQuizCount: PropTypes.number.isRequired,
  postTestCount: PropTypes.number.isRequired,
  isCourseEditLocked: PropTypes.bool,
  busy: PropTypes.bool,
  editLockTitle: PropTypes.string,
  session: PropTypes.object.isRequired,
  openModuleQuizModal: PropTypes.func.isRequired,
  setActiveTab: PropTypes.func.isRequired,
  setSubmitModalSession: PropTypes.func.isRequired,
};

function resolveEvalSessionSummary({ isPretest, modQuizCount, postTestCount, postTest }) {
  if (isPretest) {
    if (modQuizCount) {
      return `Pretest aktif dengan ${modQuizCount} soal.`;
    }
    return 'Belum ada soal Pretest. Klik "Tambah Soal Pretest" untuk membuat evaluasi awal.';
  }
  if (postTestCount) {
    return `Post Test Course (${postTestCount} soal · KKM ${postTest.passingScore ?? 75}).`;
  }
  return 'Post Test belum diatur. Klik "Atur Soal Post Test" untuk menambahkan soal evaluasi akhir.';
}

function SessionAccordionBody({
  session,
  sessionNo,
  isEvalSession,
  isPretest,
  modQuiz,
  modQuizCount,
  postTest,
  postTestCount,
  visibleMaterials,
  contentSearch,
  detail,
  isCourseEditLocked,
  canManageSessions,
  canSubmitMaterial,
  canDeleteAny,
  dragMaterial,
  setDragMaterial,
  moveMaterial,
  reorderSessionMaterials,
  setSelectedDetailMaterial,
  setEditingSubmission,
  deleteFinalMaterial,
}) {
  if (isEvalSession) {
    const evalSummary = resolveEvalSessionSummary({ isPretest, modQuizCount, modQuiz, postTestCount, postTest });
    return (
      <SessionTreeBranch centered>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline/55 bg-surface-lowest px-4 py-3.5 text-sm shadow-2xs dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
          <p className="text-xs text-muted">{evalSummary}</p>
        </div>
      </SessionTreeBranch>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {visibleMaterials.map((material, matIdx) => {
        const isLast = matIdx === visibleMaterials.length - 1;
        return (
          <SessionTreeBranch key={material.material_id} hasNext={!isLast}>
            <div className="overflow-hidden rounded-xl border border-outline/55 bg-surface-lowest shadow-2xs transition hover:border-primary/35 dark:border-[#2e2e2e] dark:bg-[#1a1a1a] dark:hover:border-red-900/60">
              <MaterialRow
                material={material}
                materialNumber={matIdx + 1}
                totalMaterials={session.materials.length}
                canReorder={!isCourseEditLocked && !contentSearch && (canManageSessions || canSubmitMaterial)}
                onMoveUp={() => moveMaterial(session, matIdx, -1)}
                onMoveDown={() => moveMaterial(session, matIdx, 1)}
                onDragStart={() => setDragMaterial({ sessionId: session.session_id, materialId: material.material_id })}
                onDropOn={() => {
                  if (
                    !dragMaterial ||
                    dragMaterial.sessionId !== session.session_id ||
                    dragMaterial.materialId === material.material_id
                  )
                    return;
                  const mats = [...session.materials];
                  const fromIdx = mats.findIndex((m) => m.material_id === dragMaterial.material_id);
                  const toIdx = mats.findIndex((m) => m.material_id === material.material_id);
                  if (fromIdx < 0 || toIdx < 0) return;
                  const [moved] = mats.splice(fromIdx, 1);
                  mats.splice(toIdx, 0, moved);
                  setDragMaterial(null);
                  reorderSessionMaterials(
                    session.session_id,
                    mats.map((m) => m.material_id)
                  );
                }}
                onDetail={(mat) =>
                  setSelectedDetailMaterial({
                    ...mat,
                    course_title: detail?.course?.title,
                    session_title: session.title,
                    session_number: sessionNo,
                    material_number: matIdx + 1,
                  })
                }
                onEdit={(mat) => setEditingSubmission({ ...mat, directCourseMaterial: true })}
                onDelete={deleteFinalMaterial}
                canEdit={!isCourseEditLocked && (canManageSessions || canSubmitMaterial)}
                canDelete={!isCourseEditLocked && (canDeleteAny || canManageSessions)}
              />
            </div>
          </SessionTreeBranch>
        );
      })}
      {!visibleMaterials.length && (
        <SessionTreeBranch centered>
          <p className="rounded-xl border border-dashed border-outline/60 bg-surface-lowest px-4 py-3.5 text-sm text-muted dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
            {contentSearch
              ? 'Tidak ada materi yang cocok dengan kata kunci pencarian.'
              : 'Belum ada konten materi pada modul ini. Klik "Tambah Konten" untuk menambahkan.'}
          </p>
        </SessionTreeBranch>
      )}
    </div>
  );
}

SessionAccordionBody.propTypes = {
  session: PropTypes.object.isRequired,
  sessionNo: PropTypes.number.isRequired,
  isEvalSession: PropTypes.bool,
  isPretest: PropTypes.bool,
  modQuiz: PropTypes.object,
  modQuizCount: PropTypes.number.isRequired,
  postTest: PropTypes.object.isRequired,
  postTestCount: PropTypes.number.isRequired,
  visibleMaterials: PropTypes.array.isRequired,
  contentSearch: PropTypes.string,
  detail: PropTypes.object,
  isCourseEditLocked: PropTypes.bool,
  canManageSessions: PropTypes.bool,
  canSubmitMaterial: PropTypes.bool,
  canDeleteAny: PropTypes.bool,
  dragMaterial: PropTypes.object,
  setDragMaterial: PropTypes.func.isRequired,
  moveMaterial: PropTypes.func.isRequired,
  reorderSessionMaterials: PropTypes.func.isRequired,
  setSelectedDetailMaterial: PropTypes.func.isRequired,
  setEditingSubmission: PropTypes.func.isRequired,
  deleteFinalMaterial: PropTypes.func.isRequired,
};

function resolveSessionLabels(session, isCoursePublished) {
  const sessionCat = session.session_category || 'modul';
  const isPretest = sessionCat === 'pretest';
  const isPosttest = sessionCat === 'posttest';
  const isSessionDraft = session.status === 'draft';

  let sessionStatusLabel = 'Aktif (Siap Review)';
  if (isSessionDraft) sessionStatusLabel = 'Draft';
  else if (isCoursePublished) sessionStatusLabel = 'Dipublikasikan';

  const statusTitle = isSessionDraft ? 'Status: Draft (disembunyikan dari Reviewer & Student)' : sessionStatusLabel;

  let catLabel = 'Modul';
  if (isPretest) catLabel = 'Pretest';
  else if (isPosttest) catLabel = 'Posttest';

  return {
    isPretest,
    isPosttest,
    isEvalSession: isPretest || isPosttest,
    isSessionDraft,
    sessionStatusLabel,
    statusTitle,
    catLabel,
  };
}

function SessionListCard({
  session,
  sessionNo,
  contentSearch,
  moduleQuizzes,
  postTest,
  isCoursePublished,
  isCourseEditLocked,
  editLockTitle,
  busy,
  detail,
  canManageSessions,
  canSubmitMaterial,
  canDeleteAny,
  dragMaterial,
  setDragMaterial,
  moveMaterial,
  reorderSessionMaterials,
  setSelectedDetailMaterial,
  setEditingSubmission,
  deleteFinalMaterial,
  toggleSessionStatus,
  onEditSession,
  onDeleteSession,
  openModuleQuizModal,
  setActiveTab,
  setSubmitModalSession,
  isSearching,
  isSessionExpanded,
  toggleSessionExpanded,
}) {
  const visibleMaterials = session.materials.filter((material) =>
    `${material.title} ${material.material_type} ${material.content || ''}`
      .toLowerCase()
      .includes(contentSearch.trim().toLowerCase())
  );
  const { isPretest, isPosttest, isEvalSession, isSessionDraft, sessionStatusLabel, statusTitle, catLabel } =
    resolveSessionLabels(session, isCoursePublished);
  const modQuiz = moduleQuizzes[String(session.session_id)];
  const modQuizCount = (modQuiz?.questions || []).length;
  const postTestCount = (postTest.questions || []).length;
  const isExpanded = isSearching || isSessionExpanded(session.session_id);
  const panelId = `session-panel-${session.session_id}`;

  return (
    <article className="overflow-hidden rounded-xl border border-outline bg-white shadow-xs transition-colors hover:border-outline/90 dark:border-[#2e2e2e] dark:bg-[#1a1a1a] dark:hover:border-[#3f3f3f]">
      <div
        className={`flex flex-col gap-3 px-4 py-3.5 transition-colors sm:px-5 sm:py-4 lg:flex-row lg:items-center lg:justify-between ${isExpanded ? 'border-b border-outline/60 bg-[#f8f7f5] dark:border-[#2e2e2e] dark:bg-[#242424]/60' : 'bg-white hover:bg-[#f8f7f5]/70 dark:bg-[#1a1a1a] dark:hover:bg-[#242424]/40'}`}
      >
        <button
          type="button"
          data-dls-action-ignore="true"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          onClick={() => toggleSessionExpanded(session.session_id)}
          className="group flex min-w-0 flex-1 cursor-pointer appearance-none items-center gap-3 border-0 bg-transparent p-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:rounded-lg"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-sm font-extrabold text-[#b9141b] ring-1 ring-primary/15 dark:bg-red-950/50 dark:text-red-300">
            {String(sessionNo).padStart(2, '0')}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-on-surface transition-colors group-hover:text-primary dark:group-hover:text-red-400">
                {session.title}
              </h3>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${resolveSessionCatBadgeClass(isPretest, isPosttest)}`}
              >
                {catLabel}
              </span>
              <span
                title={statusTitle}
                aria-label={sessionStatusLabel}
                className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full border ${isSessionDraft ? 'border-outline bg-surface-low text-muted dark:border-[#3f3f3f] dark:bg-[#2a2a2a] dark:text-[#b8b8b8]' : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200'}`}
              >
                {isSessionDraft ? (
                  <EyeOff className="size-3.5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                )}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {resolveSessionHeaderSubtext({
                isPretest,
                isPosttest,
                modQuizCount,
                postTestCount,
                visibleMaterialsCount: visibleMaterials.length,
              })}
            </p>
          </div>
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-outline/70 bg-white text-muted transition-colors group-hover:border-primary/40 group-hover:text-primary lg:hidden dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8] dark:group-hover:border-red-500/40 dark:group-hover:text-red-400"
          >
            <ChevronDown className={`size-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
          </span>
        </button>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 lg:pl-2">
          {canManageSessions && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isCourseEditLocked || busy}
                title={resolveToggleStatusTooltip(isCourseEditLocked, editLockTitle, isSessionDraft)}
                onClick={() => toggleSessionStatus(session)}
              >
                {isSessionDraft ? 'Aktifkan Sesi' : 'Jadikan Draft'}
              </Button>
              {onEditSession && (
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={isCourseEditLocked || busy}
                  title={isCourseEditLocked ? editLockTitle : `Edit sesi ${session.title}`}
                  aria-label={`Edit sesi ${session.title}`}
                  onClick={() => onEditSession(session)}
                  className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-outline/70 bg-white text-muted transition hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 sm:size-8 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8] dark:hover:border-red-500/50 dark:hover:text-red-300"
                >
                  <Pencil className="size-4 sm:size-3.5" />
                </button>
              )}
              {onDeleteSession && (
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={isCourseEditLocked || busy}
                  title={isCourseEditLocked ? editLockTitle : `Hapus sesi ${session.title}`}
                  aria-label={`Hapus sesi ${session.title}`}
                  onClick={() => onDeleteSession(session)}
                  className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-red-200/80 bg-red-50/70 text-red-600 transition hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 sm:size-8 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-600 dark:hover:text-white"
                >
                  <Trash2 className="size-4 sm:size-3.5" />
                </button>
              )}
            </>
          )}
          {(canSubmitMaterial || canManageSessions) && (
            <SessionEvalActions
              isPretest={isPretest}
              isPosttest={isPosttest}
              modQuiz={modQuiz}
              modQuizCount={modQuizCount}
              postTestCount={postTestCount}
              isCourseEditLocked={isCourseEditLocked}
              busy={busy}
              editLockTitle={editLockTitle}
              session={session}
              openModuleQuizModal={openModuleQuizModal}
              setActiveTab={setActiveTab}
              setSubmitModalSession={setSubmitModalSession}
            />
          )}
          <button
            type="button"
            data-dls-action-ignore="true"
            aria-expanded={isExpanded}
            aria-controls={panelId}
            aria-label={isExpanded ? `Sembunyikan konten ${session.title}` : `Tampilkan konten ${session.title}`}
            title={isExpanded ? 'Sembunyikan konten sesi' : 'Tampilkan konten sesi'}
            onClick={() => toggleSessionExpanded(session.session_id)}
            className="hidden size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-outline/70 bg-white text-muted transition-colors hover:border-primary/40 hover:text-primary lg:ml-1 lg:grid dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8] dark:hover:border-red-500/40 dark:hover:text-red-400"
          >
            <ChevronDown
              className={`size-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {isExpanded && (
        <div id={panelId} className="bg-surface-low/30 px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4 dark:bg-[#141414]/40">
          <SessionAccordionBody
            session={session}
            sessionNo={sessionNo}
            isEvalSession={isEvalSession}
            isPretest={isPretest}
            modQuiz={modQuiz}
            modQuizCount={modQuizCount}
            postTest={postTest}
            postTestCount={postTestCount}
            visibleMaterials={visibleMaterials}
            contentSearch={contentSearch}
            detail={detail}
            isCourseEditLocked={isCourseEditLocked}
            canManageSessions={canManageSessions}
            canSubmitMaterial={canSubmitMaterial}
            canDeleteAny={canDeleteAny}
            dragMaterial={dragMaterial}
            setDragMaterial={setDragMaterial}
            moveMaterial={moveMaterial}
            reorderSessionMaterials={reorderSessionMaterials}
            setSelectedDetailMaterial={setSelectedDetailMaterial}
            setEditingSubmission={setEditingSubmission}
            deleteFinalMaterial={deleteFinalMaterial}
          />
        </div>
      )}
    </article>
  );
}

SessionListCard.propTypes = {
  session: PropTypes.object.isRequired,
  sessionNo: PropTypes.number.isRequired,
  contentSearch: PropTypes.string,
  moduleQuizzes: PropTypes.object.isRequired,
  postTest: PropTypes.object.isRequired,
  isCoursePublished: PropTypes.bool,
  isCourseEditLocked: PropTypes.bool,
  editLockTitle: PropTypes.string,
  busy: PropTypes.bool,
  detail: PropTypes.object,
  canManageSessions: PropTypes.bool,
  canSubmitMaterial: PropTypes.bool,
  canDeleteAny: PropTypes.bool,
  dragMaterial: PropTypes.object,
  setDragMaterial: PropTypes.func.isRequired,
  moveMaterial: PropTypes.func.isRequired,
  reorderSessionMaterials: PropTypes.func.isRequired,
  setSelectedDetailMaterial: PropTypes.func.isRequired,
  setEditingSubmission: PropTypes.func.isRequired,
  deleteFinalMaterial: PropTypes.func.isRequired,
  toggleSessionStatus: PropTypes.func.isRequired,
  onEditSession: PropTypes.func,
  onDeleteSession: PropTypes.func,
  openModuleQuizModal: PropTypes.func.isRequired,
  setActiveTab: PropTypes.func.isRequired,
  setSubmitModalSession: PropTypes.func.isRequired,
  isSearching: PropTypes.bool,
  isSessionExpanded: PropTypes.func.isRequired,
  toggleSessionExpanded: PropTypes.func.isRequired,
};

function renderSessionsListContent({
  visibleSessions,
  sessionsLength,
  sessionPage,
  contentSearch,
  moduleQuizzes,
  postTest,
  isCoursePublished,
  isCourseEditLocked,
  editLockTitle,
  busy,
  detail,
  canManageSessions,
  canSubmitMaterial,
  canDeleteAny,
  dragMaterial,
  setDragMaterial,
  moveMaterial,
  reorderSessionMaterials,
  setSelectedDetailMaterial,
  setEditingSubmission,
  deleteFinalMaterial,
  toggleSessionStatus,
  onEditSession,
  onDeleteSession,
  openModuleQuizModal,
  setActiveTab,
  setSubmitModalSession,
  isSearching,
  isSessionExpanded,
  toggleSessionExpanded,
}) {
  if (!visibleSessions.length) {
    return (
      <Card className="border-dashed text-center">
        <div className="mx-auto flex max-w-md flex-col items-center py-8">
          <CalendarDays className="mb-3 size-10 text-muted/60" />
          <h3 className="font-bold text-on-surface">
            {sessionsLength ? 'Tidak ada sesi atau materi yang cocok' : 'Belum ada sesi'}
          </h3>
          <p className="mt-1 text-sm text-muted">
            {sessionsLength
              ? 'Ubah kata kunci pencarian untuk melihat sesi lainnya.'
              : 'Tambahkan sesi pertama untuk mulai menyusun konten materi pada kursus ini.'}
          </p>
        </div>
      </Card>
    );
  }
  if (sessionPage.listLoading) return <ListSkeleton variant="rows" count={3} />;

  return (
    <div className="space-y-5">
      {sessionPage.total > 0 && (
        <Card noPadding className="overflow-hidden">
          <Pagination
            position="top"
            {...sessionPage}
            onPageChange={sessionPage.setPage}
            onPageSizeChange={sessionPage.setPageSize}
            pageSizes={[25, 50, 100, 200]}
          />
        </Card>
      )}
      {sessionPage.pagedItems.map((session, index) => (
        <SessionListCard
          key={session.session_id}
          session={session}
          sessionNo={(sessionPage.page - 1) * sessionPage.pageSize + index + 1}
          contentSearch={contentSearch}
          moduleQuizzes={moduleQuizzes}
          postTest={postTest}
          isCoursePublished={isCoursePublished}
          isCourseEditLocked={isCourseEditLocked}
          editLockTitle={editLockTitle}
          busy={busy}
          detail={detail}
          canManageSessions={canManageSessions}
          canSubmitMaterial={canSubmitMaterial}
          canDeleteAny={canDeleteAny}
          dragMaterial={dragMaterial}
          setDragMaterial={setDragMaterial}
          moveMaterial={moveMaterial}
          reorderSessionMaterials={reorderSessionMaterials}
          setSelectedDetailMaterial={setSelectedDetailMaterial}
          setEditingSubmission={setEditingSubmission}
          deleteFinalMaterial={deleteFinalMaterial}
          toggleSessionStatus={toggleSessionStatus}
          onEditSession={onEditSession}
          onDeleteSession={onDeleteSession}
          openModuleQuizModal={openModuleQuizModal}
          setActiveTab={setActiveTab}
          setSubmitModalSession={setSubmitModalSession}
          isSearching={isSearching}
          isSessionExpanded={isSessionExpanded}
          toggleSessionExpanded={toggleSessionExpanded}
        />
      ))}
    </div>
  );
}

// Paginated course session list with material management, quiz shortcuts, and quick review/publish CTA.
export default function SessionSection({
  course,
  detail,
  sessions,
  visibleSessions,
  sessionPage,
  contentSearch,
  moduleQuizzes,
  postTest,
  isCoursePublished,
  isCourseEditLocked,
  editLockTitle,
  busy,
  isAdmin,
  user,
  canManageSessions,
  canSubmitMaterial,
  canDeleteAny,
  canSendToReviewer,
  canPublishMaterial,
  courseReviewStatus,
  toggleSessionStatus,
  onEditSession,
  onDeleteSession,
  openModuleQuizModal,
  setActiveTab,
  setSubmitModalSession,
  setNewSessionCategory,
  setNewSessionStatus,
  setShowAddSessionModal,
  dragMaterial,
  setDragMaterial,
  moveMaterial,
  reorderSessionMaterials,
  setSelectedDetailMaterial,
  setEditingSubmission,
  deleteFinalMaterial,
  publishEntireCourse,
}) {
  const [userToggledMap, setUserToggledMap] = useState({});
  const firstSessionId = sessions[0] ? String(sessions[0].session_id) : '';
  const isSessionExpanded = (sessionId) => {
    const key = String(sessionId);
    return key in userToggledMap ? userToggledMap[key] : key === firstSessionId;
  };

  const pageSessionIds = sessionPage.pagedItems.map((s) => String(s.session_id));
  const isSearching = Boolean(contentSearch.trim());
  const allPageExpanded =
    pageSessionIds.length > 0 && pageSessionIds.every((id) => isSearching || isSessionExpanded(id));

  function toggleSessionExpanded(sessionId) {
    const key = String(sessionId);
    setUserToggledMap((prev) => {
      const current = key in prev ? prev[key] : key === firstSessionId;
      return { ...prev, [key]: !current };
    });
  }

  function toggleAllVisibleSessions() {
    setUserToggledMap((prev) => {
      const next = { ...prev };
      pageSessionIds.forEach((id) => {
        next[id] = !allPageExpanded;
      });
      return next;
    });
  }

  return (
    <section id="course-sessions" className="space-y-4 scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">Struktur Pembelajaran</p>
          <h2 className="mt-1 text-xl font-bold text-on-surface">Sesi &amp; Materi Kursus</h2>
          <p className="mt-1 text-sm text-muted">
            Klik header sesi untuk membuka atau menyembunyikan konten materi dan evaluasi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {pageSessionIds.length > 0 && !isSearching && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-dls-action-ignore="true"
              icon={allPageExpanded ? <ChevronsDownUp className="size-4" /> : <ChevronsUpDown className="size-4" />}
              onClick={toggleAllVisibleSessions}
            >
              {allPageExpanded ? 'Tutup Semua' : 'Buka Semua'}
            </Button>
          )}
          {canManageSessions && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={isCourseEditLocked || busy}
              title={isCourseEditLocked ? editLockTitle : undefined}
              icon={<Plus className="size-4" />}
              onClick={() => {
                setNewSessionCategory('modul');
                setNewSessionStatus('active');
                setShowAddSessionModal(true);
              }}
            >
              Tambah Sesi Baru
            </Button>
          )}
        </div>
      </div>

      {renderSessionsListContent({
        visibleSessions,
        sessionsLength: sessions.length,
        sessionPage,
        contentSearch,
        moduleQuizzes,
        postTest,
        isCoursePublished,
        isCourseEditLocked,
        editLockTitle,
        busy,
        detail,
        canManageSessions,
        canSubmitMaterial,
        canDeleteAny,
        dragMaterial,
        setDragMaterial,
        moveMaterial,
        reorderSessionMaterials,
        setSelectedDetailMaterial,
        setEditingSubmission,
        deleteFinalMaterial,
        toggleSessionStatus,
        onEditSession,
        onDeleteSession,
        openModuleQuizModal,
        setActiveTab,
        setSubmitModalSession,
        isSearching,
        isSessionExpanded,
        toggleSessionExpanded,
      })}

      <Card noPadding className="overflow-hidden">
        <Pagination
          {...sessionPage}
          onPageChange={sessionPage.setPage}
          onPageSizeChange={sessionPage.setPageSize}
          pageSizes={[25, 50, 100, 200]}
        />
      </Card>

      <SessionQuickPublishBar
        course={course}
        sessions={sessions}
        isCoursePublished={isCoursePublished}
        isAdmin={isAdmin}
        user={user}
        busy={busy}
        canSendToReviewer={canSendToReviewer}
        canPublishMaterial={canPublishMaterial}
        courseReviewStatus={courseReviewStatus}
        setActiveTab={setActiveTab}
        publishEntireCourse={publishEntireCourse}
      />
    </section>
  );
}

SessionSection.propTypes = {
  course: PropTypes.object.isRequired,
  detail: PropTypes.object,
  sessions: PropTypes.array.isRequired,
  visibleSessions: PropTypes.array.isRequired,
  sessionPage: PropTypes.object.isRequired,
  contentSearch: PropTypes.string,
  moduleQuizzes: PropTypes.object.isRequired,
  postTest: PropTypes.object.isRequired,
  isCoursePublished: PropTypes.bool,
  isCourseEditLocked: PropTypes.bool,
  editLockTitle: PropTypes.string,
  busy: PropTypes.bool,
  isAdmin: PropTypes.bool,
  user: PropTypes.object,
  canManageSessions: PropTypes.bool,
  canSubmitMaterial: PropTypes.bool,
  canDeleteAny: PropTypes.bool,
  canSendToReviewer: PropTypes.bool,
  canPublishMaterial: PropTypes.bool,
  courseReviewStatus: PropTypes.string.isRequired,
  toggleSessionStatus: PropTypes.func.isRequired,
  onEditSession: PropTypes.func,
  onDeleteSession: PropTypes.func,
  openModuleQuizModal: PropTypes.func.isRequired,
  setActiveTab: PropTypes.func.isRequired,
  setSubmitModalSession: PropTypes.func.isRequired,
  setNewSessionCategory: PropTypes.func.isRequired,
  setNewSessionStatus: PropTypes.func.isRequired,
  setShowAddSessionModal: PropTypes.func.isRequired,
  dragMaterial: PropTypes.object,
  setDragMaterial: PropTypes.func.isRequired,
  moveMaterial: PropTypes.func.isRequired,
  reorderSessionMaterials: PropTypes.func.isRequired,
  setSelectedDetailMaterial: PropTypes.func.isRequired,
  setEditingSubmission: PropTypes.func.isRequired,
  deleteFinalMaterial: PropTypes.func.isRequired,
  publishEntireCourse: PropTypes.func.isRequired,
};
