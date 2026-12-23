// Shared course review workflow labels and badge mappings used across course tables and detail views.
export const COURSE_REVIEW_LABELS = {
  draft: 'Draft',
  pending_admin: 'Menunggu Admin',
  pending_review: 'Menunggu Review',
  revision_requested: 'Perlu Revisi',
  approved: 'Disetujui Reviewer',
  published: 'Dipublikasikan'
};

export function getCourseReviewStatus(courseOrStatus) {
  const raw = typeof courseOrStatus === 'string' ? courseOrStatus : courseOrStatus?.review_status;
  return raw || 'draft';
}

export function getCourseReviewLabel(courseOrStatus) {
  const status = getCourseReviewStatus(courseOrStatus);
  return COURSE_REVIEW_LABELS[status] || 'Draft';
}

// Maps review workflow states to StatusBadge tokens (in-flight states collapse to pending_review).
export function getCourseReviewBadgeStatus(courseOrStatus) {
  const status = getCourseReviewStatus(courseOrStatus);
  if (status === 'published') return 'published';
  if (status === 'revision_requested') return 'rejected';
  if (status === 'approved') return 'approved';
  return 'pending_review';
}

export function getCourseCategoryLabel(category, { detailed = false } = {}) {
  const isOptional = category === 'Pilihan' || category === 'Opsional';
  if (detailed) return isOptional ? 'Opsional (Catalog)' : 'Mandatory (Wajib)';
  return isOptional ? 'Opsional' : 'Mandatory';
}

