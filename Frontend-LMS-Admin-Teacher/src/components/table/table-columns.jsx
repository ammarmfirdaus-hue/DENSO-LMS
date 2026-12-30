// Builds standardized select-all checkbox header + aligned columns for staff/user tables.
export function buildAccountDirectoryColumns({
  preset = 'reviewer',
  selectAriaLabel,
  disableSelect,
  allSelected,
  onToggleSelectAll,
}) {
  const isReviewer = preset === 'reviewer';
  const selectHeaderClassName = isReviewer ? 'w-11 px-4' : 'w-10 !px-3';
  const identityColumn = isReviewer
    ? { key: 'reviewer', label: 'Reviewer / HRD', align: 'center', className: 'min-w-[260px]' }
    : { key: 'user', label: 'Pengguna / Reviewer', align: 'center', className: 'min-w-[190px] !px-3' };
  const roleColumn = isReviewer
    ? { key: 'role', label: 'Jabatan & Departemen', align: 'center', className: 'min-w-[200px]' }
    : { key: 'role', label: 'Peran & Unit', align: 'center', className: 'min-w-[175px] !px-2.5' };
  const contactColumn = isReviewer
    ? { key: 'contact', label: 'Kontak', align: 'center', className: 'min-w-[210px]' }
    : { key: 'contact', label: 'Kontak', align: 'center', className: 'min-w-[175px] !px-2.5' };
  const statusClassName = isReviewer ? 'w-28 whitespace-nowrap' : 'w-24 !px-2.5 whitespace-nowrap';
  const reviewsColumn = isReviewer
    ? { key: 'reviews', label: 'Tugas Review', align: 'center', className: 'w-32 whitespace-nowrap' }
    : { key: 'reviews', label: 'Review', align: 'center', className: 'w-24 !px-2.5 whitespace-nowrap' };
  const actionsClassName = isReviewer ? 'min-w-[236px] whitespace-nowrap' : 'w-[120px] !px-3 whitespace-nowrap';

  return [
    {
      key: 'select',
      className: selectHeaderClassName,
      label: (
        <input
          type="checkbox"
          aria-label={selectAriaLabel}
          disabled={disableSelect}
          checked={allSelected}
          onChange={onToggleSelectAll}
          className="size-4 rounded border-outline accent-primary"
        />
      ),
    },
    identityColumn,
    roleColumn,
    contactColumn,
    { key: 'status', label: 'Status', align: 'center', className: statusClassName },
    reviewsColumn,
    { key: 'actions', label: 'Aksi', align: 'center', className: actionsClassName },
  ];
}
