import { useMemo } from 'react';
import { usePagination } from '../../../components/Pagination';
import { hasPermission } from '../../../utils/access-control';
import { getCourseReviewLabel, getCourseReviewStatus } from '../../../utils/course-status';
import { computeContentCompleteness } from '../utils/courseDetailUtils';

// Computes derived session/participant filters, pagination, completeness, and edit-lock flags for CourseDetailPage.
export function useCourseDetailDerived({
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
}) {
  const contentCompleteness = useMemo(() => computeContentCompleteness(detail), [detail]);

  const publishedCount = detail?.sessions?.reduce((sum, session) => sum + session.materials.length, 0) || 0;

  const visibleSessions = useMemo(() => {
    const rank = { pretest: 1, modul: 2, posttest: 3 };
    return (detail?.sessions || [])
      .filter((session) =>
        `${session.title} ${session.materials
          .map((material) => `${material.title} ${material.material_type} ${material.content || ''}`)
          .join(' ')}`
          .toLowerCase()
          .includes(contentSearch.trim().toLowerCase())
      )
      .sort((a, b) => {
        const ra = rank[a.session_category || 'modul'] || 2;
        const rb = rank[b.session_category || 'modul'] || 2;
        if (ra !== rb) return ra - rb;
        return Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) || Number(a.session_id) - Number(b.session_id);
      });
  }, [detail, contentSearch]);

  const sessionPage = usePagination(visibleSessions, 25);

  const filteredParticipants = useMemo(() => {
    const q = participantSearch.trim().toLowerCase();
    return (participantsState.participants || []).filter((p) => {
      if (participantStatusFilter !== 'all' && p.learning_status !== participantStatusFilter) return false;
      if (!q) return true;
      return (
        String(p.fullname || '')
          .toLowerCase()
          .includes(q) ||
        String(p.npk || '')
          .toLowerCase()
          .includes(q) ||
        String(p.email || '')
          .toLowerCase()
          .includes(q) ||
        String(p.department || '')
          .toLowerCase()
          .includes(q)
      );
    });
  }, [participantsState.participants, participantStatusFilter, participantSearch]);

  const participantsPage = usePagination(filteredParticipants, 25);
  const participantsSummary = participantsState.summary || {
    total: 0,
    in_progress: 0,
    completed: 0,
    not_started: 0,
  };

  const hasPretestSession = (detail?.sessions || []).some(
    (s) => String(s.session_category || '').toLowerCase() === 'pretest'
  );
  const hasPosttestSession = (detail?.sessions || []).some(
    (s) => String(s.session_category || '').toLowerCase() === 'posttest'
  );

  const course = detail?.course;
  const activeLearnersCount = Number(course?.active_learners_count || 0);
  const courseReviewStatus = course ? getCourseReviewStatus(course) : 'draft';
  const courseReviewLabel = course ? getCourseReviewLabel(course) : '';
  const isCoursePublished = courseReviewStatus === 'published';
  const isCoursePendingReview = courseReviewStatus === 'pending_review' || courseReviewStatus === 'pending_admin';
  const isCourseEditLocked = isCoursePublished || isCoursePendingReview;
  const editLockTitle = isCoursePendingReview
    ? 'Course sedang menunggu pemeriksaan Reviewer — penyuntingan dikunci sementara'
    : 'Tarik course dari publikasi terlebih dahulu untuk mengedit';
  const canUnpublishCourse = canPublishMaterial || canSendToReviewer || hasPermission(user, 'courses.create');
  const canDeleteAny = Boolean(
    course &&
    canDeleteMaterial &&
    (isAdmin || canSendToReviewer || course.assigned_trainer_npk === user?.npk || course.created_by === user?.npk)
  );

  return {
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
  };
}
