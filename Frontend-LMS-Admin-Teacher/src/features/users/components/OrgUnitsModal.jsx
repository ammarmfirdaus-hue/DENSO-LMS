import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Building2, Briefcase, MapPin, Plus } from 'lucide-react';
import Modal from '../../../components/Modal';
import Button from '../../../components/Button';
import PlantUnitsTab from './PlantUnitsTab';
import { api } from '../../../api/client';
import showAlert from '../../../utils/alert';
import { useOrgUnits } from '../../../utils/org-units';
import { filterOrgUnitItems, OrgUnitActionRow, OrgUnitListFrame, OrgUnitListToolbar } from './orgUnitsShared';

function countStatus(items) {
  let active = 0;
  let inactive = 0;
  for (const item of items || []) {
    if (item.is_active === false) inactive += 1;
    else active += 1;
  }
  return { active, inactive };
}

// Master-data modal for creating, renaming, toggling, and deleting departments, positions, and plant placements.
export default function OrgUnitsModal({ isOpen, onClose, onChanged }) {
  const { departments, positions, plants, loading, refresh } = useOrgUnits(true);
  const [tab, setTab] = useState('departments');
  const [newDeptName, setNewDeptName] = useState('');
  const [newPosName, setNewPosName] = useState('');
  const [newPosDeptId, setNewPosDeptId] = useState('');
  const [deptSearch, setDeptSearch] = useState('');
  const [deptStatus, setDeptStatus] = useState('all');
  const [posSearch, setPosSearch] = useState('');
  const [posStatus, setPosStatus] = useState('all');
  const [posDeptFilter, setPosDeptFilter] = useState('all');
  const [editingDept, setEditingDept] = useState(null);
  const [editingPos, setEditingPos] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) refresh();
  }, [isOpen, refresh]);

  const activeDepartments = useMemo(() => (departments || []).filter((d) => d.is_active !== false), [departments]);

  const filteredDepartments = useMemo(
    () => filterOrgUnitItems(departments, deptSearch, deptStatus),
    [departments, deptSearch, deptStatus]
  );

  const filteredPositions = useMemo(() => {
    const base = filterOrgUnitItems(positions, posSearch, posStatus);
    if (posDeptFilter === 'all') return base;
    if (posDeptFilter === 'general') return base.filter((p) => !p.department_id);
    return base.filter((p) => String(p.department_id || '') === String(posDeptFilter));
  }, [positions, posSearch, posStatus, posDeptFilter]);

  const itemsByTab = { departments, positions, plants };
  const activeTabItems = itemsByTab[tab] || plants;
  const activeTabStats = countStatus(activeTabItems);

  function switchTab(nextTab) {
    setTab(nextTab);
    setEditingDept(null);
    setEditingPos(null);
  }

  async function notifyUpdated() {
    await refresh();
    onChanged?.();
  }

  async function handleAddDepartment(e) {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    setBusy(true);
    try {
      await api('/org-units/departments', {
        method: 'POST',
        body: JSON.stringify({ name: newDeptName.trim() }),
      });
      setNewDeptName('');
      await notifyUpdated();
    } catch (error) {
      void showAlert.error('Gagal Menambah Departemen', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveDepartment(dept) {
    if (!editingDept?.name?.trim()) return;
    setBusy(true);
    try {
      await api(`/org-units/departments/${dept.department_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editingDept.name.trim() }),
      });
      setEditingDept(null);
      await notifyUpdated();
    } catch (error) {
      void showAlert.error('Gagal Memperbarui Departemen', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleDepartment(dept) {
    setBusy(true);
    try {
      await api(`/org-units/departments/${dept.department_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !dept.is_active }),
      });
      await notifyUpdated();
    } catch (error) {
      void showAlert.error('Gagal Mengubah Status', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteDepartment(dept) {
    const ok = await showAlert.confirm({
      title: 'Hapus Departemen?',
      text: `Departemen "${dept.name}" akan dihapus dari daftar pilihan.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api(`/org-units/departments/${dept.department_id}`, { method: 'DELETE' });
      await notifyUpdated();
    } catch (error) {
      void showAlert.error('Gagal Menghapus Departemen', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPosition(e) {
    e.preventDefault();
    if (!newPosName.trim()) return;
    setBusy(true);
    try {
      await api('/org-units/positions', {
        method: 'POST',
        body: JSON.stringify({
          name: newPosName.trim(),
          department_id: newPosDeptId ? Number(newPosDeptId) : null,
        }),
      });
      setNewPosName('');
      await notifyUpdated();
    } catch (error) {
      void showAlert.error('Gagal Menambah Jabatan', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePosition(pos) {
    if (!editingPos?.name?.trim()) return;
    setBusy(true);
    try {
      await api(`/org-units/positions/${pos.position_id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editingPos.name.trim(),
          department_id: editingPos.department_id ? Number(editingPos.department_id) : null,
        }),
      });
      setEditingPos(null);
      await notifyUpdated();
    } catch (error) {
      void showAlert.error('Gagal Memperbarui Jabatan', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePosition(pos) {
    setBusy(true);
    try {
      await api(`/org-units/positions/${pos.position_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !pos.is_active }),
      });
      await notifyUpdated();
    } catch (error) {
      void showAlert.error('Gagal Mengubah Status', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePosition(pos) {
    const ok = await showAlert.confirm({
      title: 'Hapus Jabatan / Posisi?',
      text: `Jabatan "${pos.name}" akan dihapus dari daftar pilihan.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api(`/org-units/positions/${pos.position_id}`, { method: 'DELETE' });
      await notifyUpdated();
    } catch (error) {
      void showAlert.error('Gagal Menghapus Jabatan', error.message);
    } finally {
      setBusy(false);
    }
  }

  const tabs = [
    { id: 'departments', label: `Departemen (${departments.length})`, icon: Building2 },
    { id: 'positions', label: `Jabatan / Posisi (${positions.length})`, icon: Briefcase },
    { id: 'plants', label: `Penempatan Plant (${plants.length})`, icon: MapPin },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      eyebrow="Master Data Organisasi"
      icon={<Building2 className="size-5" />}
      title="Kelola Departemen, Jabatan & Plant"
      subtitle="Master data pilihan dropdown Departemen, Jabatan / Posisi, dan Penempatan Plant untuk semua role."
      maxWidth="2xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
              <strong className="font-semibold text-on-surface">{activeTabStats.active}</strong> aktif
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
              <strong className="font-semibold text-on-surface">{activeTabStats.inactive}</strong> nonaktif
            </span>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div
          aria-label="Kategori master data organisasi"
          className="grid grid-cols-1 gap-1.5 rounded-xl border border-outline/50 bg-surface-low p-1 sm:grid-cols-3 dark:border-[#2e2e2e] dark:bg-[#141414]"
        >
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                data-dls-action-ignore="true"
                onClick={() => switchTab(item.id)}
                className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-muted hover:bg-white/70 hover:text-on-surface dark:hover:bg-[#222222]'
                }`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'plants' && <PlantUnitsTab plants={plants} loading={loading} onChanged={notifyUpdated} />}

        {tab === 'departments' && (
          <div className="space-y-3.5">
            <form
              onSubmit={handleAddDepartment}
              data-persist-form="true"
              className="grid grid-cols-1 gap-3 rounded-xl border border-outline/50 bg-surface-low/60 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end dark:border-[#2e2e2e] dark:bg-[#141414]"
            >
              <div className="min-w-0">
                <label htmlFor="org-unit-new-dept" className="mb-1.5 block text-xs font-semibold text-on-surface">
                  Departemen Baru
                </label>
                <input
                  id="org-unit-new-dept"
                  type="text"
                  required
                  maxLength={120}
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="Nama departemen baru (misal: Produksi, Engineering)..."
                  className="h-11 w-full rounded-lg border border-outline/80 bg-white px-3.5 text-sm text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="h-11 w-full shrink-0 whitespace-nowrap sm:w-auto"
                disabled={busy}
                icon={<Plus className="size-4" />}
              >
                Tambah Departemen
              </Button>
            </form>

            <OrgUnitListToolbar
              query={deptSearch}
              onQueryChange={setDeptSearch}
              statusFilter={deptStatus}
              onStatusFilterChange={setDeptStatus}
              placeholder="Cari nama departemen..."
            />

            <OrgUnitListFrame
              loading={loading}
              totalCount={departments.length}
              filteredCount={filteredDepartments.length}
              loadingText="Memuat daftar departemen..."
              emptyText="Belum ada data departemen."
            >
              {filteredDepartments.map((dept) => {
                const isEditing = editingDept?.department_id === dept.department_id;
                return (
                  <OrgUnitActionRow
                    key={dept.department_id}
                    isActive={dept.is_active !== false}
                    isEditing={isEditing}
                    busy={busy}
                    primaryContent={
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`truncate font-medium ${dept.is_active ? 'text-on-surface' : 'text-muted line-through'}`}
                        >
                          {dept.name}
                        </span>
                        {!dept.is_active && (
                          <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-[#2a2a2a] dark:text-[#a1a1a1]">
                            Nonaktif
                          </span>
                        )}
                      </div>
                    }
                    editContent={
                      <input
                        type="text"
                        maxLength={120}
                        data-no-persist="true"
                        value={editingDept?.name || ''}
                        onChange={(e) => setEditingDept({ ...editingDept, name: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveDepartment(dept);
                          } else if (e.key === 'Escape') {
                            setEditingDept(null);
                          }
                        }}
                        className="h-9 w-full rounded-lg border border-primary bg-white px-3 text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary/15 dark:bg-[#1a1a1a] dark:text-[#ededed]"
                      />
                    }
                    onSave={() => handleSaveDepartment(dept)}
                    onCancel={() => setEditingDept(null)}
                    onToggle={() => handleToggleDepartment(dept)}
                    onEdit={() => setEditingDept({ ...dept })}
                    onDelete={() => handleDeleteDepartment(dept)}
                  />
                );
              })}
            </OrgUnitListFrame>
          </div>
        )}

        {tab === 'positions' && (
          <div className="space-y-3.5">
            <form
              onSubmit={handleAddPosition}
              data-persist-form="true"
              className="grid grid-cols-1 gap-3 rounded-xl border border-outline/50 bg-surface-low/60 p-4 sm:grid-cols-[minmax(0,1fr)_220px_auto] sm:items-end dark:border-[#2e2e2e] dark:bg-[#141414]"
            >
              <div className="min-w-0">
                <label htmlFor="org-unit-new-pos" className="mb-1.5 block text-xs font-semibold text-on-surface">
                  Nama Jabatan / Posisi
                </label>
                <input
                  id="org-unit-new-pos"
                  type="text"
                  required
                  maxLength={120}
                  value={newPosName}
                  onChange={(e) => setNewPosName(e.target.value)}
                  placeholder="Nama jabatan / posisi baru (misal: Operator, Leader)..."
                  className="h-11 w-full rounded-lg border border-outline/80 bg-white px-3.5 text-sm text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="org-unit-new-pos-dept" className="mb-1.5 block text-xs font-semibold text-on-surface">
                  Departemen
                </label>
                <select
                  id="org-unit-new-pos-dept"
                  value={newPosDeptId}
                  onChange={(e) => setNewPosDeptId(e.target.value)}
                  aria-label="Departemen untuk jabatan baru"
                  className="h-11 w-full rounded-lg border border-outline/80 bg-white px-3 text-sm text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                >
                  <option value="">Umum (Semua Departemen)</option>
                  {activeDepartments.map((d) => (
                    <option key={d.department_id} value={d.department_id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="h-11 w-full shrink-0 whitespace-nowrap sm:w-auto"
                disabled={busy}
                icon={<Plus className="size-4" />}
              >
                Tambah
              </Button>
            </form>

            <OrgUnitListToolbar
              query={posSearch}
              onQueryChange={setPosSearch}
              statusFilter={posStatus}
              onStatusFilterChange={setPosStatus}
              placeholder="Cari jabatan atau departemen..."
              extraFilter={
                <select
                  value={posDeptFilter}
                  onChange={(e) => setPosDeptFilter(e.target.value)}
                  aria-label="Filter departemen"
                  className="h-9 rounded-lg border border-outline/70 bg-white px-2.5 text-[11px] font-medium text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                >
                  <option value="all">Semua Departemen</option>
                  <option value="general">Umum</option>
                  {departments.map((d) => (
                    <option key={d.department_id} value={String(d.department_id)}>
                      {d.name}
                    </option>
                  ))}
                </select>
              }
            />

            <OrgUnitListFrame
              loading={loading}
              totalCount={positions.length}
              filteredCount={filteredPositions.length}
              loadingText="Memuat daftar jabatan..."
              emptyText="Belum ada data jabatan."
            >
              {filteredPositions.map((pos) => {
                const isEditing = editingPos?.position_id === pos.position_id;
                const editDeptOptions = departments.filter(
                  (d) => d.is_active !== false || String(d.department_id) === String(editingPos?.department_id || '')
                );
                return (
                  <OrgUnitActionRow
                    key={pos.position_id}
                    isActive={pos.is_active !== false}
                    isEditing={isEditing}
                    busy={busy}
                    primaryContent={
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`truncate font-medium ${pos.is_active ? 'text-on-surface' : 'text-muted line-through'}`}
                          >
                            {pos.name}
                          </span>
                          {!pos.is_active && (
                            <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-[#2a2a2a] dark:text-[#a1a1a1]">
                              Nonaktif
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-muted">
                          {pos.department_name || 'Umum (Semua Departemen)'}
                        </p>
                      </div>
                    }
                    editContent={
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_210px]" data-no-persist="true">
                        <input
                          type="text"
                          maxLength={120}
                          value={editingPos?.name || ''}
                          onChange={(e) => setEditingPos({ ...editingPos, name: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSavePosition(pos);
                            } else if (e.key === 'Escape') {
                              setEditingPos(null);
                            }
                          }}
                          className="h-9 w-full rounded-lg border border-primary bg-white px-3 text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary/15 dark:bg-[#1a1a1a] dark:text-[#ededed]"
                        />
                        <select
                          value={editingPos?.department_id || ''}
                          onChange={(e) => setEditingPos({ ...editingPos, department_id: e.target.value || null })}
                          className="h-9 w-full rounded-lg border border-outline/80 bg-white px-2.5 text-xs text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                        >
                          <option value="">Umum (Semua)</option>
                          {editDeptOptions.map((d) => (
                            <option key={d.department_id} value={d.department_id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    }
                    onSave={() => handleSavePosition(pos)}
                    onCancel={() => setEditingPos(null)}
                    onToggle={() => handleTogglePosition(pos)}
                    onEdit={() => setEditingPos({ ...pos })}
                    onDelete={() => handleDeletePosition(pos)}
                  />
                );
              })}
            </OrgUnitListFrame>
          </div>
        )}
      </div>
    </Modal>
  );
}

OrgUnitsModal.propTypes = {
  isOpen: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onChanged: PropTypes.func,
};
