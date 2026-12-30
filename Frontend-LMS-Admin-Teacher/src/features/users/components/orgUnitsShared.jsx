// Shared filter helper and inline row action controls for organization unit tabs.
import PropTypes from 'prop-types';
import { Check, Pencil, Search, Trash2, X } from 'lucide-react';

export function filterOrgUnitItems(items, query, statusFilter) {
  const q = String(query || '')
    .trim()
    .toLowerCase();
  return (items || []).filter((item) => {
    const isActive = item.is_active !== false;
    if (statusFilter === 'active' && !isActive) return false;
    if (statusFilter === 'inactive' && isActive) return false;
    if (!q) return true;
    const hay = `${item.name || ''} ${item.department_name || ''}`.toLowerCase();
    return hay.includes(q);
  });
}

export function OrgUnitListToolbar({
  query,
  onQueryChange,
  statusFilter,
  onStatusFilterChange,
  placeholder = 'Cari data...',
  extraFilter = null,
}) {
  const options = [
    { id: 'all', label: 'Semua' },
    { id: 'active', label: 'Aktif' },
    { id: 'inactive', label: 'Nonaktif' },
  ];

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="relative w-full min-w-0">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          data-no-persist="true"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={placeholder}
          className="h-9 w-full rounded-lg border border-outline/70 bg-white pl-9 pr-3 text-xs text-on-surface outline-none transition focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        {extraFilter}
        <div className="inline-flex h-9 shrink-0 items-center rounded-lg border border-outline/60 bg-surface-low p-0.5 dark:border-[#3f3f3f] dark:bg-[#141414]">
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-dls-action-ignore="true"
              onClick={() => onStatusFilterChange(opt.id)}
              className={`h-full cursor-pointer rounded-md px-2.5 text-[11px] font-semibold transition ${
                statusFilter === opt.id
                  ? 'bg-white text-on-surface shadow-xs dark:bg-[#2a2a2a] dark:text-white'
                  : 'text-muted hover:text-on-surface'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

OrgUnitListToolbar.propTypes = {
  query: PropTypes.string.isRequired,
  onQueryChange: PropTypes.func.isRequired,
  statusFilter: PropTypes.oneOf(['all', 'active', 'inactive']).isRequired,
  onStatusFilterChange: PropTypes.func.isRequired,
  placeholder: PropTypes.string,
  extraFilter: PropTypes.node,
};

export function OrgUnitListFrame({ loading, totalCount, filteredCount, loadingText, emptyText, children }) {
  let content = children;
  if (loading) {
    content = (
      <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-10 text-center">
        <p className="text-xs font-medium text-muted">{loadingText}</p>
      </div>
    );
  } else if (totalCount === 0) {
    content = (
      <div className="flex flex-col items-center justify-center gap-1 px-4 py-10 text-center">
        <p className="text-xs font-medium text-muted">{emptyText}</p>
      </div>
    );
  } else if (filteredCount === 0) {
    content = (
      <div className="flex flex-col items-center justify-center gap-1 px-4 py-10 text-center">
        <p className="text-xs font-medium text-muted">Tidak ada data yang cocok dengan pencarian atau filter.</p>
      </div>
    );
  }

  return (
    <div className="max-h-80 divide-y divide-outline/40 overflow-y-auto rounded-xl border border-outline/60 bg-white dark:divide-[#2e2e2e] dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
      {content}
    </div>
  );
}

OrgUnitListFrame.propTypes = {
  loading: PropTypes.bool,
  totalCount: PropTypes.number.isRequired,
  filteredCount: PropTypes.number.isRequired,
  loadingText: PropTypes.string.isRequired,
  emptyText: PropTypes.string.isRequired,
  children: PropTypes.node,
};

export function OrgUnitActionRow({
  isActive,
  isEditing,
  busy,
  primaryContent,
  editContent,
  onSave,
  onCancel,
  onToggle,
  onEdit,
  onDelete,
}) {
  return (
    <div
      className={`flex flex-col gap-2 px-3.5 py-2.5 text-sm transition sm:flex-row sm:items-center sm:justify-between sm:gap-3 ${
        isEditing ? 'bg-red-50/40 dark:bg-red-950/15' : 'hover:bg-surface-low/60 dark:hover:bg-[#222222]'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {!isEditing && (
          <span
            aria-hidden="true"
            className={`size-2 shrink-0 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
          />
        )}
        <div className="min-w-0 flex-1">{isEditing ? editContent : primaryContent}</div>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-1.5">
        {isEditing ? (
          <>
            <button
              type="button"
              data-dls-action-ignore="true"
              disabled={busy}
              onClick={onSave}
              aria-label="Simpan"
              title="Simpan"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Check className="size-4" />
            </button>
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={onCancel}
              aria-label="Batal"
              title="Batal"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-outline/70 bg-white text-muted transition hover:bg-surface-low hover:text-on-surface dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
            >
              <X className="size-4" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              data-dls-action-ignore="true"
              disabled={busy}
              onClick={onToggle}
              className={`h-8 cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                isActive
                  ? 'border-outline/70 text-on-surface hover:bg-surface-low dark:border-[#3f3f3f]'
                  : 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
              }`}
            >
              {isActive ? 'Nonaktifkan' : 'Aktifkan'}
            </button>
            <button
              type="button"
              data-dls-action-ignore="true"
              disabled={busy}
              onClick={onEdit}
              aria-label="Edit"
              title="Edit"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-outline/70 text-on-surface transition hover:bg-surface-low disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#3f3f3f]"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              data-dls-action-ignore="true"
              disabled={busy}
              onClick={onDelete}
              aria-label="Hapus"
              title="Hapus"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900/50 dark:hover:bg-red-950/30"
            >
              <Trash2 className="size-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

OrgUnitActionRow.propTypes = {
  isActive: PropTypes.bool,
  isEditing: PropTypes.bool,
  busy: PropTypes.bool,
  primaryContent: PropTypes.node,
  editContent: PropTypes.node,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  onToggle: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
};
