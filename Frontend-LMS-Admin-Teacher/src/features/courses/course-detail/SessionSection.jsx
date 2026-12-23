import { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCheck,
  EyeOff,
  Plus
} from 'lucide-react';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import ListSkeleton from '../../../components/ListSkeleton';
import Pagination from '../../../components/Pagination';
import MaterialRow from './MaterialRow';
import SessionQuickPublishBar from './SessionQuickPublishBar';
import SessionTreeBranch from './SessionTreeBranch';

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
  publishEntireCourse
}) {
  const [expandedSessionIds, setExpandedSessionIds] = useState(() => new Set());
  const [hasInitializedExpand, setHasInitializedExpand] = useState(false);

  // Opens the first visible session once loaded so the accordion state is immediately clear.
  useEffect(() => {
    if (hasInitializedExpand || !sessions.length) return;
    setExpandedSessionIds(new Set([String(sessions[0].session_id)]));
    setHasInitializedExpand(true);
  }, [hasInitializedExpand, sessions]);

  const pageSessionIds = sessionPage.pagedItems.map((s) => String(s.session_id));
  const isSearching = Boolean(contentSearch.trim());
  const allPageExpanded =
    pageSessionIds.length > 0 &&
    pageSessionIds.every((id) => isSearching || expandedSessionIds.has(id));

  function toggleSessionExpanded(sessionId) {
    const key = String(sessionId);
    setExpandedSessionIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAllVisibleSessions() {
    setExpandedSessionIds((prev) => {
      const next = new Set(prev);
      if (allPageExpanded) pageSessionIds.forEach((id) => next.delete(id));
      else pageSessionIds.forEach((id) => next.add(id));
      return next;
    });
  }

  return (
    <section id="course-sessions" className="space-y-4 scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
            Struktur Pembelajaran
          </p>
          <h2 className="mt-1 text-xl font-bold text-on-surface">Sesi &amp; Materi Course</h2>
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

      {visibleSessions.length ? (
        sessionPage.listLoading ? (
          <ListSkeleton variant="rows" count={3} />
        ) : (
        <div className="space-y-5">
          {sessionPage.pagedItems.map((session, index) => {
            const visibleMaterials = session.materials.filter((material) =>
              `${material.title} ${material.material_type} ${material.content || ''}`
                .toLowerCase()
                .includes(contentSearch.trim().toLowerCase())
            );

            const sessionCat = session.session_category || 'modul';
            const isPretest = sessionCat === 'pretest';
            const isPosttest = sessionCat === 'posttest';
            const isEvalSession = isPretest || isPosttest;
            const modQuiz = moduleQuizzes[String(session.session_id)];
            const modQuizCount = (modQuiz?.questions || []).length;
            const postTestCount = (postTest.questions || []).length;
            const isSessionDraft = session.status === 'draft';
            const sessionStatusBadge = isSessionDraft
              ? { status: 'draft', label: 'Draft' }
              : isCoursePublished
                ? { status: 'published', label: 'Dipublikasikan' }
                : { status: 'active', label: 'Aktif (Siap Review)' };
            const isExpanded = isSearching || expandedSessionIds.has(String(session.session_id));
            const panelId = `session-panel-${session.session_id}`;

            return (
              <article
                key={session.session_id}
                className="overflow-hidden rounded-xl border border-outline bg-white shadow-xs transition-colors hover:border-outline/90 dark:border-[#2e2e2e] dark:bg-[#1a1a1a] dark:hover:border-[#3f3f3f]"
              >
                <div
                  className={`flex flex-col gap-3 px-4 py-3.5 transition-colors sm:px-5 sm:py-4 lg:flex-row lg:items-center lg:justify-between ${
                    isExpanded
                      ? 'border-b border-outline/60 bg-[#f8f7f5] dark:border-[#2e2e2e] dark:bg-[#242424]/60'
                      : 'bg-white hover:bg-[#f8f7f5]/70 dark:bg-[#1a1a1a] dark:hover:bg-[#242424]/40'
                  }`}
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
                      {String((sessionPage.page - 1) * sessionPage.pageSize + index + 1).padStart(
                        2,
                        '0'
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-on-surface transition-colors group-hover:text-primary dark:group-hover:text-red-400">
                          {session.title}
                        </h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            isPretest
                              ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                              : isPosttest
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                                : 'border-[#cfd8e3] bg-[#e8eef5] text-[#173e67] dark:border-[#2c5282]/50 dark:bg-[#2c5282]/20 dark:text-[#93c5fd]'
                          }`}
                        >
                          {isPretest ? 'Pretest' : isPosttest ? 'Posttest' : 'Modul'}
                        </span>
                        <span
                          title={
                            isSessionDraft
                              ? 'Status: Draft (disembunyikan dari Reviewer & Student)'
                              : isCoursePublished
                                ? 'Status: Dipublikasikan'
                                : 'Status: Aktif (Siap Review)'
                          }
                          aria-label={sessionStatusBadge.label}
                          className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full border ${
                            isSessionDraft
                              ? 'border-outline bg-surface-low text-muted dark:border-[#3f3f3f] dark:bg-[#2a2a2a] dark:text-[#b8b8b8]'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200'
                          }`}
                        >
                          {isSessionDraft ? (
                            <EyeOff className="size-3.5" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          )}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {isPretest
                          ? `${modQuizCount} soal Pretest`
                          : isPosttest
                            ? `${postTestCount} soal Post Test`
                            : `${visibleMaterials.length} konten materi${modQuizCount ? ` · ${modQuizCount} soal Quiz Modul` : ''}`}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className="grid size-8 shrink-0 place-items-center rounded-lg border border-outline/70 bg-white text-muted transition-colors group-hover:border-primary/40 group-hover:text-primary lg:hidden dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8] dark:group-hover:border-red-500/40 dark:group-hover:text-red-400"
                    >
                      <ChevronDown
                        className={`size-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </span>
                  </button>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 lg:pl-2">
                    {canManageSessions && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isCourseEditLocked || busy}
                        title={
                          isCourseEditLocked
                            ? editLockTitle
                            : isSessionDraft
                              ? 'Aktifkan agar sesi ini tampil saat dikirim ke Reviewer'
                              : 'Jadikan Draft agar sesi ini disembunyikan dari Reviewer'
                        }
                        onClick={() => toggleSessionStatus(session)}
                      >
                        {isSessionDraft ? 'Aktifkan Sesi' : 'Jadikan Draft'}
                      </Button>
                    )}
                    {(canSubmitMaterial || canManageSessions) && (
                      isPretest ? (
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
                      ) : isPosttest ? (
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
                      ) : (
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
                      )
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

                {/* Isi Sesi (Accordion): tree connector |__> agar hierarki modul & materi terlihat rapi */}
                {isExpanded && (
                  <div
                    id={panelId}
                    className="bg-surface-low/30 px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4 dark:bg-[#141414]/40"
                  >
                {isEvalSession ? (
                  <SessionTreeBranch centered>
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline/55 bg-surface-lowest px-4 py-3.5 text-sm shadow-2xs dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
                      {isPretest ? (
                        <p className="text-xs text-muted">
                          {modQuizCount
                            ? `Pretest aktif dengan ${modQuizCount} soal (KKM ${modQuiz?.passing_score ?? 75}).`
                            : 'Belum ada soal Pretest. Klik "Tambah Soal Pretest" untuk membuat evaluasi awal.'}
                        </p>
                      ) : (
                        <p className="text-xs text-muted">
                          {postTestCount
                            ? `Post Test Course (${postTestCount} soal · KKM ${postTest.passingScore ?? 75}).`
                            : 'Post Test belum diatur. Klik "Atur Soal Post Test" untuk menambahkan soal evaluasi akhir.'}
                        </p>
                      )}
                    </div>
                  </SessionTreeBranch>
                ) : (
                <div className="flex flex-col gap-3">
                  {visibleMaterials.map((material, matIdx) => {
                    const sessionNo = (sessionPage.page - 1) * sessionPage.pageSize + index + 1;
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
                            if (!dragMaterial || dragMaterial.sessionId !== session.session_id || dragMaterial.materialId === material.material_id) return;
                            const mats = [...session.materials];
                            const fromIdx = mats.findIndex((m) => m.material_id === dragMaterial.material_id);
                            const toIdx = mats.findIndex((m) => m.material_id === material.material_id);
                            if (fromIdx < 0 || toIdx < 0) return;
                            const [moved] = mats.splice(fromIdx, 1);
                            mats.splice(toIdx, 0, moved);
                            setDragMaterial(null);
                            reorderSessionMaterials(session.session_id, mats.map((m) => m.material_id));
                          }}
                          onDetail={(mat) =>
                            setSelectedDetailMaterial({
                              ...mat,
                              course_title: detail?.course?.title,
                              session_title: session.title,
                              session_number: sessionNo,
                              material_number: matIdx + 1
                            })
                          }
                          onEdit={(mat) =>
                            setEditingSubmission({
                              ...mat,
                              directCourseMaterial: true
                            })
                          }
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
                )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
        )
      ) : (
        <Card className="border-dashed text-center">
          <div className="mx-auto flex max-w-md flex-col items-center py-8">
            <CalendarDays className="mb-3 size-10 text-muted/60" />
            <h3 className="font-bold text-on-surface">
              {sessions.length ? 'Tidak ada sesi atau materi yang cocok' : 'Belum ada sesi'}
            </h3>
            <p className="mt-1 text-sm text-muted">
              {sessions.length
                ? 'Ubah kata kunci pencarian untuk melihat sesi lainnya.'
                : 'Tambahkan sesi pertama untuk mulai menyusun konten materi pada course ini.'}
            </p>
          </div>
        </Card>
      )}

      <Card noPadding className="overflow-hidden">
        <Pagination
          {...sessionPage}
          onPageChange={sessionPage.setPage}
          onPageSizeChange={sessionPage.setPageSize}
          pageSizes={[5, 10, 20, 50]}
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
