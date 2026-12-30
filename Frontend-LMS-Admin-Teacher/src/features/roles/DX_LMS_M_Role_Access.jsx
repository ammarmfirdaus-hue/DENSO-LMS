import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import useAutoClear from '../../hooks/useAutoClear';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  RotateCcw,
  Save
} from 'lucide-react';
import { api } from '../../api/client';
import PageHeader from '../../components/PageHeader';
import Card from '../../components/Card';
import Button from '../../components/Button';
import ToggleSwitch from '../../components/ToggleSwitch';
import StatusBadge from '../../components/StatusBadge';
import SearchInput from '../../components/SearchInput';
import ListSkeleton from '../../components/ListSkeleton';
import showAlert from '../../utils/alert';

const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

const RISK_META = {
  low: {
    label: 'Rendah',
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
  },
  medium: {
    label: 'Menengah',
    className:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300'
  },
  high: {
    label: 'Tinggi',
    className:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300'
  },
  critical: {
    label: 'Kritis',
    className:
      'border-red-200 bg-red-50 text-red-700 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-300'
  }
};

function hasPermissionChanges(savedRole, draftPermissions) {
  const prev = new Set(savedRole?.permissions || []);
  const next = new Set(draftPermissions || []);
  if (prev.size !== next.size) return true;
  for (const key of prev) {
    if (!next.has(key)) return true;
  }
  return false;
}

function buildPermissionToggleTitle(locked, checked, permLabel, roleName) {
  if (locked) return 'Izin ini wajib aktif untuk Administrator.';
  return `${checked ? 'Nonaktifkan' : 'Aktifkan'} ${permLabel} untuk ${roleName}`;
}

async function saveModifiedRolesSequentially(roles, drafts, index = 0) {
  if (index >= roles.length) return;
  const role = roles[index];
  await api(`/roles/${encodeURIComponent(role.role_key)}`, {
    method: 'PUT',
    body: JSON.stringify({
      displayName: role.display_name,
      description: role.description,
      canAccessStaffPortal: Boolean(role.can_access_staff_portal),
      permissions: drafts[role.role_key] || [],
      note: 'Pembaruan melalui Matriks Hak Akses'
    })
  });
  await saveModifiedRolesSequentially(roles, drafts, index + 1);
}

// Clean matrix-only RBAC permission page for comparing and toggling permissions across roles.
export default function RoleAccessPage({ onPermissionsUpdated }) {
  const [snapshot, setSnapshot] = useState({ catalog: [], categories: [], roles: [] });
  const [drafts, setDrafts] = useState({});
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoClear(notice, setNotice);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api('/roles');
      setSnapshot({
        catalog: data.catalog || [],
        categories: data.categories || [],
        roles: data.roles || []
      });
      const nextDrafts = {};
      for (const role of data.roles || []) {
        nextDrafts[role.role_key] = [...(role.permissions || [])];
      }
      setDrafts(nextDrafts);
      setError('');
    } catch (e) {
      const msg = e.message || 'Gagal memuat matriks hak akses.';
      setError(msg);
      void showAlert.error('Gagal Memuat Hak Akses', msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api('/roles')
      .then((data) => {
        if (!active) return;
        setSnapshot({
          catalog: data.catalog || [],
          categories: data.categories || [],
          roles: data.roles || []
        });
        const nextDrafts = {};
        for (const role of data.roles || []) {
          nextDrafts[role.role_key] = [...(role.permissions || [])];
        }
        setDrafts(nextDrafts);
        setError('');
      })
      .catch((e) => {
        if (!active) return;
        const msg = e.message || 'Gagal memuat matriks hak akses.';
        setError(msg);
        void showAlert.error('Gagal Memuat Hak Akses', msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const modifiedRoles = useMemo(
    () =>
      (snapshot.roles || []).filter((role) =>
        hasPermissionChanges(role, drafts[role.role_key])
      ),
    [snapshot.roles, drafts]
  );

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (snapshot.catalog || []).filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return `${item.key} ${item.label} ${item.description} ${item.categoryLabel}`
        .toLowerCase()
        .includes(q);
    });
  }, [snapshot.catalog, categoryFilter, search]);

  function togglePermission(roleKey, permKey, enabled) {
    if (roleKey === 'admin' && permKey === 'roles.manage' && !enabled) {
      void showAlert.info(
        'Izin Terproteksi',
        'Izin Kelola Matriks Role & Hak Akses wajib tetap aktif untuk Administrator agar mencegah lockout.'
      );
      return;
    }
    setDrafts((prev) => {
      const set = new Set(prev[roleKey] || []);
      if (enabled) set.add(permKey);
      else set.delete(permKey);
      return { ...prev, [roleKey]: Array.from(set) };
    });
  }

  function resetAllDrafts() {
    const restored = {};
    for (const role of snapshot.roles || []) {
      restored[role.role_key] = [...(role.permissions || [])];
    }
    setDrafts(restored);
    setNotice('');
  }

  // Persists only modified roles while keeping existing role metadata and portal access flags intact.
  async function saveChanges() {
    if (!modifiedRoles.length) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await saveModifiedRolesSequentially(modifiedRoles, drafts);
      await loadSnapshot();
      await onPermissionsUpdated?.();
      const msg = `Hak akses untuk ${modifiedRoles.map((r) => r.display_name).join(', ')} berhasil disimpan.`;
      setNotice(msg);
      void showAlert.success('Hak Akses Tersimpan', msg);
    } catch (e) {
      const msg = e.message || 'Gagal menyimpan perubahan hak akses.';
      setError(msg);
      void showAlert.error('Gagal Menyimpan Hak Akses', msg);
    } finally {
      setSaving(false);
    }
  }

  const totalCatalogCount = snapshot.catalog.length;

  return (
    <div className="min-w-0 space-y-4 pb-10 sm:space-y-5">
      <PageHeader
        eyebrow="Keamanan & RBAC"
        title="Role & Hak Akses"
        description="Atur izin setiap role secara langsung melalui matriks terpadu."
        onRefresh={loadSnapshot}
        refreshing={loading}
        refreshDisabled={saving}
        actions={
          modifiedRoles.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                icon={<RotateCcw className="size-4" />}
                onClick={resetAllDrafts}
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                loading={saving}
                disabled={saving}
                icon={<Save className="size-4" />}
                onClick={saveChanges}
              >
                Simpan ({modifiedRoles.length})
              </Button>
            </div>
          ) : null
        }
      />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <output
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          <span>{notice}</span>
        </output>
      )}

      <Card
        title="Matriks Hak Akses"
        subtitle={`Menampilkan ${filteredCatalog.length} dari ${totalCatalogCount} izin sistem.`}
        action={
          modifiedRoles.length > 0 && (
            <StatusBadge
              status="warning"
              label={`${modifiedRoles.length} role belum disimpan`}
            />
          )
        }
      >
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_240px]">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            id="roles-permission-search"
            name="roles_permission_search"
            aria-label="Cari izin atau kunci modul"
            placeholder="Cari izin atau kunci modul..."
            className={`${INPUT_CLASS} pl-9`}
          />

          <select
            aria-label="Filter modul"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="all">Semua Modul ({snapshot.categories.length})</option>
            {snapshot.categories.map((cat) => (
              <option key={cat.key} value={cat.key}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <ListSkeleton variant="rows" count={6} />
        ) : (
          <div className="relative overflow-x-auto rounded-xl border border-outline/60 dark:border-[#3f3f3f]">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-outline/60 bg-[#f3f1ee] text-[11px] font-bold uppercase tracking-wider text-[#25292e] dark:border-[#3f3f3f] dark:bg-[#202020] dark:text-[#ededed]">
                  <th className="px-4 py-3 text-center">Modul &amp; Izin</th>
                  {snapshot.roles.map((role) => (
                    <th key={role.role_key} className="w-32 px-3 py-3 text-center">
                      <span className="block text-[#25292e] dark:text-[#ededed]">
                        {role.display_name}
                      </span>
                      <span className="font-mono text-[10px] font-normal text-muted">
                        {(drafts[role.role_key] || []).length}/{totalCatalogCount}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline/40 dark:divide-[#2e2e2e]">
                {filteredCatalog.length === 0 ? (
                  <tr className="dls-empty-row">
                    <td
                      colSpan={snapshot.roles.length + 1}
                      className="dls-empty-cell px-4 py-10 text-center text-sm text-muted"
                    >
                      <div className="dls-empty-state flex w-full flex-col items-center justify-center text-center">
                        <p className="text-sm font-medium text-muted">
                          Tidak ada izin yang cocok dengan filter pencarian.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredCatalog.map((perm) => {
                    const risk = RISK_META[perm.riskLevel] || RISK_META.low;
                    return (
                      <tr
                        key={perm.key}
                        className="transition hover:bg-surface-low/50 dark:hover:bg-[#242424]/40"
                      >
                        <td className="px-4 py-3 text-left">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-on-surface">{perm.label}</span>
                            <span
                              className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${risk.className}`}
                            >
                              {risk.label}
                            </span>
                            {perm.systemProtectedForAdmin && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8]"
                                title="Wajib aktif pada Administrator"
                              >
                                <Lock className="size-2.5" />
                                Terkunci
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {perm.categoryLabel} · <span className="font-mono">{perm.key}</span>
                          </p>
                        </td>
                        {snapshot.roles.map((role) => {
                          const checked = (drafts[role.role_key] || []).includes(perm.key);
                          const locked =
                            role.role_key === 'admin' && Boolean(perm.systemProtectedForAdmin);
                          return (
                            <td key={`${perm.key}-${role.role_key}`} className="px-3 py-3 text-center">
                              <div className="flex items-center justify-center">
                                <ToggleSwitch
                                  checked={checked}
                                  compact
                                  disabled={locked || saving}
                                  ariaLabel={`${perm.label} untuk ${role.display_name}`}
                                  title={buildPermissionToggleTitle(locked, checked, perm.label, role.display_name)}
                                  onChange={(nextVal) =>
                                    togglePermission(role.role_key, perm.key, nextVal)
                                  }
                                />
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

RoleAccessPage.propTypes = {
  onPermissionsUpdated: PropTypes.func,
};
