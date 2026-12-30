import PropTypes from 'prop-types';
import { Check, ClipboardCheck, Eye, FileText, HelpCircle, PlayCircle, Users, X } from 'lucide-react';
import ProgressiveImage from '../../../components/ProgressiveImage';
import StatusBadge from '../../../components/StatusBadge';
import { resolveQuizImageUrl } from '../../quizzes/components/PostTestEditor';
import { MaterialPreviewRenderer, roleLabel, statusLabel } from '../utils/reviewerUtils';

const SESSION_CATEGORY_META = {
  pretest: {
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    label: 'Pretest',
    emptyText: 'Belum ada soal Pretest pada sesi ini.',
  },
  posttest: {
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    label: 'Posttest',
    emptyText: 'Terhubung ke Post Test (Tahap Akhir Course).',
  },
  modul: {
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-700',
    label: 'Modul',
    emptyText: 'Belum ada materi pada sesi ini.',
  },
};

// Detailed reviewer workspace showing course metadata, sessions, module/post-test quizzes, and approval controls.
export default function ReviewerCourseDetail({
  overview,
  activeMaterial,
  setActiveMaterial,
  onPreviewMaterial,
  fileUrl,
  comment,
  setComment,
  busy,
  onDecide,
}) {
  const course = overview?.course;
  const sessions = overview?.sessions || [];
  const targetStudents = overview?.targetStudents || [];
  const quiz = overview?.quiz;
  const moduleQuizzes = overview?.moduleQuizzes || {};

  if (!course) {
    return (
      <section className="dls-card-surface min-w-0 overflow-hidden rounded-xl">
        <div className="grid min-h-64 place-items-center p-8 text-center">
          <div>
            <ClipboardCheck className="mx-auto size-10 text-muted/60" />
            <h2 className="mt-3 text-base font-bold text-on-surface">Pilih course untuk ditinjau</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
              Klik salah satu course di sebelah kiri untuk meninjau seluruh sesi, materi, dan Post Test.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const senderName = course.submitted_by_name || course.created_by_name || 'Pengelola LMS';
  const senderNpk = course.updated_by || course.created_by || '';
  const senderRole = roleLabel(course.submitted_by_role || course.created_by_role);

  return (
    <section className="dls-card-surface min-w-0 overflow-hidden rounded-xl">
      <div className="space-y-6 p-6">
        <div className="border-b border-outline pb-5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted">
            <span className="font-mono font-semibold text-primary">{course.course_code}</span>
            <span>·</span>
            <span>{course.category === 'Pilihan' ? 'Opsional (Catalog)' : 'Mandatory (My Course)'}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5" />
              {course.enrollment_scope === 'specific' ? `Specific (${targetStudents.length} student)` : 'All Student'}
            </span>
            <StatusBadge
              status={course.review_status}
              label={statusLabel[course.review_status] || course.review_status}
            />
          </div>
          <h2 className="mt-2 text-xl font-bold tracking-tight text-on-surface">{course.title}</h2>
          {course.description && <p className="mt-2 text-sm leading-relaxed text-muted">{course.description}</p>}

          <div className="mt-4 space-y-3">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 text-xs">
                <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                  Dikirim oleh
                </span>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <strong className="text-sm font-bold text-on-surface">{senderName}</strong>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${senderRole === 'Admin' ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-blue-50 text-blue-700 border border-blue-200'}`}
                  >
                    {senderRole}
                  </span>
                </div>
                {senderNpk && <span className="mt-0.5 block font-mono text-[11px] text-muted">NPK: {senderNpk}</span>}
              </div>
              <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 text-xs">
                <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                  Teacher Pengampu
                </span>
                <strong className="mt-1 block text-sm font-bold text-on-surface">
                  {course.assigned_trainer_name || 'Belum ditugaskan'}
                </strong>
                {course.assigned_trainer_npk && (
                  <span className="mt-0.5 block font-mono text-[11px] text-muted">
                    NPK: {course.assigned_trainer_npk}
                  </span>
                )}
              </div>
              <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 text-xs">
                <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                  Waktu Pengajuan
                </span>
                <strong className="mt-1 block text-sm font-bold text-on-surface">
                  {course.updated_at
                    ? new Date(course.updated_at).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '—'}
                </strong>
              </div>
            </div>

            {course.admin_comment && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/90 px-4 py-3.5 text-blue-950">
                <p className="text-xs font-bold uppercase tracking-wider text-blue-800">
                  Catatan dari {senderRole} ({senderName})
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-base font-semibold leading-relaxed">
                  {course.admin_comment}
                </p>
              </div>
            )}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">
            Daftar Sesi &amp; Materi ({sessions.length} Sesi)
          </h3>
          <div className="mt-3 space-y-3">
            {sessions.map((session, sIdx) => {
              const sCat = session.session_category || 'modul';
              const isPretest = sCat === 'pretest';
              const catMeta = SESSION_CATEGORY_META[sCat] || SESSION_CATEGORY_META.modul;
              const sessQuiz = moduleQuizzes[String(session.session_id)];
              const sessQuizQuestions = sessQuiz?.questions || [];
              return (
                <div key={session.session_id} className="rounded-xl border border-outline/60 bg-surface-low/40 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-on-surface">
                      Sesi {session.session_order || sIdx + 1}: {session.title}
                    </p>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${catMeta.badgeClass}`}
                    >
                      {catMeta.label}
                    </span>
                  </div>
                  <div className="mt-2 space-y-2">
                    {(session.materials || []).map((mat, mIdx) => {
                      const isPreviewing = activeMaterial?.material_id === mat.material_id;
                      return (
                        <div key={mat.material_id} className="rounded-lg border border-outline/50 bg-white p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-sm">
                              {mat.material_type === 'video' ? (
                                <PlayCircle className="size-4 text-primary" />
                              ) : (
                                <FileText className="size-4 text-muted" />
                              )}
                              <span className="font-semibold text-on-surface">
                                Materi {mIdx + 1}: {mat.title}
                              </span>
                              <span className="rounded bg-surface-low px-2 py-0.5 text-[10px] font-bold uppercase text-muted">
                                {mat.material_type}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => (isPreviewing ? setActiveMaterial(null) : onPreviewMaterial(mat))}
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-outline px-2.5 text-xs font-semibold text-on-surface hover:bg-surface-low"
                            >
                              <Eye className="size-3.5" />
                              {isPreviewing ? 'Tutup Pratinjau' : 'Pratinjau'}
                            </button>
                          </div>
                          {isPreviewing && (
                            <div className="mt-3 border-t border-outline/40 pt-3">
                              <MaterialPreviewRenderer item={mat} fileUrl={fileUrl} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {sessQuizQuestions.length > 0 && (
                      <div className="rounded-lg border border-amber-200/80 bg-white p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                            {isPretest ? 'Soal Pretest' : 'Quiz Modul'} ({sessQuizQuestions.length} Soal · Maks.
                            Pelanggaran Fokus: {sessQuiz.max_tab_violations ?? 3}×)
                          </p>
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700">
                            Total Skor:{' '}
                            {Number(sessQuizQuestions.reduce((s, item) => s + Number(item.points ?? 10), 0).toFixed(2))}{' '}
                            / 100
                          </span>
                        </div>
                        <div className="mt-2 space-y-2">
                          {sessQuizQuestions.map((q, qIdx) => (
                            <div
                              key={q.question_id || qIdx}
                              className="rounded-md border border-outline/40 bg-surface-low/40 p-2.5 text-xs"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <p className="font-semibold text-on-surface">
                                  {qIdx + 1}. {q.text}
                                </p>
                                <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                                  Skor: {Number(q.points ?? 10)} poin
                                </span>
                              </div>
                              {Array.isArray(q.options) && q.options.length > 0 && (
                                <ul className="mt-1.5 grid gap-1 sm:grid-cols-2">
                                  {q.options
                                    .map((opt, oIdx) => ({
                                      opt,
                                      oIdx,
                                      letter: String.fromCodePoint(65 + oIdx),
                                      optKey: `${q.question_id || qIdx}-opt-${String.fromCodePoint(65 + oIdx)}`,
                                    }))
                                    .map(({ opt, oIdx, letter, optKey }) => (
                                      <li
                                        key={optKey}
                                        className={`rounded px-2 py-1 ${Number(q.correct_option) === oIdx ? 'bg-emerald-50 font-semibold text-emerald-800' : 'text-muted'}`}
                                      >
                                        {letter}. {opt}
                                      </li>
                                    ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {!(session.materials || []).length && sessQuizQuestions.length === 0 && (
                      <p className="text-xs italic text-muted">{catMeta.emptyText}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-outline/60 bg-surface-low/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.05em] text-muted">
              <HelpCircle className="size-4 text-primary" />
              Post Test (Tahap Akhir Course)
            </h3>
            {quiz && (
              <span className="text-xs font-semibold text-on-surface">
                KKM {quiz.passingScore ?? quiz.passing_score ?? 75} · Maks. Pelanggaran Fokus:{' '}
                {quiz.maxTabViolations ?? quiz.max_tab_violations ?? 3}× · {(quiz.questions || []).length} soal · Total
                Skor {Number((quiz.questions || []).reduce((s, item) => s + Number(item.points ?? 10), 0).toFixed(2))} /
                100
              </span>
            )}
          </div>
          {quiz && (quiz.questions || []).length ? (
            <div className="mt-3 space-y-3">
              {quiz.questions.map((q, qIdx) => {
                const imgUrl = resolveQuizImageUrl(q.imagePath ?? q.image_path);
                return (
                  <div
                    key={q.id || q.question_id || qIdx}
                    className="rounded-lg border border-outline/50 bg-white p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-semibold text-on-surface">
                        {qIdx + 1}. {q.questionText || q.text}
                      </p>
                      <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700">
                        Skor: {Number(q.points ?? 10)} poin
                      </span>
                    </div>
                    {imgUrl && (
                      <div className="mt-2 max-h-48 max-w-md overflow-hidden rounded-lg border border-outline/50">
                        <ProgressiveImage
                          src={imgUrl}
                          alt={`Gambar soal ${qIdx + 1}`}
                          className="max-h-48 w-full object-contain"
                        />
                      </div>
                    )}
                    <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                      {(q.options || [])
                        .map((opt, oIdx) => ({
                          opt,
                          oIdx,
                          letter: String.fromCodePoint(65 + oIdx),
                          optKey: `${q.id || q.question_id || qIdx}-opt-${String.fromCodePoint(65 + oIdx)}`,
                        }))
                        .map(({ opt, oIdx, letter, optKey }) => {
                          const isCorrect = Number(q.correctOptionIndex) === oIdx;
                          return (
                            <li
                              key={optKey}
                              className={`rounded-md px-2.5 py-1 text-xs ${isCorrect ? 'bg-emerald-50 font-semibold text-emerald-800 border border-emerald-200' : 'bg-surface-low text-muted'}`}
                            >
                              {letter}. {opt} {isCorrect ? '✓' : ''}
                            </li>
                          );
                        })}
                    </ul>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 text-xs italic text-muted">Belum ada soal Post Test pada course ini.</p>
          )}
        </div>

        {course.review_status === 'pending_review' ? (
          <div className="border-t border-outline pt-5">
            <label className="block text-sm font-semibold text-on-surface">
              Catatan Review Course <span className="font-normal text-muted">(wajib diisi saat meminta revisi)</span>
              <textarea
                value={comment}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setComment(nextVal);
                  try {
                    if (nextVal) localStorage.setItem(`dls_draft_reviewer_comment_${course.course_id}`, nextVal);
                    else localStorage.removeItem(`dls_draft_reviewer_comment_${course.course_id}`);
                  } catch {}
                }}
                maxLength={2000}
                className="mt-2 min-h-24 w-full rounded-md border border-outline bg-white p-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                placeholder="Tuliskan hasil evaluasi atau bagian sesi/materi/Post Test yang perlu diperbaiki…"
              />
            </label>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                data-dls-action-ignore="true"
                disabled={busy || comment.trim().length < 3}
                onClick={() => onDecide('rejected')}
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <X className="size-4" />
                Minta Revisi Course
              </button>
              <button
                type="button"
                data-dls-action-ignore="true"
                disabled={busy}
                onClick={() => onDecide('approved')}
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-50"
              >
                <Check className="size-4" />
                Setujui Course
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-outline bg-surface-low/70 p-4 text-sm">
            <p className="font-bold text-on-surface">
              Keputusan: {statusLabel[course.review_status] || course.review_status}
            </p>
            {course.reviewer_comment && (
              <p className="mt-2 whitespace-pre-wrap text-base font-semibold leading-relaxed text-on-surface">
                {course.reviewer_comment}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

ReviewerCourseDetail.propTypes = {
  overview: PropTypes.shape({
    course: PropTypes.object,
    sessions: PropTypes.array,
    targetStudents: PropTypes.array,
    quiz: PropTypes.object,
    moduleQuizzes: PropTypes.object,
  }),
  activeMaterial: PropTypes.shape({
    material_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  }),
  setActiveMaterial: PropTypes.func.isRequired,
  onPreviewMaterial: PropTypes.func.isRequired,
  fileUrl: PropTypes.string,
  comment: PropTypes.string,
  setComment: PropTypes.func.isRequired,
  busy: PropTypes.bool,
  onDecide: PropTypes.func.isRequired,
};
