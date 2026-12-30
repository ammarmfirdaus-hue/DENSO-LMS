import PropTypes from 'prop-types';
import { ArrowRightLeft, CheckCircle2, Edit3, Mail, Trash2, UserX } from 'lucide-react';
import Button from '../../../components/Button';
import StatusBadge from '../../../components/StatusBadge';
import UserAvatar from '../../../components/UserAvatar';

// Single table row inside ReviewersPage DataTable with icon-only action buttons.
export default function ReviewerRow({
  reviewer,
  busy,
  isChecked,
  onToggleSelect,
  onView,
  onEdit,
  onEmail,
  onReactivate,
  onTransfer,
  onDeactivate,
  onHardDelete,
}) {
  const hasActiveReviews = Number(reviewer.active_reviews) > 0;

  return (
    <tr
      onClick={(e) => {
        if (e.target.closest('input, button, a, select')) return;
        onView(reviewer);
      }}
      className="cursor-pointer transition-colors hover:bg-surface-low/70 dark:hover:bg-[#242424]/40"
      title="Klik untuk melihat detail reviewer"
    >
      <td className="px-4 py-3.5">
        <input
          type="checkbox"
          aria-label={`Pilih ${reviewer.fullname}`}
          disabled={busy}
          checked={isChecked}
          onChange={() => onToggleSelect(reviewer.employee_npk)}
          className="size-4 rounded border-outline accent-primary disabled:opacity-40"
        />
      </td>
      <td className="min-w-[260px] px-4 py-3.5 text-left align-middle">
        <div className="flex items-center gap-3">
          <UserAvatar
            name={reviewer.fullname}
            avatarPath={reviewer.avatar_path}
            sizeClass="size-9"
            roundedClass="rounded-lg"
            fallbackClass="bg-[#173e67]/10 text-[#173e67] dark:bg-sky-900/40 dark:text-sky-300"
          />
          <div className="min-w-0">
            <p className="whitespace-nowrap font-semibold text-on-surface">{reviewer.fullname}</p>
            <p className="font-mono text-xs text-muted">NPK: {reviewer.employee_npk}</p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3.5">
        <p className="font-medium text-on-surface">{reviewer.position || '-'}</p>
        <p className="text-xs text-muted">{reviewer.department || 'Departemen belum diisi'}</p>
      </td>
      <td className="px-4 py-3.5">
        <p className="text-on-surface">{reviewer.email}</p>
        <p className="text-xs text-muted">{reviewer.phone_number || '-'}</p>
      </td>
      <td className="px-4 py-3.5 text-center">
        <StatusBadge status={reviewer.status} />
      </td>
      <td className="px-4 py-3.5 text-center tabular-nums">
        <span className="font-bold text-on-surface">{reviewer.total_reviews || 0}</span>
        {hasActiveReviews && (
          <StatusBadge status="pending" label={`${reviewer.active_reviews} aktif`} className="ml-1.5 text-[11px]" />
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 text-center align-middle">
        <div className="inline-flex items-center justify-center gap-2" data-dls-action-layout-ignore="true">
          <Button
            type="button"
            variant="outline"
            size="sm"
            icon={<Edit3 className="size-4" />}
            disabled={busy}
            title="Edit reviewer"
            aria-label={`Edit ${reviewer.fullname}`}
            onClick={() => onEdit(reviewer)}
            className="h-[34px] w-[34px] !p-0"
          />

          {reviewer.status === 'active' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Mail className="size-4" />}
              disabled={busy || !reviewer.email}
              title="Kirim email kredensial"
              aria-label={`Email ${reviewer.fullname}`}
              onClick={() => onEmail(reviewer)}
              className="h-[34px] w-[34px] !p-0"
            />
          ) : (
            <Button
              type="button"
              variant="success"
              size="sm"
              icon={<CheckCircle2 className="size-4" />}
              disabled={busy}
              title="Aktifkan reviewer"
              aria-label={`Aktifkan ${reviewer.fullname}`}
              onClick={() => onReactivate(reviewer)}
              className="h-[34px] w-[34px] !p-0"
            />
          )}

          {reviewer.status === 'active' && (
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
              aria-label={`Alihkan tugas ${reviewer.fullname}`}
              onClick={() => onTransfer(reviewer)}
              className="h-[34px] w-[34px] !p-0"
            />
          )}

          {reviewer.status === 'active' && (
            <Button
              type="button"
              variant="warning"
              size="sm"
              icon={<UserX className="size-4" />}
              disabled={busy || hasActiveReviews}
              title={
                hasActiveReviews
                  ? 'Selesaikan atau alihkan tugas review aktif terlebih dahulu.'
                  : 'Nonaktifkan akses reviewer'
              }
              aria-label={`Nonaktifkan ${reviewer.fullname}`}
              onClick={() => onDeactivate(reviewer)}
              className="h-[34px] w-[34px] !p-0"
            />
          )}

          <Button
            type="button"
            variant="danger"
            size="sm"
            icon={<Trash2 className="size-4" />}
            disabled={busy || hasActiveReviews}
            title={
              hasActiveReviews
                ? 'Reviewer masih memiliki tugas review aktif.'
                : 'Hapus akun secara permanen; riwayat review tetap tersimpan.'
            }
            aria-label={`Hapus ${reviewer.fullname}`}
            onClick={() => onHardDelete(reviewer)}
            className="h-[34px] w-[34px] !p-0"
          />
        </div>
      </td>
    </tr>
  );
}

ReviewerRow.propTypes = {
  reviewer: PropTypes.shape({
    fullname: PropTypes.string,
    employee_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    avatar_path: PropTypes.string,
    position: PropTypes.string,
    department: PropTypes.string,
    email: PropTypes.string,
    phone_number: PropTypes.string,
    status: PropTypes.string,
    total_reviews: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    active_reviews: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  }).isRequired,
  busy: PropTypes.bool,
  isChecked: PropTypes.bool,
  onToggleSelect: PropTypes.func.isRequired,
  onView: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onEmail: PropTypes.func.isRequired,
  onReactivate: PropTypes.func.isRequired,
  onTransfer: PropTypes.func.isRequired,
  onDeactivate: PropTypes.func.isRequired,
  onHardDelete: PropTypes.func.isRequired,
};
