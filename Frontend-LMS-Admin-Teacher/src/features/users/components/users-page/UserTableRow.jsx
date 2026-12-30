import PropTypes from 'prop-types';
import { ArrowRightLeft, CheckCircle2, Edit3, Mail, Trash2, UserX } from 'lucide-react';
import Button from '../../../../components/Button';
import StatusBadge from '../../../../components/StatusBadge';
import UserAvatar from '../../../../components/UserAvatar';
import { ROLE_COLOR_STYLES } from '../../utils/usersUtils';

function ReviewerCountCell({ isReviewer, hasActiveReviews, totalReviews, activeReviews }) {
  if (!isReviewer) return <span className="text-xs text-muted">—</span>;
  if (hasActiveReviews) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">
        {totalReviews || 0}
        <span className="text-[10px] font-normal">({activeReviews} aktif)</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-surface-low px-2 py-0.5 text-xs font-semibold text-secondary dark:bg-[#242424] dark:text-[#b8b8b8]">
      {totalReviews || 0}
    </span>
  );
}

ReviewerCountCell.propTypes = {
  isReviewer: PropTypes.bool,
  hasActiveReviews: PropTypes.bool,
  totalReviews: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  activeReviews: PropTypes.number,
};

// Single row inside UsersPage table supporting selection, quick view, and role-aware actions.
export default function UserTableRow({
  user,
  currentUserNpk,
  busy,
  isSelected,
  onToggleSelect,
  onView,
  onEdit,
  onEmail,
  onReactivate,
  onTransfer,
  onDeactivate,
  onDelete,
}) {
  const isSelf = user.employee_npk === currentUserNpk;
  const isReviewer = user.role === 'reviewer';
  const activeReviews = Number(user.active_reviews || 0);
  const hasActiveReviews = isReviewer && activeReviews > 0;
  const style = ROLE_COLOR_STYLES[user.role] || ROLE_COLOR_STYLES.student;
  const roleLabelFallback = user.role === 'student' ? 'Student' : 'Umum';
  const deptLabel = user.department || roleLabelFallback;
  const posSuffix = user.position ? ` · ${user.position}` : '';
  const deptTooltip = `${deptLabel}${posSuffix}`;

  return (
    <tr
      className={`group transition hover:bg-surface-low/50 dark:hover:bg-[#242424]/50 ${
        isSelected ? 'bg-primary/5 dark:bg-red-950/20' : ''
      }`}
    >
      <td className="!px-3 py-3 align-middle">
        <input
          type="checkbox"
          aria-label={`Pilih akun ${user.fullname}`}
          disabled={busy}
          checked={isSelected}
          onChange={() => onToggleSelect(user.employee_npk)}
          className="size-4 rounded border-outline accent-primary"
        />
      </td>

      <td className="max-w-[220px] !px-3 py-3 text-left align-middle">
        <button
          type="button"
          data-dls-action-ignore="true"
          onClick={() => onView(user)}
          className="flex w-full cursor-pointer appearance-none items-center gap-2.5 border-0 bg-transparent p-0 text-left group-hover:opacity-90"
        >
          <UserAvatar name={user.fullname} avatarPath={user.avatar_path} fallbackClass={style.avatarBg} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-semibold text-on-surface transition hover:text-primary">
                {user.fullname}
              </span>
              {isSelf && (
                <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-[#b9141b] dark:text-red-300">
                  Anda
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate font-mono text-xs text-muted">{user.employee_npk}</p>
          </div>
        </button>
      </td>

      <td className="max-w-[240px] !px-2.5 py-3 align-middle">
        <div className="space-y-1">
          <StatusBadge status={user.role} />
          <div className="truncate text-xs text-muted" title={deptTooltip}>
            {deptLabel}
            {posSuffix}
          </div>
        </div>
      </td>

      <td className="max-w-[185px] !px-2.5 py-3 align-middle">
        <div className="space-y-0.5 text-xs">
          <div className="truncate font-medium text-on-surface" title={user.email || ''}>
            {user.email || '—'}
          </div>
          <div className="truncate font-mono text-muted">
            {user.phone_number || '—'}
            {user.plant ? (
              <span className="ml-1.5 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-[#242424] dark:text-[#b8b8b8]">
                {user.plant}
              </span>
            ) : null}
          </div>
        </div>
      </td>

      <td className="!px-2.5 py-3 text-center align-middle">
        <StatusBadge status={user.status} />
      </td>

      <td className="!px-2.5 py-3 text-center align-middle">
        <ReviewerCountCell
          isReviewer={isReviewer}
          hasActiveReviews={hasActiveReviews}
          totalReviews={user.total_reviews}
          activeReviews={activeReviews}
        />
      </td>

      <td className="whitespace-nowrap !px-3 py-3 text-center align-middle">
        <div className="inline-flex items-center justify-center gap-2" data-dls-action-layout-ignore="true">
          <Button
            type="button"
            variant="outline"
            size="sm"
            icon={<Edit3 className="size-4" />}
            disabled={busy}
            title="Edit akun pengguna"
            aria-label={`Edit ${user.fullname}`}
            onClick={() => onEdit(user)}
            className="h-[34px] w-[34px] !p-0"
          />

          {user.status === 'active' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Mail className="size-4" />}
              disabled={busy || !user.email}
              title="Kirim kredensial / email ke pengguna"
              aria-label={`Email ${user.fullname}`}
              onClick={() => onEmail(user)}
              className="h-[34px] w-[34px] !p-0"
            />
          ) : (
            <Button
              type="button"
              variant="success"
              size="sm"
              icon={<CheckCircle2 className="size-4" />}
              disabled={busy}
              title="Aktifkan kembali akun"
              aria-label={`Aktifkan ${user.fullname}`}
              onClick={() => onReactivate(user)}
              className="h-[34px] w-[34px] !p-0"
            />
          )}

          {isReviewer && user.status === 'active' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<ArrowRightLeft className="size-4" />}
              disabled={busy || !hasActiveReviews}
              title={
                hasActiveReviews
                  ? 'Alihkan seluruh tugas review aktif ke reviewer lain.'
                  : 'Tidak ada tugas review aktif untuk dialihkan.'
              }
              aria-label={`Alihkan tugas ${user.fullname}`}
              onClick={() => onTransfer(user)}
              className="h-[34px] w-[34px] !p-0"
            />
          )}

          {user.status === 'active' && (
            <Button
              type="button"
              variant="warning"
              size="sm"
              icon={<UserX className="size-4" />}
              disabled={busy || isSelf}
              title={isSelf ? 'Anda tidak dapat menonaktifkan akun sendiri.' : 'Nonaktifkan akses pengguna'}
              aria-label={`Nonaktifkan ${user.fullname}`}
              onClick={() => onDeactivate(user)}
              className="h-[34px] w-[34px] !p-0"
            />
          )}

          <Button
            type="button"
            variant="danger"
            size="sm"
            icon={<Trash2 className="size-4" />}
            disabled={busy || isSelf}
            title={isSelf ? 'Anda tidak dapat menghapus akun sendiri.' : 'Hapus akun pengguna'}
            aria-label={`Hapus ${user.fullname}`}
            onClick={() => onDelete(user)}
            className="h-[34px] w-[34px] !p-0"
          />
        </div>
      </td>
    </tr>
  );
}

UserTableRow.propTypes = {
  user: PropTypes.object.isRequired,
  currentUserNpk: PropTypes.string,
  busy: PropTypes.bool,
  isSelected: PropTypes.bool,
  onToggleSelect: PropTypes.func.isRequired,
  onView: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onEmail: PropTypes.func.isRequired,
  onReactivate: PropTypes.func.isRequired,
  onTransfer: PropTypes.func.isRequired,
  onDeactivate: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
};
