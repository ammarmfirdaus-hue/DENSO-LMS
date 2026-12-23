import { useEffect, useState } from 'react';
import { Building2, Briefcase, MapPin, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import Modal from '../../components/Modal';
import Button from '../../components/Button';
import PlantUnitsTab from './PlantUnitsTab';
import { api } from '../../api/client';
import showAlert from '../../utils/alert';
import { useOrgUnits } from '../../utils/org-units';

// Master-data modal for creating, renaming, toggling, and deleting departments, positions, and plant placements.
export default function OrgUnitsModal({ isOpen, onClose, onChanged }) {
  const { departments, positions, plants, loading, refresh } = useOrgUnits(true);
  const [tab, setTab] = useState('departments');
  const [newDeptName, setNewDeptName] = useState('');
  const [newPosName, setNewPosName] = useState('');
  const [newPosDeptId, setNewPosDeptId] = useState('');
  const [editingDept, setEditingDept] = useState(null);
  const [editingPos, setEditingPos] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) refresh();
  }, [isOpen, refresh]);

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
        body: JSON.stringify({ name: newDeptName.trim() })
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
        body: JSON.stringify({ name: editingDept.name.trim() })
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
        body: JSON.stringify({ is_active: !dept.is_active })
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
      danger: true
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
          department_id: newPosDeptId ? Number(newPosDeptId) : null
        })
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
          department_id: editingPos.department_id ? Number(editingPos.department_id) : null
        })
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
        body: JSON.stringify({ is_active: !pos.is_active })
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
      danger: true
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

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Kelola Departemen, Jabatan & Plant"
      subtitle="Master data pilihan dropdown Departemen, Jabatan / Posisi, dan Penempatan Plant untuk semua role."
      maxWidth="3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 border-b border-outline/40 pb-3 dark:border-[#2e2e2e]">
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => setTab('departments')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              tab === 'departments'
                ? 'bg-primary text-white shadow-sm'
                : 'border border-outline/50 bg-transparent text-on-surface dark:border-[#3f3f3f]'
            }`}
          >
            <Building2 className="size-4" />
            <span>Departemen ({departments.length})</span>
          </button>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => setTab('positions')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              tab === 'positions'
                ? 'bg-primary text-white shadow-sm'
                : 'border border-outline/50 bg-transparent text-on-surface dark:border-[#3f3f3f]'
            }`}
          >
            <Briefcase className="size-4" />
            <span>Jabatan / Posisi ({positions.length})</span>
          </button>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => setTab('plants')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              tab === 'plants'
                ? 'bg-primary text-white shadow-sm'
                : 'border border-outline/50 bg-transparent text-on-surface dark:border-[#3f3f3f]'
            }`}
          >
            <MapPin className="size-4" />
            <span>Penempatan Plant ({plants.length})</span>
          </button>
        </div>

        {tab === 'plants' ? (
          <PlantUnitsTab plants={plants} loading={loading} onChanged={notifyUpdated} />
        ) : tab === 'departments' ? (
          <div className="space-y-4">
            <form onSubmit={handleAddDepartment} data-persist-form="true" className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                required
                maxLength={120}
                value={newDeptName}
                onChange={(e) => setNewDeptName(e.target.value)}
                placeholder="Nama departemen baru (misal: Produksi, Engineering)..."
                className="h-10 flex-1 rounded-lg border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
              />
              <Button type="submit" variant="primary" size="sm" disabled={busy} icon={<Plus className="size-4" />}>
                Tambah Departemen
              </Button>
            </form>

            <div className="max-h-80 divide-y divide-outline/30 overflow-y-auto rounded-xl border border-outline/40 dark:divide-[#2e2e2e] dark:border-[#2e2e2e]">
              {loading ? (
                <p className="p-4 text-center text-xs text-muted">Memuat daftar departemen...</p>
              ) : departments.length === 0 ? (
                <p className="p-4 text-center text-xs text-muted">Belum ada data departemen.</p>
              ) : (
                departments.map((dept) => {
                  const isEditing = editingDept?.department_id === dept.department_id;
                  return (
                    <div key={dept.department_id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      {isEditing ? (
                        <input
                          type="text"
                          data-no-persist="true"
                          value={editingDept.name}
                          onChange={(e) => setEditingDept({ ...editingDept, name: e.target.value })}
                          className="h-8 flex-1 rounded-md border border-primary bg-white px-2.5 text-sm dark:bg-[#1a1a1a]"
                        />
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`truncate font-medium ${dept.is_active ? 'text-on-surface' : 'text-muted line-through'}`}>
                            {dept.name}
                          </span>
                          {!dept.is_active && (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-[#242424] dark:text-[#8f8f8f]">
                              Nonaktif
                            </span>
                          )}
                        </div>
                      )}
                      <div className="flex shrink-0 items-center gap-1.5">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              data-dls-action-ignore="true"
                              disabled={busy}
                              onClick={() => handleSaveDepartment(dept)}
                              className="inline-flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                              title="Simpan"
                            >
                              <Check className="size-4" />
                            </button>
                            <button
                              type="button"
                              data-dls-action-ignore="true"
                              onClick={() => setEditingDept(null)}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-outline text-muted hover:bg-surface-low cursor-pointer"
                              title="Batal"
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
                              onClick={() => handleToggleDepartment(dept)}
                              className="rounded-lg border border-outline/60 px-2 py-1 text-[11px] font-semibold text-on-surface hover:bg-surface-low cursor-pointer dark:border-[#3f3f3f]"
                            >
                              {dept.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button
                              type="button"
                              data-dls-action-ignore="true"
                              onClick={() => setEditingDept({ ...dept })}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-outline/60 text-on-surface hover:bg-surface-low cursor-pointer dark:border-[#3f3f3f]"
                              title="Edit"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              data-dls-action-ignore="true"
                              disabled={busy}
                              onClick={() => handleDeleteDepartment(dept)}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer dark:border-red-900/50 dark:hover:bg-red-950/30"
                              title="Hapus"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <form onSubmit={handleAddPosition} data-persist-form="true" className="grid gap-2 sm:grid-cols-[1fr_200px_auto]">
              <input
                type="text"
                required
                maxLength={120}
                value={newPosName}
                onChange={(e) => setNewPosName(e.target.value)}
                placeholder="Nama jabatan / posisi baru (misal: Operator, Leader)..."
                className="h-10 rounded-lg border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
              />
              <select
                value={newPosDeptId}
                onChange={(e) => setNewPosDeptId(e.target.value)}
                className="h-10 rounded-lg border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
              >
                <option value="">Umum (Semua Departemen)</option>
                {departments.map((d) => (
                  <option key={d.department_id} value={d.department_id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="primary" size="sm" disabled={busy} icon={<Plus className="size-4" />}>
                Tambah
              </Button>
            </form>

            <div className="max-h-80 divide-y divide-outline/30 overflow-y-auto rounded-xl border border-outline/40 dark:divide-[#2e2e2e] dark:border-[#2e2e2e]">
              {loading ? (
                <p className="p-4 text-center text-xs text-muted">Memuat daftar jabatan...</p>
              ) : positions.length === 0 ? (
                <p className="p-4 text-center text-xs text-muted">Belum ada data jabatan.</p>
              ) : (
                positions.map((pos) => {
                  const isEditing = editingPos?.position_id === pos.position_id;
                  return (
                    <div key={pos.position_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                      {isEditing ? (
                        <div className="flex flex-1 flex-wrap gap-2" data-no-persist="true">
                          <input
                            type="text"
                            value={editingPos.name}
                            onChange={(e) => setEditingPos({ ...editingPos, name: e.target.value })}
                            className="h-8 flex-1 min-w-[160px] rounded-md border border-primary bg-white px-2.5 text-sm dark:bg-[#1a1a1a]"
                          />
                          <select
                            value={editingPos.department_id || ''}
                            onChange={(e) => setEditingPos({ ...editingPos, department_id: e.target.value || null })}
                            className="h-8 rounded-md border border-outline bg-white px-2 text-xs dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
                          >
                            <option value="">Umum (Semua)</option>
                            {departments.map((d) => (
                              <option key={d.department_id} value={d.department_id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className={`truncate font-medium ${pos.is_active ? 'text-on-surface' : 'text-muted line-through'}`}>
                              {pos.name}
                            </span>
                            {!pos.is_active && (
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-[#242424] dark:text-[#8f8f8f]">
                                Nonaktif
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted">
                            {pos.department_name || 'Umum (Semua Departemen)'}
                          </p>
                        </div>
                      )}
                      <div className="flex shrink-0 items-center gap-1.5">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              data-dls-action-ignore="true"
                              disabled={busy}
                              onClick={() => handleSavePosition(pos)}
                              className="inline-flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                              title="Simpan"
                            >
                              <Check className="size-4" />
                            </button>
                            <button
                              type="button"
                              data-dls-action-ignore="true"
                              onClick={() => setEditingPos(null)}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-outline text-muted hover:bg-surface-low cursor-pointer"
                              title="Batal"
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
                              onClick={() => handleTogglePosition(pos)}
                              className="rounded-lg border border-outline/60 px-2 py-1 text-[11px] font-semibold text-on-surface hover:bg-surface-low cursor-pointer dark:border-[#3f3f3f]"
                            >
                              {pos.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button
                              type="button"
                              data-dls-action-ignore="true"
                              onClick={() => setEditingPos({ ...pos })}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-outline/60 text-on-surface hover:bg-surface-low cursor-pointer dark:border-[#3f3f3f]"
                              title="Edit"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              data-dls-action-ignore="true"
                              disabled={busy}
                              onClick={() => handleDeletePosition(pos)}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer dark:border-red-900/50 dark:hover:bg-red-950/30"
                              title="Hapus"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

