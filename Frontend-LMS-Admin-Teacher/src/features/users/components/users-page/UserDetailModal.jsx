import PropTypes from 'prop-types';
import { Mail, Pencil } from 'lucide-react';
import Button from '../../../../components/Button';
import Modal from '../../../../components/Modal';
import StatusBadge from '../../../../components/StatusBadge';
import UserAvatar from '../../../../components/UserAvatar';
import { getCourseReviewLabel } from '../../../../utils/course-status';
import { formatActivityType, ROLE_COLOR_STYLES } from '../../utils/usersUtils';

function UserDetailStatsGrid({ isStu, detailUser, stats, activitiesCount }) {
  if (isStu) {
    const avgScore = stats.avgScore !== null && stats.avgScore !== undefined ? stats.avgScore : '—';
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
          <span className="text-[11px] text-muted">Course Diikuti</span>
          <p className="mt-1 text-lg font-bold text-on-surface">{stats.totalCourses ?? 0}</p>
        </div>
        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
          <span className="text-[11px] text-muted">Course Selesai</span>
          <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">{stats.completedCourses ?? 0}</p>
        </div>
        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
          <span className="text-[11px] text-muted">Rata-rata Progres</span>
          <p className="mt-1 text-lg font-bold text-primary">{stats.avgProgress ?? 0}%</p>
        </div>
        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
          <span className="text-[11px] text-muted">Rata-rata Nilai</span>
          <p className="mt-1 text-lg font-bold text-on-surface">{avgScore}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
        <span className="text-[11px] text-muted">
          {detailUser.role === 'reviewer' ? 'Course Ditinjau' : 'Course Terkait'}
        </span>
        <p className="mt-1 text-lg font-bold text-on-surface">{stats.totalCourses ?? 0}</p>
      </div>
      <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
        <span className="text-[11px] text-muted">Sudah Terbit</span>
        <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">{stats.publishedCourses ?? 0}</p>
      </div>
      <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
        <span className="text-[11px] text-muted">Menunggu Review</span>
        <p className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400">{stats.pendingCourses ?? 0}</p>
      </div>
      <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
        <span className="text-[11px] text-muted">Log Aktivitas</span>
        <p className="mt-1 text-lg font-bold text-on-surface">{activitiesCount}</p>
      </div>
    </div>
  );
}

UserDetailStatsGrid.propTypes = {
  isStu: PropTypes.bool,
  detailUser: PropTypes.object.isRequired,
  stats: PropTypes.object.isRequired,
  activitiesCount: PropTypes.number.isRequired,
};

function UserDetailBody({ loadingUserDetail, isStu, detailUser, stats, relatedCourses, recentActivities }) {
  if (loadingUserDetail) {
    return (
      <div className="rounded-xl border border-dashed border-outline/60 p-6 text-center text-xs text-muted">
        Memuat statistik pembelajaran dan aktivitas pengguna…
      </div>
    );
  }
  return (
    <>
      <UserDetailStatsGrid
        isStu={isStu}
        detailUser={detailUser}
        stats={stats}
        activitiesCount={recentActivities.length}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-outline/50 bg-white p-4 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
          <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">
            {isStu ? `Daftar Course (${relatedCourses.length})` : `Course Terkait (${relatedCourses.length})`}
          </h4>
          {relatedCourses.length ? (
            <div className="max-h-52 space-y-2.5 overflow-y-auto pr-1">
              {relatedCourses.map((c) => (
                <div
                  key={c.course_code}
                  className="rounded-lg border border-outline/40 bg-surface-low/40 p-2.5 text-xs dark:border-[#2e2e2e] dark:bg-[#242424]/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] font-bold text-primary">{c.course_code}</span>
                      <p className="truncate font-semibold text-on-surface">{c.title}</p>
                    </div>
                    {isStu ? (
                      <span className="shrink-0 font-bold text-on-surface">{Number(c.progress || 0)}%</span>
                    ) : (
                      <StatusBadge
                        status={c.review_status === 'published' ? 'published' : 'pending_review'}
                        label={getCourseReviewLabel(c.review_status)}
                      />
                    )}
                  </div>
                  {isStu && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.min(100, Number(c.progress || 0))}%` }}
                        />
                      </div>
                      {c.score !== null && c.score !== undefined && (
                        <span className="text-[10px] font-semibold text-muted">Nilai: {c.score}</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-muted">Belum ada data course terkait.</p>
          )}
        </div>

        <div className="rounded-xl border border-outline/50 bg-white p-4 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
          <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">
            Aktivitas Terakhir ({recentActivities.length})
          </h4>
          {recentActivities.length ? (
            <div className="max-h-52 space-y-2.5 overflow-y-auto pr-1">
              {recentActivities.map((act) => (
                <div
                  key={act.activity_id}
                  className="rounded-lg border border-outline/40 bg-surface-low/40 p-2.5 text-xs dark:border-[#2e2e2e] dark:bg-[#242424]/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-primary">{formatActivityType(act.activity_type)}</span>
                    <span className="text-[10px] text-muted">
                      {act.created_at
                        ? new Date(act.created_at).toLocaleDateString('id-ID', { dateStyle: 'short' })
                        : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-on-surface">{act.description}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-muted">Belum ada riwayat aktivitas tercatat.</p>
          )}
        </div>
      </div>
    </>
  );
}

UserDetailBody.propTypes = {
  loadingUserDetail: PropTypes.bool,
  isStu: PropTypes.bool,
  detailUser: PropTypes.object.isRequired,
  stats: PropTypes.object.isRequired,
  relatedCourses: PropTypes.array.isRequired,
  recentActivities: PropTypes.array.isRequired,
};

// Role-aware account overview modal showing stats, related courses, and recent activity logs.
export default function UserDetailModal({
  viewingUser,
  userDetailData,
  loadingUserDetail,
  canManageUsers,
  isAdmin,
  onClose,
  onEdit,
  onEmail,
}) {
  const detailUser = userDetailData?.user || viewingUser;
  const stats = userDetailData?.stats || {};
  const relatedCourses = userDetailData?.courses || [];
  const recentActivities = userDetailData?.activities || [];
  const isStu = detailUser?.role === 'student';

  return (
    <Modal
      isOpen={Boolean(viewingUser)}
      onClose={onClose}
      title="Detail Akun Pengguna"
      subtitle="Informasi lengkap profil, riwayat pembelajaran/tugas, dan aktivitas akun."
      maxWidth="4xl"
    >
      {viewingUser && detailUser && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-outline/60 bg-surface-low/40 p-4 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
            <UserAvatar
              name={detailUser.fullname}
              avatarPath={detailUser.avatar_path}
              sizeClass="size-16"
              roundedClass="rounded-xl"
              textClass="text-xl font-bold"
              fallbackClass={ROLE_COLOR_STYLES[detailUser.role]?.avatarBg || 'bg-primary/10 text-primary'}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-base font-bold text-on-surface">{detailUser.fullname}</h3>
                <StatusBadge status={detailUser.status} />
                {userDetailData?.user && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      detailUser.profileComplete
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {detailUser.profileComplete ? 'Profil Lengkap' : 'Profil Belum Lengkap'}
                  </span>
                )}
              </div>
              <p className="mt-1 font-mono text-xs text-muted">NPK: {detailUser.employee_npk}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge status={detailUser.role} />
                <span className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-on-surface ring-1 ring-outline/40 dark:bg-[#1a1a1a] dark:text-[#b8b8b8]">
                  {detailUser.department || (isStu ? 'Student' : 'Umum')}
                </span>
                {detailUser.position && (
                  <span className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-on-surface ring-1 ring-outline/40 dark:bg-[#1a1a1a] dark:text-[#b8b8b8]">
                    {detailUser.position}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 sm:col-span-2 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="block text-muted">Alamat Email</span>
              <span className="mt-0.5 block break-words font-semibold text-on-surface">{detailUser.email || '—'}</span>
            </div>
            <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="block text-muted">Nomor Telepon</span>
              <span className="mt-0.5 block font-semibold text-on-surface">{detailUser.phone_number || '—'}</span>
            </div>
            <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="block text-muted">Terdaftar Pada</span>
              <span className="mt-0.5 block font-semibold text-on-surface">
                {detailUser.created_at
                  ? new Date(detailUser.created_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })
                  : '—'}
              </span>
            </div>
          </div>

          <UserDetailBody
            loadingUserDetail={loadingUserDetail}
            isStu={isStu}
            detailUser={detailUser}
            stats={stats}
            relatedCourses={relatedCourses}
            recentActivities={recentActivities}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline/40 pt-4 dark:border-[#2e2e2e]">
            <div className="flex flex-wrap items-center gap-2">
              {canManageUsers && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={<Pencil className="size-3.5" />}
                  onClick={() => onEdit(detailUser)}
                >
                  Edit Akun
                </Button>
              )}
              {isAdmin && detailUser.status === 'active' && detailUser.email && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={<Mail className="size-3.5" />}
                  onClick={() => onEmail(detailUser)}
                >
                  Kirim Email
                </Button>
              )}
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Tutup
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

UserDetailModal.propTypes = {
  viewingUser: PropTypes.object,
  userDetailData: PropTypes.object,
  loadingUserDetail: PropTypes.bool,
  canManageUsers: PropTypes.bool,
  isAdmin: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onEmail: PropTypes.func.isRequired,
};
