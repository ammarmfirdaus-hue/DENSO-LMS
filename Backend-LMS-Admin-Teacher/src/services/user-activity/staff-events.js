const { JOB_TYPE_LABELS, MATERIAL_TYPE_LABELS, toIsoOrNull, shortDeviceLabel } = require('./helpers');
const { mapActivityLogEvents, mapForumEvents } = require('./student-events');

function resolveSubmissionStatus(status) {
  if (status === 'published' || status === 'approved') return 'completed';
  if (status === 'rejected') return 'failed';
  return 'pending';
}

function resolveJobEventStatus(status) {
  if (status === 'completed') return 'completed';
  if (status === 'failed' || status === 'completed_with_errors') return 'failed';
  if (status === 'stopped' || status === 'cancelled') return 'warning';
  return 'in_progress';
}

function mapOneStaffSessionEvent(row) {
  const reasonSuffix = row.revoked_reason ? ` (${row.revoked_reason})` : '';
  return {
    id: `auth-${row.session_id}`,
    category: 'auth',
    source: 'auth_refresh_sessions',
    action_type: row.revoked_at ? 'session_revoked' : 'session_login',
    title: row.revoked_at ? 'Sesi Login Berakhir / Logout' : 'Login / Sesi Aktif',
    description: `${shortDeviceLabel(row.user_agent)} · IP ${row.ip_address || '-'}${reasonSuffix}`,
    status: row.revoked_at ? 'neutral' : 'completed',
    occurred_at: toIsoOrNull(row.last_used_at || row.created_at),
    meta: {
      ip_address: row.ip_address,
      user_agent: row.user_agent,
      created_at: toIsoOrNull(row.created_at),
      revoked_at: toIsoOrNull(row.revoked_at),
      revoked_reason: row.revoked_reason,
    },
  };
}

function mapOneStaffCourseEvent(row) {
  return {
    id: `crs-${row.course_id}`,
    category: 'course',
    source: 'courses',
    action_type: `course_${row.review_status || 'draft'}`,
    title: `Course: ${row.course_code || row.title}`,
    description: `${row.title} — Status review: ${row.review_status || 'draft'} (${row.category || '-'})`,
    status: row.review_status === 'published' ? 'completed' : 'info',
    occurred_at: toIsoOrNull(row.published_at || row.reviewed_at || row.updated_at || row.created_at),
    meta: { course_code: row.course_code, review_status: row.review_status, category: row.category },
  };
}

function mapOneSubmissionEvent(row) {
  const matLabel = MATERIAL_TYPE_LABELS[row.material_type] || row.material_type || 'Materi';
  return {
    id: `sub-${row.submission_id}`,
    category: 'material',
    source: 'material_submissions',
    action_type: 'material_submitted',
    title: `Mengajukan Materi: ${row.title}`,
    description: `${row.course_code || 'Course'} — Status: ${row.status || 'pending'} (${matLabel})`,
    status: resolveSubmissionStatus(row.status),
    occurred_at: toIsoOrNull(row.updated_at || row.created_at),
    meta: {
      course_code: row.course_code,
      material_type: row.material_type,
      reviewer_comment: row.reviewer_comment,
      admin_comment: row.admin_comment,
    },
  };
}

function mapOneReviewEvent(row) {
  const commentSuffix = row.reviewer_comment ? ` — ${row.reviewer_comment}` : '';
  return {
    id: `rev-${row.submission_id}`,
    category: 'material',
    source: 'material_submissions',
    action_type: 'material_reviewed',
    title: `Mereview Materi: ${row.title}`,
    description: `Keputusan: ${row.status || '-'}${commentSuffix}`,
    status: row.status === 'rejected' ? 'failed' : 'completed',
    occurred_at: toIsoOrNull(row.reviewed_at || row.updated_at),
    meta: { course_code: row.course_code, submitter_name: row.submitter_name, reviewer_comment: row.reviewer_comment },
  };
}

function mapStaffCoreEvents(sessionRows, courseRows, submissionRows, reviewRows) {
  return [
    ...sessionRows.map(mapOneStaffSessionEvent),
    ...courseRows.map(mapOneStaffCourseEvent),
    ...submissionRows.map(mapOneSubmissionEvent),
    ...reviewRows.map(mapOneReviewEvent),
  ];
}

function mapStaffOpsEvents(
  jobRows,
  notifRows,
  certIssuedRows,
  roleAuditRows,
  enrollDecisionRows,
  gradeReleaseRows,
  chatRows
) {
  const events = [];
  for (const row of jobRows) {
    const jobLabel = JOB_TYPE_LABELS[row.job_type] || row.job_type || 'Job';
    events.push({
      id: `job-${row.job_id}`,
      category: 'job',
      source: 'lms_admin_jobs',
      action_type: `job_${row.job_type || 'run'}`,
      title: `Antrean #${row.job_id}: ${jobLabel}`,
      description: `Status: ${row.status} · Diproses: ${row.processed_items || 0}/${row.total_items || 0} (Berhasil: ${row.success_count || 0}, Gagal: ${row.failure_count || 0})`,
      status: resolveJobEventStatus(row.status),
      occurred_at: toIsoOrNull(row.finished_at || row.started_at || row.created_at),
      meta: {
        job_id: row.job_id,
        job_type: row.job_type,
        status: row.status,
        success_count: row.success_count,
        failure_count: row.failure_count,
      },
    });
  }
  for (const row of notifRows) {
    const recipientSuffix = row.recipient_npk ? ` (${row.recipient_npk})` : ' (Broadcast)';
    events.push({
      id: `ntf-${row.notification_id}`,
      category: 'notification',
      source: 'lms_notifications',
      action_type: 'notification_sent',
      title: `Kirim Notifikasi: ${row.title}`,
      description: `Kategori: ${row.category || '-'} · Audiens: ${row.audience_role || '-'}${recipientSuffix}`,
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta: {
        category: row.category,
        priority: row.priority,
        audience_role: row.audience_role,
        recipient_npk: row.recipient_npk,
      },
    });
  }
  for (const row of certIssuedRows) {
    events.push({
      id: `cert-iss-${row.certificate_id}`,
      category: 'certificate',
      source: 'student_certificates',
      action_type: 'certificate_issued_by_staff',
      title: `Menerbitkan Sertifikat: ${row.certificate_no || '-'}`,
      description: `Untuk ${row.student_name || row.student_npk} (${row.student_npk}) — ${row.course_title || row.title}`,
      status: 'completed',
      occurred_at: toIsoOrNull(row.issued_at),
      meta: { student_npk: row.student_npk, student_name: row.student_name, course_title: row.course_title },
    });
  }
  for (const row of roleAuditRows) {
    events.push({
      id: `raud-${row.audit_id}`,
      category: 'system',
      source: 'lms_role_audit_logs',
      action_type: 'role_permission_updated',
      title: `Ubah Hak Akses Role: ${row.role_key}`,
      description: row.summary || 'Perubahan konfigurasi izin role.',
      status: 'warning',
      occurred_at: toIsoOrNull(row.created_at),
      meta: { role_key: row.role_key },
    });
  }
  for (const row of enrollDecisionRows) {
    events.push({
      id: `edec-${row.request_id}`,
      category: 'course',
      source: 'course_enrollment_requests',
      action_type: `enrollment_${row.status}`,
      title: `Keputusan Enrollment: ${row.status}`,
      description: `${row.student_npk || ''} ${row.student_name || ''} · ${row.course_code || row.title || ''}`.trim(),
      status: row.status === 'approved' ? 'completed' : 'failed',
      occurred_at: toIsoOrNull(row.decided_at || row.requested_at),
      meta: { decision_note: row.decision_note, course_code: row.course_code },
    });
  }
  for (const row of gradeReleaseRows) {
    events.push({
      id: `grel-${row.attempt_id}`,
      category: 'exam',
      source: 'course_quiz_attempts',
      action_type: 'grade_released',
      title: 'Publikasi Nilai Ujian',
      description: `${row.student_npk || ''} · ${row.quiz_title || 'Quiz'} (${row.course_code || '-'}) — Skor: ${row.score}`,
      status: 'completed',
      occurred_at: toIsoOrNull(row.released_at),
      meta: { student_npk: row.student_npk, score: row.score, course_code: row.course_code },
    });
  }
  for (const row of chatRows) {
    events.push({
      id: `chat-${row.message_id}`,
      category: 'chat',
      source: 'support_chat_messages',
      action_type: 'support_chat_reply',
      title: `Balas Live Chat: ${row.student_name || row.student_npk}`,
      description: String(row.message_text || '').slice(0, 180),
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta: { student_npk: row.student_npk },
    });
  }
  return events;
}

function buildStaffTimelineEvents({
  actRows,
  sessionRows,
  courseRows,
  submissionRows,
  reviewRows,
  jobRows,
  notifRows,
  certIssuedRows,
  forumThreads,
  forumReplies,
  roleAuditRows,
  enrollDecisionRows,
  gradeReleaseRows,
  chatRows,
}) {
  return [
    ...mapActivityLogEvents(actRows, 'Aktivitas staff tercatat.', 'Log Aktivitas Staff'),
    ...mapStaffCoreEvents(sessionRows, courseRows, submissionRows, reviewRows),
    ...mapStaffOpsEvents(
      jobRows,
      notifRows,
      certIssuedRows,
      roleAuditRows,
      enrollDecisionRows,
      gradeReleaseRows,
      chatRows
    ),
    ...mapForumEvents(forumThreads, forumReplies, false),
  ];
}

module.exports = {
  buildStaffTimelineEvents,
};
