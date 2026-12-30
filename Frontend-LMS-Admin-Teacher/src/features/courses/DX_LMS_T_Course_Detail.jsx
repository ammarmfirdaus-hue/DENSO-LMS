import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api } from '../../api/client';
import ListFilterBar from '../../components/ListFilterBar';
import ListSkeleton from '../../components/ListSkeleton';
import useAutoClear from '../../hooks/useAutoClear';
import showAlert from '../../utils/alert';
import { hasPermission } from '../../utils/access-control';
import { useQueryParamState } from '../../hooks/useQueryParamState';
import { useQueueRefresh } from '../../hooks/useQueueRefresh';
import { useListTransition } from '../../hooks/useListTransition';
import { useCourseDetailDerived } from './hooks/useCourseDetailDerived';
import { useCourseContentActions } from './hooks/useCourseContentActions';
import { useCourseQuizActions } from './hooks/useCourseQuizActions';
import { useCourseWorkflowActions } from './hooks/useCourseWorkflowActions';
import CourseHeaderCard from './components/course-detail/CourseHeaderCard';
import ParticipantsPanel from './components/course-detail/ParticipantsPanel';
import CourseReviewPanel from './components/course-detail/CourseReviewPanel';
import SessionSection from './components/course-detail/SessionSection';
import CourseModals from './components/course-detail/CourseModals';
import { EnrollmentTabCard, PostTestTabCard } from './components/course-detail/CourseTabCards';

// Course detail workspace: manages sessions, materials, quizzes/post-test, enrollment target, participants, and review/publish flow.
export default function CourseDetailPage() {
  const { id: legacyId, publicId } = useParams();
  const id = publicId || legacyId;
  const navigate = useNavigate();
  const user = useOutletContext();
  const isAdmin = user?.role === 'admin';
  const canManageCover = hasPermission(user, 'courses.manage_cover');
  const canManageSessions = hasPermission(user, 'courses.manage_sessions');
  const canSubmitMaterial = hasPermission(user, 'materials.submit');
  const canSendToReviewer = hasPermission(user, 'materials.send_to_reviewer');
  const canPublishMaterial = hasPermission(user, 'materials.publish');
  const canDeleteMaterial = hasPermission(user, 'materials.delete');

  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoClear(notice, setNotice);
  const [busy, setBusy] = useState(false);
  const [contentSearch, setContentSearch] = useState('');
  const [editingSubmission, setEditingSubmission] = useState(null);
  const [submitModalSession, setSubmitModalSession] = useState(null);
  const [rejectingSubmission, setRejectingSubmission] = useState(null);
  const [rejectComment, setRejectComment] = useState('');
  const [selectedDetailMaterial, setSelectedDetailMaterial] = useState(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverImgFailed, setCoverImgFailed] = useState(false);
  const coverInputRef = useRef(null);

  const [enrollmentScope, setEnrollmentScope] = useState('all');
  const [targetStudentNpks, setTargetStudentNpks] = useState([]);
  const [reviewers, setReviewers] = useState([]);
  const [editingSession, setEditingSession] = useState(null);
  const [selectedReviewerEmail, setSelectedReviewerEmail] = useState('');
  const [adminReviewComment, setAdminReviewComment] = useState('');
  const [dragMaterial, setDragMaterial] = useState(null);
  const [activeTab, setActiveTab] = useQueryParamState('tab', 'sessions');
  const [showAddSessionModal, setShowAddSessionModal] = useState(false);
  const [newSessionCategory, setNewSessionCategory] = useState('modul');
  const [newSessionStatus, setNewSessionStatus] = useState('active');
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [emailCheckReport, setEmailCheckReport] = useState(null);
  const [participantsState, setParticipantsState] = useState({
    summary: { total: 0, in_progress: 0, completed: 0, not_started: 0 },
    participants: [],
  });
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const [participantStatusFilter, setParticipantStatusFilter] = useState('all');
  const [participantSearch, setParticipantSearch] = useState('');

  const hydrateQuizzesRef = useRef(null);
  const loadParticipants = useCallback(async () => {
    setParticipantsLoading(true);
    try {
      const res = await api(`/courses/${id}/participants`);
      setParticipantsState({
        summary: res?.summary || { total: 0, in_progress: 0, completed: 0, not_started: 0 },
        participants: Array.isArray(res?.participants) ? res.participants : [],
      });
    } catch {
      // Ignore transient participant fetch failures
    } finally {
      setParticipantsLoading(false);
    }
  }, [id]);

  const applyDetailResponse = useCallback(
    (response) => {
      setDetail(response);
      setEnrollmentScope(response.course?.enrollment_scope || 'all');
      setTargetStudentNpks((response.targetStudents || []).map((s) => s.npk));
      hydrateQuizzesRef.current?.(response);
      void loadParticipants();
      if (canSendToReviewer || hasPermission(user, 'courses.create')) {
        api('/material-workflow/reviewers')
          .then((r) => setReviewers(r.reviewers || []))
          .catch(() => {});
      }
      setCoverImgFailed(false);
      setError('');
    },
    [canSendToReviewer, user, loadParticipants]
  );

  // Fetches full course detail, enrollment target, module quizzes, reviewer list, and participant progress.
  const load = useCallback(async () => {
    try {
      const response = await api(`/courses/${id}/detail`);
      applyDetailResponse(response);
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Memuat Detail Course', e.message);
    }
  }, [id, applyDetailResponse]);

  const {
    postTest,
    setPostTest,
    hasExistingQuiz,
    moduleQuizzes,
    moduleQuizModalSession,
    setModuleQuizModalSession,
    moduleQuizDraft,
    setModuleQuizDraft,
    hydrateQuizzes,
    savePostTest,
    openModuleQuizModal,
    saveModuleQuiz,
  } = useCourseQuizActions({ detail, setBusy, load });

  useEffect(() => {
    hydrateQuizzesRef.current = hydrateQuizzes;
  }, [hydrateQuizzes]);

  const applyDetailRef = useRef(applyDetailResponse);
  useEffect(() => {
    applyDetailRef.current = applyDetailResponse;
  }, [applyDetailResponse]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await api(`/courses/${id}/detail`);
        if (!active) return;
        applyDetailRef.current?.(response);
      } catch (e) {
        if (!active) return;
        setError(e.message);
        void showAlert.error('Gagal Memuat Detail Course', e.message);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  useQueueRefresh(load, { includeItemSettled: true });

  const tabTransitionLoading = useListTransition(activeTab);

  const {
    contentCompleteness,
    publishedCount,
    visibleSessions,
    sessionPage,
    filteredParticipants,
    participantsPage,
    participantsSummary,
    hasPretestSession,
    hasPosttestSession,
    activeLearnersCount,
    courseReviewStatus,
    courseReviewLabel,
    isCoursePublished,
    isCoursePendingReview,
    isCourseEditLocked,
    editLockTitle,
    canUnpublishCourse,
    canDeleteAny,
  } = useCourseDetailDerived({
    detail,
    user,
    isAdmin,
    canSendToReviewer,
    canPublishMaterial,
    canDeleteMaterial,
    contentSearch,
    participantsState,
    participantStatusFilter,
    participantSearch,
  });

  const {
    deleteFinalMaterial,
    toggleSessionStatus,
    updateSession,
    deleteSession,
    reorderSessionMaterials,
    moveMaterial,
    saveEnrollmentTarget,
    uploadCover,
    removeCover,
    addSession,
  } = useCourseContentActions({
    id,
    enrollmentScope,
    targetStudentNpks,
    hasPretestSession,
    hasPosttestSession,
    newSessionCategory,
    newSessionStatus,
    setBusy,
    setError,
    setNotice,
    setSelectedDetailMaterial,
    setUploadingCover,
    setNewSessionCategory,
    setNewSessionStatus,
    setShowAddSessionModal,
    load,
  });

  const {
    sendCourseToReviewer,
    verifySelectedReviewerEmail,
    publishEntireCourse,
    handleAdminReject,
    unpublishCourseForEdit,
  } = useCourseWorkflowActions({
    id,
    navigate,
    isAdmin,
    course: detail?.course,
    courseReviewStatus,
    activeLearnersCount,
    contentCompleteness,
    selectedReviewerEmail,
    adminReviewComment,
    rejectingSubmission,
    rejectComment,
    setBusy,
    setError,
    setNotice,
    setAdminReviewComment,
    setVerifyingEmail,
    setEmailCheckReport,
    setRejectingSubmission,
    setRejectComment,
    setShowAddSessionModal,
    load,
  });

  if (error && !detail) {
    return (
      <div className="space-y-4">
        <Link
          to="/courses"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" />
          Kembali ke daftar course
        </Link>
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="dls-card-surface grid min-h-64 place-items-center rounded-xl text-sm text-muted">
        Memuat detail course...
      </div>
    );
  }

  const { course, sessions } = detail;

  return (
    <div className="space-y-6">
      <CourseHeaderCard
        course={course}
        sessions={sessions}
        busy={busy}
        error={error}
        notice={notice}
        coverImgFailed={coverImgFailed}
        setCoverImgFailed={setCoverImgFailed}
        coverInputRef={coverInputRef}
        canManageCover={canManageCover}
        uploadingCover={uploadingCover}
        uploadCover={uploadCover}
        removeCover={removeCover}
        isCourseEditLocked={isCourseEditLocked}
        isCoursePendingReview={isCoursePendingReview}
        isCoursePublished={isCoursePublished}
        editLockTitle={editLockTitle}
        canUnpublishCourse={canUnpublishCourse}
        unpublishCourseForEdit={unpublishCourseForEdit}
        activeLearnersCount={activeLearnersCount}
        publishedCount={publishedCount}
        participantsSummary={participantsSummary}
        courseReviewStatus={courseReviewStatus}
        courseReviewLabel={courseReviewLabel}
        targetStudentNpks={targetStudentNpks}
        setActiveTab={setActiveTab}
      />

      {/* Filter & Navigasi Workspace Course (Search + Dropdown) */}
      <ListFilterBar
        search={contentSearch}
        onSearch={setContentSearch}
        placeholder="Cari nama sesi, judul materi, atau tipe konten..."
        filter={
          ['sessions', 'participants', 'post-test', 'enrollment', 'review'].includes(activeTab) ? activeTab : 'sessions'
        }
        onFilter={setActiveTab}
        label="Pilih bagian workspace course"
        options={[
          { value: 'sessions', label: `Sesi & Materi (${sessions.length} sesi)` },
          {
            value: 'participants',
            label: `Student Mengerjakan (${participantsSummary.in_progress} aktif · ${participantsSummary.total} peserta)`,
          },
          {
            value: 'post-test',
            label: `Post Test (${hasExistingQuiz ? (postTest.questions || []).length + ' soal' : 'Belum diatur'})`,
          },
          {
            value: 'enrollment',
            label: `Target Peserta (${enrollmentScope === 'specific' ? 'Specific (' + targetStudentNpks.length + ')' : 'All Student'})`,
          },
          {
            value: 'review',
            label: `Review & Publikasi (${courseReviewLabel})`,
          },
        ]}
      />

      {tabTransitionLoading ? (
        <ListSkeleton variant="rows" count={4} />
      ) : (
        <>
          {activeTab === 'participants' && (
            <ParticipantsPanel
              participantsSummary={participantsSummary}
              participantsState={participantsState}
              participantsLoading={participantsLoading}
              loadParticipants={loadParticipants}
              participantStatusFilter={participantStatusFilter}
              setParticipantStatusFilter={setParticipantStatusFilter}
              participantSearch={participantSearch}
              setParticipantSearch={setParticipantSearch}
              filteredParticipants={filteredParticipants}
              participantsPage={participantsPage}
            />
          )}

          {activeTab === 'review' && (
            <CourseReviewPanel
              course={course}
              detail={detail}
              user={user}
              isAdmin={isAdmin}
              busy={busy}
              courseReviewStatus={courseReviewStatus}
              courseReviewLabel={courseReviewLabel}
              isCoursePublished={isCoursePublished}
              isCoursePendingReview={isCoursePendingReview}
              canUnpublishCourse={canUnpublishCourse}
              unpublishCourseForEdit={unpublishCourseForEdit}
              activeLearnersCount={activeLearnersCount}
              targetStudentNpks={targetStudentNpks}
              contentCompleteness={contentCompleteness}
              canSendToReviewer={canSendToReviewer}
              canPublishMaterial={canPublishMaterial}
              publishEntireCourse={publishEntireCourse}
              sendCourseToReviewer={sendCourseToReviewer}
              reviewers={reviewers}
              selectedReviewerEmail={selectedReviewerEmail}
              setSelectedReviewerEmail={setSelectedReviewerEmail}
              adminReviewComment={adminReviewComment}
              setAdminReviewComment={setAdminReviewComment}
              verifyingEmail={verifyingEmail}
              verifySelectedReviewerEmail={verifySelectedReviewerEmail}
              emailCheckReport={emailCheckReport}
              setEmailCheckReport={setEmailCheckReport}
            />
          )}

          {activeTab === 'enrollment' && (
            <EnrollmentTabCard
              storageKey={`dls_draft_course_target_${publicId || legacyId}`}
              enrollmentScope={enrollmentScope}
              setEnrollmentScope={setEnrollmentScope}
              targetStudentNpks={targetStudentNpks}
              setTargetStudentNpks={setTargetStudentNpks}
              isCourseEditLocked={isCourseEditLocked}
              busy={busy}
              editLockTitle={editLockTitle}
              saveEnrollmentTarget={saveEnrollmentTarget}
            />
          )}

          {(activeTab === 'sessions' || !['post-test', 'enrollment', 'review'].includes(activeTab)) && (
            <SessionSection
              course={course}
              detail={detail}
              sessions={sessions}
              visibleSessions={visibleSessions}
              sessionPage={sessionPage}
              contentSearch={contentSearch}
              moduleQuizzes={moduleQuizzes}
              postTest={postTest}
              isCoursePublished={isCoursePublished}
              isCourseEditLocked={isCourseEditLocked}
              editLockTitle={editLockTitle}
              busy={busy}
              isAdmin={isAdmin}
              user={user}
              canManageSessions={canManageSessions}
              canSubmitMaterial={canSubmitMaterial}
              canDeleteAny={canDeleteAny}
              canSendToReviewer={canSendToReviewer}
              canPublishMaterial={canPublishMaterial}
              courseReviewStatus={courseReviewStatus}
              toggleSessionStatus={toggleSessionStatus}
              onEditSession={(sess) =>
                setEditingSession({
                  session_id: sess.session_id,
                  title: sess.title || '',
                  sessionCategory: String(sess.session_category || 'modul').toLowerCase(),
                  originalCategory: String(sess.session_category || 'modul').toLowerCase(),
                  status: sess.status === 'draft' ? 'draft' : 'active',
                })
              }
              onDeleteSession={deleteSession}
              openModuleQuizModal={openModuleQuizModal}
              setActiveTab={setActiveTab}
              setSubmitModalSession={setSubmitModalSession}
              setNewSessionCategory={setNewSessionCategory}
              setNewSessionStatus={setNewSessionStatus}
              setShowAddSessionModal={setShowAddSessionModal}
              dragMaterial={dragMaterial}
              setDragMaterial={setDragMaterial}
              moveMaterial={moveMaterial}
              reorderSessionMaterials={reorderSessionMaterials}
              setSelectedDetailMaterial={setSelectedDetailMaterial}
              setEditingSubmission={setEditingSubmission}
              deleteFinalMaterial={deleteFinalMaterial}
              publishEntireCourse={publishEntireCourse}
            />
          )}

          {activeTab === 'post-test' && (
            <PostTestTabCard
              hasExistingQuiz={hasExistingQuiz}
              postTest={postTest}
              setPostTest={setPostTest}
              isCourseEditLocked={isCourseEditLocked}
              busy={busy}
              editLockTitle={editLockTitle}
              savePostTest={savePostTest}
            />
          )}
        </>
      )}

      <CourseModals
        id={id}
        detail={detail}
        busy={busy}
        showAddSessionModal={showAddSessionModal}
        setShowAddSessionModal={setShowAddSessionModal}
        addSession={addSession}
        editingSession={editingSession}
        setEditingSession={setEditingSession}
        updateSession={(event) => updateSession(event, editingSession, setEditingSession)}
        hasPretestSession={hasPretestSession}
        hasPosttestSession={hasPosttestSession}
        newSessionCategory={newSessionCategory}
        setNewSessionCategory={setNewSessionCategory}
        newSessionStatus={newSessionStatus}
        setNewSessionStatus={setNewSessionStatus}
        moduleQuizModalSession={moduleQuizModalSession}
        setModuleQuizModalSession={setModuleQuizModalSession}
        moduleQuizDraft={moduleQuizDraft}
        setModuleQuizDraft={setModuleQuizDraft}
        saveModuleQuiz={saveModuleQuiz}
        submitModalSession={submitModalSession}
        setSubmitModalSession={setSubmitModalSession}
        editingSubmission={editingSubmission}
        setEditingSubmission={setEditingSubmission}
        selectedDetailMaterial={selectedDetailMaterial}
        setSelectedDetailMaterial={setSelectedDetailMaterial}
        deleteFinalMaterial={deleteFinalMaterial}
        canDeleteAny={canDeleteAny}
        rejectingSubmission={rejectingSubmission}
        setRejectingSubmission={setRejectingSubmission}
        rejectComment={rejectComment}
        setRejectComment={setRejectComment}
        handleAdminReject={handleAdminReject}
        setNotice={setNotice}
        load={load}
      />
    </div>
  );
}
