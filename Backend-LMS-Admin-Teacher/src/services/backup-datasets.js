// Shared allowlist for backup export and restore. Never accept table names directly from clients.
const BACKUP_DATASETS = Object.freeze({
  departments: { table: 'departments', keys: ['department_id'] },
  positions: { table: 'positions', keys: ['position_id'] },
  plants: { table: 'plants', keys: ['plant_id'] },
  employees: { table: 'employee_accounts', keys: ['employee_npk'] },
  students: { table: 'student_accounts', keys: ['npk'], source: 'mysql' },
  courses: { table: 'courses', keys: ['course_id'] },
  courseTargetStudents: { table: 'course_target_students', keys: ['id'] },
  courseReviewLinks: { table: 'course_review_links', keys: ['link_id'] },
  sessions: { table: 'course_sessions', keys: ['session_id'] },
  materials: { table: 'course_materials', keys: ['material_id'] },
  submissions: { table: 'material_submissions', keys: ['submission_id'] },
  reviewLinks: { table: 'material_review_links', keys: ['review_link_id'] },
  enrollments: { table: 'student_progress_snapshots', keys: ['snapshot_id'] },
  studentCertificates: { table: 'student_certificates', keys: ['certificate_id'] },
  forumSessionSettings: { table: 'forum_session_settings', keys: ['setting_id'] },
  forumThreads: { table: 'forum_threads', keys: ['thread_id'] },
  forumReplies: { table: 'forum_replies', keys: ['reply_id'] },
  forumLikes: { table: 'forum_likes', keys: ['like_id'] },
  notifications: { table: 'lms_notifications', keys: ['notification_id'] },
  supportChatMessages: { table: 'support_chat_messages', keys: ['message_id'] },
  activity: { table: 'activity_logs', keys: ['activity_id'] },
  dashboardDailySnapshots: { table: 'dashboard_daily_snapshots', keys: ['snapshot_id'] },
  settings: { table: 'lms_system_settings', keys: ['setting_key'] },
  roleDefinitions: { table: 'lms_role_definitions', keys: ['role_key'] },
  rolePermissions: { table: 'lms_role_permissions', keys: ['role_key', 'permission_key'] }
});

// Quotes an allowlisted SQL Server identifier, rejecting anything outside [A-Za-z_][A-Za-z0-9_]*.
function quoteBackupIdentifier(value) {
  if (typeof value !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) {
    throw new Error('Identifier backup tidak valid.');
  }
  return `[${value}]`;
}

module.exports = { BACKUP_DATASETS, quoteBackupIdentifier };
