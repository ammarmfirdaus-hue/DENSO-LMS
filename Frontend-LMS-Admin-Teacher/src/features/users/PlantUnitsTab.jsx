import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import Button from '../../components/Button';
import { api } from '../../api/client';
import showAlert from '../../utils/alert';

// Inline CRUD tab for managing Penempatan Plant dropdown options.
export default function PlantUnitsTab({ plants, loading, onChanged }) {
  const [newPlantName, setNewPlantName] = useState('');
  const [editingPlant, setEditingPlant] = useState(null);
  const [busy, setBusy] = useState(false);

  async function handleAddPlant(e) {
    e.preventDefault();
    const name = newPlantName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await api('/org-units/plants', {
        method: 'POST',
        body: JSON.stringify({ name })
      });
      setNewPlantName('');
      await onChanged?.();
    } catch (error) {
      void showAlert.error('Gagal Menambah Plant', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePlant(plant) {
    const name = editingPlant?.name?.trim();
    if (!name) return;
    setBusy(true);
    try {
      await api(`/org-units/plants/${plant.plant_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name })
      });
      setEditingPlant(null);
      await onChanged?.();
    } catch (error) {
      void showAlert.error('Gagal Memperbarui Plant', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePlant(plant) {
    setBusy(true);
    try {
      await api(`/org-units/plants/${plant.plant_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !plant.is_active })
      });
      await onChanged?.();
    } catch (error) {
      void showAlert.error('Gagal Mengubah Status', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePlant(plant) {
    const ok = await showAlert.confirm({
      title: 'Hapus Penempatan Plant?',
      text: `Penempatan plant "${plant.name}" akan dihapus dari daftar pilihan.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      danger: true
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api(`/org-units/plants/${plant.plant_id}`, { method: 'DELETE' });
      await onChanged?.();
    } catch (error) {
      void showAlert.error('Gagal Menghapus Plant', error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleAddPlant} data-persist-form="true" className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          required
          maxLength={80}
          value={newPlantName}
          onChange={(e) => setNewPlantName(e.target.value)}
          placeholder="Nama penempatan plant baru (misal: Bekasi, Fajar, Sunter)..."
          className="h-10 flex-1 rounded-lg border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
        />
        <Button type="submit" variant="primary" size="sm" disabled={busy} icon={<Plus className="size-4" />}>
          Tambah Plant
        </Button>
      </form>

      <div className="max-h-80 divide-y divide-outline/30 overflow-y-auto rounded-xl border border-outline/40 dark:divide-[#2e2e2e] dark:border-[#2e2e2e]">
        {loading ? (
          <p className="p-4 text-center text-xs text-muted">Memuat daftar penempatan plant...</p>
        ) : plants.length === 0 ? (
          <p className="p-4 text-center text-xs text-muted">Belum ada data penempatan plant.</p>
        ) : (
          plants.map((plant) => {
            const isEditing = editingPlant?.plant_id === plant.plant_id;
            return (
              <div key={plant.plant_id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                {isEditing ? (
                  <input
                    type="text"
                    maxLength={80}
                    data-no-persist="true"
                    value={editingPlant.name}
                    onChange={(e) => setEditingPlant({ ...editingPlant, name: e.target.value })}
                    className="h-8 flex-1 rounded-md border border-primary bg-white px-2.5 text-sm dark:bg-[#1a1a1a]"
                  />
                ) : (
                  <div className="flex min-w-0 items-center gap-2">
                    <span className={`truncate font-medium ${plant.is_active ? 'text-on-surface' : 'text-muted line-through'}`}>
                      {plant.name}
                    </span>
                    {!plant.is_active && (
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
                        onClick={() => handleSavePlant(plant)}
                        className="inline-flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                        title="Simpan"
                      >
                        <Check className="size-4" />
                      </button>
                      <button
                        type="button"
                        data-dls-action-ignore="true"
                        onClick={() => setEditingPlant(null)}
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
                        onClick={() => handleTogglePlant(plant)}
                        className="rounded-lg border border-outline/60 px-2 py-1 text-[11px] font-semibold text-on-surface hover:bg-surface-low cursor-pointer dark:border-[#3f3f3f]"
                      >
                        {plant.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        data-dls-action-ignore="true"
                        onClick={() => setEditingPlant({ ...plant })}
                        className="inline-flex size-8 items-center justify-center rounded-lg border border-outline/60 text-on-surface hover:bg-surface-low cursor-pointer dark:border-[#3f3f3f]"
                        title="Edit"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        data-dls-action-ignore="true"
                        disabled={busy}
                        onClick={() => handleDeletePlant(plant)}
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
  );
}

