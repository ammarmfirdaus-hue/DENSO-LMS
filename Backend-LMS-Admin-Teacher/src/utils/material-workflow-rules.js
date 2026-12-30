function getTeacherEditDecision(isSubmitter, status) {
  if (!isSubmitter) return { allowed: false, code: 'FORBIDDEN' };
  const statusCodes = {
    pending_admin: 'CANNOT_EDIT_PENDING_APPROVAL',
    pending_review: 'CANNOT_EDIT_IN_REVIEW',
    approved: 'CANNOT_EDIT_FINAL',
    published: 'CANNOT_EDIT_FINAL',
  };
  if (statusCodes[status]) return { allowed: false, code: statusCodes[status] };
  return status === 'rejected' ? { allowed: true } : { allowed: false, code: 'INVALID_STATUS' };
}

function getAdminEditDecision(status) {
  if (status === 'pending_review') return { allowed: false, code: 'CANNOT_EDIT_IN_REVIEW' };
  if (status === 'approved' || status === 'published') return { allowed: false, code: 'CANNOT_EDIT_FINAL' };
  if (status === 'pending_admin' || status === 'rejected') return { allowed: true };
  return { allowed: false, code: 'INVALID_STATUS' };
}

// Determines whether the current actor may edit a material submission based on role, ownership, and workflow status.
function getSubmissionEditDecision({ userRole, isSubmitter, status }) {
  if (userRole === 'teacher') return getTeacherEditDecision(isSubmitter, status);
  if (userRole === 'admin') return getAdminEditDecision(status);
  return { allowed: false, code: 'FORBIDDEN' };
}

module.exports = { getSubmissionEditDecision };
