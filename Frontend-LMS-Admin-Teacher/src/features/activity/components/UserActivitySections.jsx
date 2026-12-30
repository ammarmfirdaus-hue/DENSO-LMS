import { createElement, useState } from 'react';
import PropTypes from 'prop-types';
import {
  AlertTriangle,
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Cog,
  FileText,
  Layers,
  LogIn,
  MessageSquare,
} from 'lucide-react';
import StatusBadge from '../../../components/StatusBadge';
import { formatActivityDate } from '../utils/activityUtils';
import { formatReadingDuration, getCategoryMeta, normalizeViolationEntries } from '../utils/userActivityUtils';

function resolveStatusBadgeProps(status) {
  if (status === 'completed') return { status: 'completed', label: 'Selesai / Berhasil' };
  if (status === 'failed') return { status: 'failed', label: 'Gagal / Remedial' };
  if (status === 'warning') return { status: 'warning', label: 'Perlu Perhatian' };
  if (status === 'pending') return { status: 'pending', label: 'Menunggu' };
  if (status === 'in_progress') return { status: 'in_progress', label: 'Berjalan' };
  return null;
}

// Single expandable timeline event card displaying structured metadata & proctoring logs.
export function TimelineEventItem({ event }) {
  const [expanded, setExpanded] = useState(false);
  const meta = getCategoryMeta(event.category);
  const badgeProps = resolveStatusBadgeProps(event.status);
  const violations = normalizeViolationEntries(event.meta?.violation_logs);
  const hasExtraMeta = Boolean(
    violations.length > 0 ||
    event.meta?.grader_feedback ||
    event.meta?.feedback ||
    event.meta?.decision_note ||
    event.meta?.reviewer_comment ||
    event.meta?.admin_comment ||
    event.meta?.user_agent ||
    event.meta?.excerpt ||
    event.meta?.certificate_no
  );

  return (
    <div className="rounded-xl border border-outline/40 bg-surface-lowest p-3.5 transition hover:border-outline dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border ${meta.tone}`}>
          {createElement(meta.icon, { className: 'size-4', 'aria-hidden': 'true' })}
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide border ${meta.tone}`}
                >
                  {meta.label}
                </span>
                {badgeProps && <StatusBadge status={badgeProps.status} label={badgeProps.label} />}
                {event.meta?.course_code && (
                  <span className="rounded bg-surface-low px-1.5 py-0.5 font-mono text-[10px] font-bold text-on-surface dark:bg-[#242424]">
                    {event.meta.course_code}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm font-bold text-on-surface">{event.title}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted">
              <Clock className="size-3" aria-hidden="true" />
              <span>{event.occurred_at ? formatActivityDate(event.occurred_at) : '-'}</span>
            </div>
          </div>

          <p className="break-words text-xs leading-relaxed text-on-surface-variant">{event.description}</p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="font-mono text-[10px] text-muted">Sumber: {event.source}</span>
            {hasExtraMeta && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-primary hover:underline dark:text-red-400"
              >
                <span>{expanded ? 'Sembunyikan Detail' : 'Lihat Detail Tambahan'}</span>
                {expanded ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
              </button>
            )}
          </div>

          {expanded && hasExtraMeta && (
            <div className="mt-2 space-y-2 rounded-lg border border-outline/40 bg-surface-low/70 p-3 text-xs dark:border-[#3f3f3f] dark:bg-[#242424]/70">
              {event.meta?.grader_feedback && (
                <p>
                  <span className="font-semibold text-muted">Feedback Penilai:</span> {event.meta.grader_feedback}
                </p>
              )}
              {event.meta?.feedback && (
                <p>
                  <span className="font-semibold text-muted">Catatan Nilai:</span> {event.meta.feedback}
                </p>
              )}
              {event.meta?.decision_note && (
                <p>
                  <span className="font-semibold text-muted">Catatan Keputusan:</span> {event.meta.decision_note}
                </p>
              )}
              {event.meta?.reviewer_comment && (
                <p>
                  <span className="font-semibold text-muted">Komentar Reviewer:</span> {event.meta.reviewer_comment}
                </p>
              )}
              {event.meta?.admin_comment && (
                <p>
                  <span className="font-semibold text-muted">Komentar Admin:</span> {event.meta.admin_comment}
                </p>
              )}
              {event.meta?.certificate_no && (
                <p>
                  <span className="font-semibold text-muted">No. Sertifikat:</span>{' '}
                  <span className="font-mono font-semibold">{event.meta.certificate_no}</span>
                </p>
              )}
              {event.meta?.excerpt && (
                <p className="italic text-on-surface-variant">&ldquo;{event.meta.excerpt}&rdquo;</p>
              )}
              {event.meta?.user_agent && (
                <p className="break-all font-mono text-[11px] text-muted">UA: {event.meta.user_agent}</p>
              )}
              {violations.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50/80 p-2.5 dark:border-red-900/60 dark:bg-red-950/30">
                  <p className="mb-1.5 flex items-center gap-1.5 font-bold text-red-700 dark:text-red-300">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    Log Pelanggaran Proctoring ({violations.length})
                  </p>
                  <ul className="space-y-1 text-[11px] text-red-800 dark:text-red-200">
                    {violations.map((v) => (
                      <li key={v.id} className="flex flex-wrap justify-between gap-2">
                        <span>• {v.label}</span>
                        {v.time && <span className="font-mono opacity-80">{formatActivityDate(v.time)}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

TimelineEventItem.propTypes = {
  event: PropTypes.object.isRequired,
};

function EmptyTabNotice({ message }) {
  return (
    <div className="rounded-xl border border-dashed border-outline/60 px-6 py-10 text-center text-xs text-muted dark:border-[#3f3f3f]">
      {message}
    </div>
  );
}

EmptyTabNotice.propTypes = {
  message: PropTypes.string.isRequired,
};

function ForumActivityList({ forum = [] }) {
  if (!forum.length) return null;
  return (
    <div className="space-y-2">
      <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
        <MessageSquare className="size-3.5" aria-hidden="true" /> Aktivitas Forum ({forum.length})
      </h4>
      <div className="divide-y divide-outline/30 rounded-xl border border-outline/40 dark:divide-[#2e2e2e] dark:border-[#2e2e2e]">
        {forum.map((f) => (
          <div key={f.id} className="p-3 text-xs">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-semibold text-on-surface">{f.title}</span>
              <span className="text-[11px] text-muted">{f.created_at ? formatActivityDate(f.created_at) : '-'}</span>
            </div>
            <p className="mt-1 text-on-surface-variant">{f.excerpt}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

ForumActivityList.propTypes = {
  forum: PropTypes.array,
};

export function StudentExamsTab({ exams }) {
  const attempts = exams?.attempts || [];
  const sessions = exams?.sessions || [];
  if (!attempts.length && !sessions.length) {
    return <EmptyTabNotice message="Belum ada riwayat ujian, quiz, atau sesi proctoring untuk student ini." />;
  }

  return (
    <div className="space-y-5">
      {attempts.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
            Hasil Ujian &amp; Quiz ({attempts.length})
          </h4>
          <div className="overflow-x-auto rounded-xl border border-outline/40 dark:border-[#2e2e2e]">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-surface-low/80 text-[10px] font-bold uppercase tracking-wider text-muted dark:bg-[#242424]">
                <tr>
                  <th className="px-3.5 py-2.5">Ujian / Course</th>
                  <th className="px-3 py-2.5 text-center">Skor</th>
                  <th className="px-3 py-2.5 text-center">Benar</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                  <th className="px-3 py-2.5 text-center">Pelanggaran</th>
                  <th className="px-3.5 py-2.5">Waktu Submit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline/30 dark:divide-[#2e2e2e]">
                {attempts.map((a) => {
                  const passed = a.score >= a.passing_score;
                  return (
                    <tr key={a.attempt_id}>
                      <td className="px-3.5 py-2.5">
                        <p className="font-bold text-on-surface">{a.quiz_title}</p>
                        <p className="font-mono text-[11px] text-muted">
                          {a.course_code || '-'} · {a.quiz_type}
                          {a.is_auto_submit ? ' · Auto-Submit' : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-sm font-bold text-on-surface">{a.score}</td>
                      <td className="px-3 py-2.5 text-center font-mono">
                        {a.correct_count}/{a.total_questions}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <StatusBadge status={passed ? 'passed' : 'remedial'} label={passed ? 'Lulus' : 'Remedial'} />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {a.violation_count > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 font-mono text-[11px] font-bold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                            <AlertTriangle className="size-3" /> {a.violation_count}
                          </span>
                        ) : (
                          <span className="text-muted">0</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-muted">
                        {a.submitted_at ? formatActivityDate(a.submitted_at) : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sessions.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
            Sesi Pengerjaan &amp; Log Proctoring ({sessions.length})
          </h4>
          <div className="space-y-2.5">
            {sessions.map((s) => {
              const violations = normalizeViolationEntries(s.violation_logs);
              return (
                <div
                  key={`${s.session_token}-${s.started_at}`}
                  className="rounded-xl border border-outline/40 bg-surface-low/40 p-3.5 text-xs dark:border-[#2e2e2e] dark:bg-[#242424]/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-on-surface">{s.quiz_title}</span>
                      <span className="ml-2 font-mono text-[11px] text-muted">{s.course_code || '-'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={s.status === 'submitted' ? 'completed' : 'pending'} label={s.status} />
                      {s.violation_count > 0 && (
                        <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                          <AlertTriangle className="size-3" /> {s.violation_count} Pelanggaran
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-muted">
                    Mulai: {s.started_at ? formatActivityDate(s.started_at) : '-'} · Batas:{' '}
                    {s.expires_at ? formatActivityDate(s.expires_at) : '-'}
                  </p>
                  {violations.length > 0 && (
                    <ul className="mt-2 space-y-1 rounded-lg border border-red-200/80 bg-red-50/70 p-2.5 text-[11px] text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
                      {violations.map((v) => (
                        <li key={v.id} className="flex flex-wrap justify-between gap-2">
                          <span>• {v.label}</span>
                          {v.time && <span className="font-mono opacity-80">{formatActivityDate(v.time)}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

StudentExamsTab.propTypes = {
  exams: PropTypes.object,
};

export function StudentCoursesMaterialsTab({ courses = [], materials = [] }) {
  if (!courses.length && !materials.length) {
    return <EmptyTabNotice message="Belum ada course yang diikuti atau materi yang dibuka oleh student ini." />;
  }

  return (
    <div className="space-y-5">
      {courses.length > 0 && (
        <div className="space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
            <BookOpen className="size-3.5" /> Course Diikuti ({courses.length})
          </h4>
          <div className="overflow-x-auto rounded-xl border border-outline/40 dark:border-[#2e2e2e]">
            <table className="w-full min-w-[660px] text-left text-xs">
              <thead className="bg-surface-low/80 text-[10px] font-bold uppercase tracking-wider text-muted dark:bg-[#242424]">
                <tr>
                  <th className="px-3.5 py-2.5">Course</th>
                  <th className="px-3 py-2.5 text-center">Progres</th>
                  <th className="px-3 py-2.5 text-center">Nilai</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                  <th className="px-3.5 py-2.5">Terakhir Dibuka</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline/30 dark:divide-[#2e2e2e]">
                {courses.map((c) => (
                  <tr key={c.enrollment_id}>
                    <td className="px-3.5 py-2.5">
                      <p className="font-bold text-on-surface">{c.title}</p>
                      <p className="font-mono text-[11px] text-muted">
                        {c.course_code} · {c.category || '-'}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-bold">{Math.round(c.progress)}%</td>
                    <td className="px-3 py-2.5 text-center font-mono">{c.score ?? c.quiz_score ?? '-'}</td>
                    <td className="px-3 py-2.5 text-center">
                      <StatusBadge
                        status={c.enrollment_status === 'completed' ? 'completed' : 'in_progress'}
                        label={c.enrollment_status}
                      />
                    </td>
                    <td className="px-3.5 py-2.5 text-muted">
                      {c.opened_at || c.updated_at ? formatActivityDate(c.opened_at || c.updated_at) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {materials.length > 0 && (
        <div className="space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
            <FileText className="size-3.5" /> Materi Dibuka &amp; Durasi Baca ({materials.length})
          </h4>
          <div className="overflow-x-auto rounded-xl border border-outline/40 dark:border-[#2e2e2e]">
            <table className="w-full min-w-[660px] text-left text-xs">
              <thead className="bg-surface-low/80 text-[10px] font-bold uppercase tracking-wider text-muted dark:bg-[#242424]">
                <tr>
                  <th className="px-3.5 py-2.5">Materi</th>
                  <th className="px-3 py-2.5">Tipe</th>
                  <th className="px-3 py-2.5 text-center">Durasi Baca</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                  <th className="px-3.5 py-2.5">Aktivitas Terakhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline/30 dark:divide-[#2e2e2e]">
                {materials.map((m) => (
                  <tr key={m.progress_id}>
                    <td className="px-3.5 py-2.5">
                      <p className="font-semibold text-on-surface">{m.material_title}</p>
                      <p className="font-mono text-[11px] text-muted">
                        {m.course_code || '-'} {m.session_title ? `/ ${m.session_title}` : ''}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 uppercase text-muted">{m.material_type || '-'}</td>
                    <td className="px-3 py-2.5 text-center font-mono">{formatReadingDuration(m.reading_seconds)}</td>
                    <td className="px-3 py-2.5 text-center">
                      <StatusBadge
                        status={m.progress_status === 'completed' ? 'completed' : 'in_progress'}
                        label={m.progress_status}
                      />
                    </td>
                    <td className="px-3.5 py-2.5 text-muted">
                      {m.last_active_at ? formatActivityDate(m.last_active_at) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

StudentCoursesMaterialsTab.propTypes = {
  courses: PropTypes.array,
  materials: PropTypes.array,
};

export function StudentExtrasTab({ certificates = [], scorm = [], forum = [], requests = [] }) {
  if (!certificates.length && !scorm.length && !forum.length && !requests.length) {
    return (
      <EmptyTabNotice message="Belum ada sertifikat, riwayat SCORM, pengajuan enrollment, atau aktivitas forum." />
    );
  }

  return (
    <div className="space-y-5">
      {certificates.length > 0 && (
        <div className="space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
            <Award className="size-3.5" /> Sertifikat Diraih ({certificates.length})
          </h4>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {certificates.map((cert) => (
              <div
                key={cert.certificate_id}
                className="rounded-xl border border-outline/40 bg-surface-low/40 p-3 text-xs dark:border-[#2e2e2e] dark:bg-[#242424]/40"
              >
                <p className="font-bold text-on-surface">{cert.course_title}</p>
                <p className="mt-0.5 font-mono text-[11px] text-primary dark:text-red-400">{cert.certificate_no}</p>
                <p className="mt-1 text-[11px] text-muted">
                  Diterbitkan: {cert.issued_at ? formatActivityDate(cert.issued_at) : '-'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {scorm.length > 0 && (
        <div className="space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
            <Layers className="size-3.5" /> Interaksi SCORM ({scorm.length})
          </h4>
          <div className="divide-y divide-outline/30 rounded-xl border border-outline/40 dark:divide-[#2e2e2e] dark:border-[#2e2e2e]">
            {scorm.map((s) => (
              <div key={s.attempt_id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                <div>
                  <p className="font-semibold text-on-surface">{s.package_title}</p>
                  <p className="text-[11px] text-muted">
                    Status: {s.lesson_status || '-'} · Skor: {s.score_raw ?? '-'}/{s.score_max ?? 100} · Waktu:{' '}
                    {s.total_time || '-'}
                  </p>
                </div>
                <span className="text-[11px] text-muted">{s.updated_at ? formatActivityDate(s.updated_at) : '-'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {requests.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
            Pengajuan Enrollment ({requests.length})
          </h4>
          <div className="divide-y divide-outline/30 rounded-xl border border-outline/40 dark:divide-[#2e2e2e] dark:border-[#2e2e2e]">
            {requests.map((r) => (
              <div key={r.request_id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                <div>
                  <p className="font-semibold text-on-surface">
                    {r.course_code} — {r.title}
                  </p>
                  <p className="text-[11px] text-muted">
                    Tipe: {r.request_type}
                    {r.decision_note ? ` · ${r.decision_note}` : ''}
                  </p>
                </div>
                <StatusBadge status={r.status} label={r.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      <ForumActivityList forum={forum} />
    </div>
  );
}

StudentExtrasTab.propTypes = {
  certificates: PropTypes.array,
  scorm: PropTypes.array,
  forum: PropTypes.array,
  requests: PropTypes.array,
};

export function StaffCoursesReviewsTab({ courses = [], submissions = [] }) {
  if (!courses.length && !submissions.length) {
    return <EmptyTabNotice message="Belum ada course atau pengajuan/review materi untuk pengguna ini." />;
  }

  return (
    <div className="space-y-5">
      {courses.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
            Course Diampu / Dibuat / Direview ({courses.length})
          </h4>
          <div className="divide-y divide-outline/30 rounded-xl border border-outline/40 dark:divide-[#2e2e2e] dark:border-[#2e2e2e]">
            {courses.map((c) => (
              <div key={c.course_id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                <div>
                  <p className="font-bold text-on-surface">{c.title}</p>
                  <p className="font-mono text-[11px] text-muted">
                    {c.course_code} · {c.category || '-'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={c.review_status} label={c.review_status} />
                  <span className="text-[11px] text-muted">
                    {c.updated_at ? formatActivityDate(c.updated_at) : '-'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {submissions.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
            Riwayat Pengajuan &amp; Review Materi ({submissions.length})
          </h4>
          <div className="divide-y divide-outline/30 rounded-xl border border-outline/40 dark:divide-[#2e2e2e] dark:border-[#2e2e2e]">
            {submissions.map((s) => (
              <div key={s.id} className="p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-on-surface">
                    [{s.role_action}] {s.title}
                  </span>
                  <StatusBadge status={s.status} label={s.status} />
                </div>
                <p className="mt-0.5 text-[11px] text-muted">
                  {s.course_code || '-'} · {s.occurred_at ? formatActivityDate(s.occurred_at) : '-'}
                </p>
                {s.note && <p className="mt-1 text-on-surface-variant">{s.note}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

StaffCoursesReviewsTab.propTypes = {
  courses: PropTypes.array,
  submissions: PropTypes.array,
};

export function StaffSessionsTab({ sessions = [] }) {
  if (!sessions.length) {
    return <EmptyTabNotice message="Belum ada riwayat sesi login yang tercatat untuk pengguna ini." />;
  }

  return (
    <div className="space-y-2">
      <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
        <LogIn className="size-3.5" /> Riwayat Sesi Login ({sessions.length})
      </h4>
      <div className="overflow-x-auto rounded-xl border border-outline/40 dark:border-[#2e2e2e]">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead className="bg-surface-low/80 text-[10px] font-bold uppercase tracking-wider text-muted dark:bg-[#242424]">
            <tr>
              <th className="px-3.5 py-2.5">Perangkat</th>
              <th className="px-3 py-2.5">Alamat IP</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Login</th>
              <th className="px-3.5 py-2.5">Aktivitas Terakhir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline/30 dark:divide-[#2e2e2e]">
            {sessions.map((s) => (
              <tr key={s.session_id}>
                <td className="px-3.5 py-2.5 font-semibold text-on-surface">{s.device}</td>
                <td className="px-3 py-2.5 font-mono">{s.ip_address || '-'}</td>
                <td className="px-3 py-2.5">
                  <StatusBadge
                    status={s.revoked_at ? 'closed' : 'active'}
                    label={s.revoked_at ? s.revoked_reason || 'Berakhir' : 'Aktif'}
                  />
                </td>
                <td className="px-3 py-2.5 text-muted">{s.created_at ? formatActivityDate(s.created_at) : '-'}</td>
                <td className="px-3.5 py-2.5 text-muted">
                  {s.last_used_at ? formatActivityDate(s.last_used_at) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

StaffSessionsTab.propTypes = {
  sessions: PropTypes.array,
};

export function StaffJobsNotificationsTab({ jobs = [], notifications = [], forum = [] }) {
  if (!jobs.length && !notifications.length && !forum.length) {
    return <EmptyTabNotice message="Belum ada antrean job, notifikasi terkirim, atau aktivitas forum." />;
  }

  return (
    <div className="space-y-5">
      {jobs.length > 0 && (
        <div className="space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
            <Cog className="size-3.5" /> Antrean Background Job ({jobs.length})
          </h4>
          <div className="divide-y divide-outline/30 rounded-xl border border-outline/40 dark:divide-[#2e2e2e] dark:border-[#2e2e2e]">
            {jobs.map((j) => (
              <div key={j.job_id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                <div>
                  <p className="font-bold text-on-surface">
                    #{j.job_id} · {j.job_type}
                  </p>
                  <p className="text-[11px] text-muted">
                    Item: {j.processed_items}/{j.total_items} (Sukses: {j.success_count}, Gagal: {j.failure_count})
                  </p>
                </div>
                <StatusBadge status={j.status === 'completed' ? 'completed' : 'warning'} label={j.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {notifications.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
            Notifikasi Dikirim ({notifications.length})
          </h4>
          <div className="divide-y divide-outline/30 rounded-xl border border-outline/40 dark:divide-[#2e2e2e] dark:border-[#2e2e2e]">
            {notifications.map((n) => (
              <div key={n.notification_id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                <div>
                  <p className="font-semibold text-on-surface">{n.title}</p>
                  <p className="text-[11px] text-muted">
                    {n.category} · Audiens: {n.audience_role}
                    {n.recipient_npk ? ` (${n.recipient_npk})` : ''}
                  </p>
                </div>
                <span className="text-[11px] text-muted">{n.created_at ? formatActivityDate(n.created_at) : '-'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <ForumActivityList forum={forum} />
    </div>
  );
}

StaffJobsNotificationsTab.propTypes = {
  jobs: PropTypes.array,
  notifications: PropTypes.array,
  forum: PropTypes.array,
};
