import { ClipboardCheck, Pencil, Plus, Trash2 } from 'lucide-react';
import Button from '../../../components/Button';
import StatusBadge from '../../../components/StatusBadge';

// Summary card for a course's quiz state, attempt count, passing score, and edit/delete triggers.
export default function QuizCard({
  course,
  isAdmin,
  canManageQuiz,
  busy,
  selected,
  onToggleSelect,
  onOpenDetail,
  onOpenEditor,
  onRemove,
}) {
  const quiz = course.quiz;
  const statusLabel = { published: 'Terbit', draft: 'Draft', inactive: 'Nonaktif' }[quiz?.status] || 'Belum dibuat';

  return (
    <article
      onClick={(e) => {
        if (e.target.closest('button, a, input, select')) return;
        void onOpenDetail(course);
      }}
      title="Klik untuk melihat detail quiz course ini"
      className="dls-card-surface dls-card-interactive flex min-w-0 cursor-pointer flex-col rounded-xl p-5"
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {isAdmin && quiz && (
            <input
              type="checkbox"
              aria-label={`Pilih quiz ${course.title}`}
              disabled={busy}
              checked={selected}
              onChange={() => onToggleSelect(course.course_code)}
              className="mt-1 size-4 shrink-0 rounded accent-primary"
            />
          )}
          <div className="min-w-0">
            <span className="inline-block rounded-md bg-surface-low px-2 py-0.5 font-mono text-[11px] font-bold text-on-surface-variant dark:bg-[#242424] dark:text-[#b8b8b8]">
              {course.course_code}
            </span>
            <h2 className="mt-1.5 truncate text-base font-bold text-on-surface">{course.title}</h2>
          </div>
        </div>
        <StatusBadge status={quiz?.status || 'not_created'} label={statusLabel} />
      </div>

      {quiz ? (
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-outline/40 bg-surface-low/60 p-3.5 text-xs dark:border-[#2e2e2e] dark:bg-[#242424]/50">
          <div>
            <span className="block text-muted">Judul Quiz</span>
            <strong className="mt-1 block truncate text-sm text-on-surface">{quiz.title || 'Tanpa judul'}</strong>
          </div>
          <div>
            <span className="block text-muted">Soal · Percobaan</span>
            <strong className="mt-1 block text-sm text-on-surface tabular-nums">
              {quiz.question_count} soal · {quiz.attempt_count} student
            </strong>
          </div>
          <div>
            <span className="block text-muted">Nilai Kelulusan</span>
            <strong className="mt-1 block text-sm text-primary tabular-nums">
              {Number(quiz.passing_score).toLocaleString('id-ID')}
            </strong>
          </div>
          <div>
            <span className="block text-muted">Terakhir Diubah</span>
            <strong className="mt-1 block text-sm text-on-surface">
              {quiz.updated_at ? new Date(quiz.updated_at).toLocaleDateString('id-ID') : '—'}
            </strong>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-dashed border-outline/60 bg-surface-low/40 p-4 text-xs text-muted dark:border-[#3f3f3f] dark:bg-[#1a1a1a]/40">
          <ClipboardCheck className="size-4 shrink-0" />
          <span>Belum ada quiz untuk course ini. Klik Buat Quiz untuk memulai.</span>
        </div>
      )}

      {canManageQuiz && (
        <div className="mt-auto flex flex-wrap gap-2 pt-5">
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={() => onOpenEditor(course)}
            icon={quiz ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />}
          >
            {quiz ? 'Edit Quiz' : 'Buat Quiz'}
          </Button>
          {quiz && (
            <Button variant="danger" size="sm" disabled={busy} onClick={() => onRemove(course)} icon={<Trash2 className="size-3.5" />}>
              Hapus
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

