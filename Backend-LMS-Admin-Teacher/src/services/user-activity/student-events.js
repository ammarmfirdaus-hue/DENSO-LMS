const {
  MATERIAL_TYPE_LABELS,
  QUIZ_TYPE_LABELS,
  toTimestamp,
  toIsoOrNull,
  parseJsonSafe,
  formatDurationSeconds,
  extractVerbLabel,
} = require('./helpers');

function mapActivityLogEvents(actRows, fallbackDesc, sourceLabel) {
  return actRows.map((row) => {
    const typeText = String(row.activity_type || '').toLowerCase();
    return {
      id: `act-${row.activity_id}`,
      category: typeText.includes('login') ? 'auth' : 'system',
      source: 'activity_logs',
      action_type: row.activity_type || 'activity',
      title: row.activity_type || fallbackDesc,
      description: row.description || fallbackDesc,
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta: { source_label: sourceLabel },
    };
  });
}

function mapForumEvents(forumThreads, forumReplies, includeExcerpt = false) {
  const threadEvents = forumThreads.map((row) => {
    const meta = { course_code: row.course_code, session_code: row.session_code };
    if (includeExcerpt) meta.excerpt = String(row.body || '').slice(0, 200);
    return {
      id: `fth-${row.thread_id}`,
      category: 'forum',
      source: 'forum_threads',
      action_type: 'forum_thread_created',
      title: 'Membuat Thread Diskusi',
      description: `[${row.course_code || 'Forum'}] ${row.title || 'Diskusi'}`,
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta,
    };
  });
  const replyEvents = forumReplies.map((row) => {
    const meta = { thread_id: row.thread_id };
    if (includeExcerpt) meta.excerpt = String(row.body || '').slice(0, 240);
    return {
      id: `frp-${row.reply_id}`,
      category: 'forum',
      source: 'forum_replies',
      action_type: 'forum_reply_created',
      title: 'Membalas Diskusi Forum',
      description: String(row.body || '').slice(0, 180) || 'Balasan diskusi tercatat.',
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta,
    };
  });
  return [...threadEvents, ...replyEvents];
}

function resolveEnrollmentRequestStatus(status) {
  if (status === 'approved') return 'completed';
  if (status === 'rejected') return 'failed';
  return 'pending';
}

function mapOneEnrollmentEvents(row) {
  const events = [];
  const courseLabel = row.course_code ? `${row.course_code} — ${row.title}` : row.title;
  if (row.created_at) {
    events.push({
      id: `enroll-create-${row.enrollment_id}`,
      category: 'course',
      source: 'course_enrollments',
      action_type: 'course_enrolled',
      title: 'Terdaftar di Course',
      description: `Terdaftar pada course ${courseLabel}.`,
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta: { course_code: row.course_code, course_title: row.title, category: row.category },
    });
  }
  if (row.opened_at) {
    const pct = Math.round(Number(row.progress || 0));
    events.push({
      id: `enroll-open-${row.enrollment_id}`,
      category: 'course',
      source: 'course_enrollments',
      action_type: 'course_opened',
      title: 'Membuka Course',
      description: `Membuka halaman course ${courseLabel} (Progres: ${pct}%).`,
      status: row.enrollment_status === 'completed' ? 'completed' : 'in_progress',
      occurred_at: toIsoOrNull(row.opened_at),
      meta: { course_code: row.course_code, progress: Number(row.progress || 0), score: row.score },
    });
  }
  if (row.completed_at) {
    const scoreSuffix = row.score != null ? ` dengan nilai akhir ${row.score}` : '';
    events.push({
      id: `enroll-done-${row.enrollment_id}`,
      category: 'course',
      source: 'course_enrollments',
      action_type: 'course_completed',
      title: 'Menyelesaikan Course',
      description: `Menyelesaikan course ${courseLabel}${scoreSuffix}.`,
      status: 'completed',
      occurred_at: toIsoOrNull(row.completed_at),
      meta: {
        course_code: row.course_code,
        score: row.score,
        quiz_score: row.quiz_score,
        feedback: row.grade_feedback,
      },
    });
  }
  const gradedDiff =
    row.graded_at && (!row.completed_at || toTimestamp(row.graded_at) !== toTimestamp(row.completed_at));
  if (gradedDiff) {
    const feedbackPart = row.grade_feedback ? ` (${row.grade_feedback})` : '';
    events.push({
      id: `enroll-graded-${row.enrollment_id}`,
      category: 'exam',
      source: 'course_enrollments',
      action_type: 'course_graded',
      title: 'Nilai Course Diperbarui',
      description: `Nilai course ${courseLabel}: ${row.score ?? '-'}${feedbackPart}`.trim(),
      status: Number(row.score || 0) >= 75 ? 'completed' : 'warning',
      occurred_at: toIsoOrNull(row.graded_at),
      meta: {
        course_code: row.course_code,
        score: row.score,
        quiz_score: row.quiz_score,
        feedback: row.grade_feedback,
      },
    });
  }
  return events;
}

function mapOneRequestEvent(row) {
  const courseLabel = row.course_code ? `${row.course_code} — ${row.title}` : `Course #${row.course_id}`;
  const notePart = row.request_note ? ` — Catatan: ${row.request_note}` : '';
  const actionLabel = row.request_type === 'unenroll' ? 'Batal Course' : 'Daftar Course';
  return {
    id: `req-${row.request_id}`,
    category: 'course',
    source: 'course_enrollment_requests',
    action_type: `enrollment_${row.status || 'pending'}`,
    title: `Pengajuan ${actionLabel}`,
    description: `Status: ${row.status || 'pending'} untuk ${courseLabel}${notePart}`,
    status: resolveEnrollmentRequestStatus(row.status),
    occurred_at: toIsoOrNull(row.decided_at || row.requested_at),
    meta: { course_code: row.course_code, decision_by: row.decision_by_npk, decision_note: row.decision_note },
  };
}

function mapStudentEnrollmentEvents(enrollRows, requestRows) {
  return [...enrollRows.flatMap(mapOneEnrollmentEvents), ...requestRows.map(mapOneRequestEvent)];
}

function mapStudentMaterialEvents(matRows) {
  const events = [];
  for (const row of matRows) {
    const matType = MATERIAL_TYPE_LABELS[row.material_type] || row.material_type || 'Materi';
    const courseLabel = row.course_code || 'Course';
    const durationText = formatDurationSeconds(row.reading_seconds);
    const sessionPart = row.session_title ? ` / ${row.session_title}` : '';
    if (row.opened_at) {
      events.push({
        id: `mat-open-${row.progress_id}`,
        category: 'material',
        source: 'material_progress',
        action_type: 'material_opened',
        title: `Membuka Materi (${matType})`,
        description: `${row.material_title || 'Materi'} · ${courseLabel}${sessionPart} (Durasi baca: ${durationText})`,
        status: row.progress_status === 'completed' ? 'completed' : 'in_progress',
        occurred_at: toIsoOrNull(row.opened_at),
        meta: {
          course_code: row.course_code,
          material_type: row.material_type,
          reading_seconds: Number(row.reading_seconds || 0),
          progress_status: row.progress_status,
        },
      });
    }
    if (row.completed_at) {
      events.push({
        id: `mat-done-${row.progress_id}`,
        category: 'material',
        source: 'material_progress',
        action_type: 'material_completed',
        title: `Menyelesaikan Materi (${matType})`,
        description: `${row.material_title || 'Materi'} · ${courseLabel} — selesai setelah ${durationText}.`,
        status: 'completed',
        occurred_at: toIsoOrNull(row.completed_at),
        meta: {
          course_code: row.course_code,
          material_type: row.material_type,
          reading_seconds: Number(row.reading_seconds || 0),
        },
      });
    }
  }
  return events;
}

function mapOneQuizSessionEvent(row) {
  const qLabel = QUIZ_TYPE_LABELS[row.quiz_type] || 'Ujian / Quiz';
  const violationCount = Number(row.violation_count || 0);
  const parsedLogs = parseJsonSafe(row.violation_logs, []);
  const violationBadge = violationCount > 0 ? ` (${violationCount} Pelanggaran)` : '';
  const coursePart = row.course_code ? ` · ${row.course_code}` : '';
  const violationText = violationCount > 0 ? `, terdeteksi ${violationCount} pelanggaran proctoring.` : '.';
  let sessionStatus = 'in_progress';
  if (violationCount > 0) sessionStatus = 'warning';
  else if (row.status === 'submitted') sessionStatus = 'completed';
  return {
    id: `qses-${row.session_token}`,
    category: 'exam',
    source: 'course_quiz_attempt_sessions',
    action_type: violationCount > 0 ? 'quiz_violation' : 'quiz_started',
    title: `Memulai ${qLabel}${violationBadge}`,
    description: `${row.quiz_title || qLabel}${coursePart} — Status sesi: ${row.status || 'active'}${violationText}`,
    status: sessionStatus,
    occurred_at: toIsoOrNull(row.started_at || row.created_at),
    meta: {
      quiz_title: row.quiz_title,
      quiz_type: row.quiz_type,
      course_code: row.course_code,
      violation_count: violationCount,
      violation_logs: Array.isArray(parsedLogs) ? parsedLogs : [],
      expires_at: toIsoOrNull(row.expires_at),
    },
  };
}

function mapOneQuizAttemptEvent(row) {
  const qLabel = QUIZ_TYPE_LABELS[row.quiz_type] || 'Ujian / Quiz';
  const passing = Number(row.passing_score ?? 75);
  const passed = Number(row.score || 0) >= passing;
  const autoLabel = row.is_auto_submit ? ' [Auto-Submit]' : '';
  const vCount = Number(row.violation_count || 0);
  const coursePart = row.course_code ? ` · ${row.course_code}` : '';
  const vSuffix = vCount > 0 ? `, ${vCount} pelanggaran` : '';
  return {
    id: `qatt-${row.attempt_id}`,
    category: 'exam',
    source: 'course_quiz_attempts',
    action_type: 'quiz_submitted',
    title: `Submit ${qLabel}${autoLabel}`,
    description: `${row.quiz_title || qLabel}${coursePart} — Skor: ${row.score} (${row.correct_count}/${row.total_questions} benar, KKM ${passing})${vSuffix}`,
    status: passed ? 'completed' : 'failed',
    occurred_at: toIsoOrNull(row.submitted_at),
    meta: {
      quiz_title: row.quiz_title,
      quiz_type: row.quiz_type,
      course_code: row.course_code,
      score: Number(row.score || 0),
      passing_score: passing,
      correct_count: Number(row.correct_count || 0),
      total_questions: Number(row.total_questions || 0),
      is_auto_submit: Boolean(row.is_auto_submit),
      violation_count: vCount,
      score_released: Boolean(row.score_released),
      released_by: row.released_by,
      grader_feedback: row.grader_feedback,
    },
  };
}

function mapStudentExamEvents(sessionRows, attemptRows) {
  return [...sessionRows.map(mapOneQuizSessionEvent), ...attemptRows.map(mapOneQuizAttemptEvent)];
}

function mapStudentStandardsAndSocialEvents(scormRows, xapiRows, certRows, chatRows) {
  const events = [];
  for (const row of scormRows) {
    const pkgTitle = row.package_title || `Paket #${row.package_id}`;
    const lessonStatus = String(row.lesson_status || '').toLowerCase();
    events.push({
      id: `scorm-${row.attempt_id}`,
      category: 'scorm',
      source: 'scorm_attempts',
      action_type: 'scorm_progress',
      title: `Interaksi SCORM: ${pkgTitle}`,
      description: `Status: ${row.lesson_status || '-'} · Skor: ${row.score_raw ?? '-'} / ${row.score_max ?? 100} · Waktu: ${row.total_time || '-'}`,
      status: lessonStatus === 'passed' || lessonStatus === 'completed' ? 'completed' : 'in_progress',
      occurred_at: toIsoOrNull(row.updated_at),
      meta: {
        lesson_status: row.lesson_status,
        score_raw: row.score_raw,
        score_max: row.score_max,
        total_time: row.total_time,
      },
    });
  }
  for (const row of xapiRows) {
    const verb = extractVerbLabel(row.verb_id);
    const result = parseJsonSafe(row.result_json, {});
    const scorePart = result?.score?.raw != null ? ` · Skor: ${result.score.raw}` : '';
    let xapiStatus = 'info';
    if (result?.success === false) xapiStatus = 'failed';
    else if (result?.completion) xapiStatus = 'completed';
    events.push({
      id: `xapi-${row.statement_id}`,
      category: 'scorm',
      source: 'xapi_statements',
      action_type: `xapi_${verb}`,
      title: `xAPI: ${verb}`,
      description: `Objek: ${row.object_id || '-'}${scorePart}`,
      status: xapiStatus,
      occurred_at: toIsoOrNull(row.recorded_at),
      meta: { verb_id: row.verb_id, object_id: row.object_id, result },
    });
  }
  for (const row of certRows) {
    events.push({
      id: `cert-${row.certificate_id}`,
      category: 'certificate',
      source: 'student_certificates',
      action_type: 'certificate_issued',
      title: 'Sertifikat Diterbitkan',
      description: `${row.certificate_no || '-'} · ${row.course_title || row.title || 'Sertifikat'}`,
      status: 'completed',
      occurred_at: toIsoOrNull(row.issued_at),
      meta: {
        certificate_no: row.certificate_no,
        award_type: row.award_type,
        issued_by_name: row.issued_by_name,
        expires_at: toIsoOrNull(row.expires_at),
      },
    });
  }
  for (const row of chatRows) {
    events.push({
      id: `chat-${row.message_id}`,
      category: 'chat',
      source: 'support_chat_messages',
      action_type: 'support_chat_message',
      title: row.sender_role === 'student' ? 'Mengirim Pesan Live Chat' : 'Balasan Live Chat Admin',
      description: String(row.message_text || '').slice(0, 200) || 'Pesan chat bantuan.',
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta: { sender_name: row.sender_name, sender_role: row.sender_role, is_read: Boolean(row.is_read) },
    });
  }
  return events;
}

function buildStudentTimelineEvents({
  actRows,
  enrollRows,
  requestRows,
  matRows,
  attemptRows,
  sessionRows,
  scormRows,
  xapiRows,
  forumThreads,
  forumReplies,
  certRows,
  chatRows,
}) {
  return [
    ...mapActivityLogEvents(actRows, 'Aktivitas tercatat pada portal student.', 'Log Aktivitas Student'),
    ...mapStudentEnrollmentEvents(enrollRows, requestRows),
    ...mapStudentMaterialEvents(matRows),
    ...mapStudentExamEvents(sessionRows, attemptRows),
    ...mapStudentStandardsAndSocialEvents(scormRows, xapiRows, certRows, chatRows),
    ...mapForumEvents(forumThreads, forumReplies, true),
  ];
}

module.exports = {
  mapActivityLogEvents,
  mapForumEvents,
  buildStudentTimelineEvents,
};
