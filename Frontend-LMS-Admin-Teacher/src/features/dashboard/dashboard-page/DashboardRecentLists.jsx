import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, XCircle } from 'lucide-react';
import Card from '../../../components/Card';
import StatusBadge from '../../../components/StatusBadge';

// Side-by-side recent course summaries and live audit activity feed.
export default function DashboardRecentLists({ loading, courses, activities }) {
  return (
    <section className="grid gap-4 lg:grid-cols-[1.5fr_1fr] items-stretch">
      <Card
        title="Ringkasan Course Terbaru"
        subtitle="Akses cepat detail modul, jumlah sesi, dan materi yang tersedia."
        noPadding
        action={
          <Link to="/courses" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
            <span>Kelola Course</span>
            <ArrowRight className="size-3.5" />
          </Link>
        }
      >
        {loading ? (
          <div className="space-y-3 p-6 animate-pulse">
            {[1, 2, 3, 4].map((idx) => <div key={idx} className="h-10 rounded-lg bg-surface-container" />)}
          </div>
        ) : courses.length ? (
          <div className="divide-y divide-outline">
            {courses.slice(0, 6).map((course) => (
              <Link
                key={course.course_id}
                to={`/courses/view/${course.public_id || course.course_id}`}
                className="flex items-center justify-between gap-4 px-6 py-3.5 transition hover:bg-surface-low/70"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-muted">{course.course_code}</span>
                    <StatusBadge status={course.category} label={course.category} />
                  </div>
                  <p className="mt-1 truncate text-sm font-semibold text-on-surface">{course.title}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Trainer: {course.assigned_trainer_name || course.assigned_trainer_npk || 'Belum ditentukan'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-4 text-right text-xs">
                  <div>
                    <span className="block font-mono text-sm font-bold text-on-surface">{course.session_count ?? 0}</span>
                    <span className="text-muted">Sesi</span>
                  </div>
                  <div>
                    <span className="block font-mono text-sm font-bold text-primary">{course.material_count ?? 0}</span>
                    <span className="text-muted">Materi</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center text-sm text-muted">Belum ada course yang tersedia.</div>
        )}
      </Card>

      <div id="tour-recent-activity" className="scroll-mt-20">
        <Card
          title="Aktivitas Terkini"
          subtitle="Catatan perubahan sistem, persetujuan materi, dan pembaruan peserta."
          noPadding
          action={
            <Link to="/activity" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              <span>Lihat Semua</span>
              <ArrowRight className="size-3.5" />
            </Link>
          }
        >
          {loading ? (
            <div className="space-y-3 p-6 animate-pulse">
              {[1, 2, 3, 4].map((idx) => <div key={idx} className="h-10 rounded-lg bg-surface-container" />)}
            </div>
          ) : activities.length ? (
            <div className="divide-y divide-outline">
              {activities.slice(0, 6).map((item, index) => {
                const isJob = item.activity_source === 'job' || Boolean(item.job_id);
                const isFailed = item.item_status === 'failed' || String(item.activity_type || '').toLowerCase().includes('gagal');
                return (
                  <div key={item.activity_id || index} className="flex items-start gap-3 px-6 py-3.5">
                    <span className="mt-0.5 flex shrink-0 items-center justify-center">
                      {isFailed ? (
                        <XCircle className="size-5 text-red-600 dark:text-red-400" aria-hidden="true" />
                      ) : isJob ? (
                        <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Clock className="size-5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium leading-snug text-on-surface">{item.description || item.activity_type}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        {item.actor_name && <span className="font-medium text-on-surface/80">{item.actor_name}</span>}
                        <span>{item.created_at ? new Date(item.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : ''}</span>
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-muted">Belum ada catatan aktivitas terbaru.</div>
          )}
        </Card>
      </div>
    </section>
  );
}

