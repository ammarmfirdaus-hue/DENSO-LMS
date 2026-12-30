import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Plus } from 'lucide-react';
import Button from '../../../components/Button';
import { api } from '../../../api/client';
import showAlert from '../../../utils/alert';
import { filterOrgUnitItems, OrgUnitActionRow, OrgUnitListFrame, OrgUnitListToolbar } from './orgUnitsShared';

// Inline CRUD tab for managing Penempatan Plant dropdown options.
export default function PlantUnitsTab({ plants, loading, onChanged }) {
  const [newPlantName, setNewPlantName] = useState('');
  const [editingPlant, setEditingPlant] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [busy, setBusy] = useState(false);

  const filteredPlants = useMemo(
    () => filterOrgUnitItems(plants, searchQuery, statusFilter),
    [plants, searchQuery, statusFilter]
  );

  async function handleAddPlant(e) {
    e.preventDefault();
    const name = newPlantName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await api('/org-units/plants', {
        method: 'POST',
        body: JSON.stringify({ name }),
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
        body: JSON.stringify({ name }),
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
        body: JSON.stringify({ is_active: !plant.is_active }),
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
      danger: true,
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
    <div className="space-y-3.5">
      <form
        onSubmit={handleAddPlant}
        data-persist-form="true"
        className="grid grid-cols-1 gap-3 rounded-xl border border-outline/50 bg-surface-low/60 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end dark:border-[#2e2e2e] dark:bg-[#141414]"
      >
        <div className="min-w-0">
          <label htmlFor="org-unit-new-plant" className="mb-1.5 block text-xs font-semibold text-on-surface">
            Penempatan Plant Baru
          </label>
          <input
            id="org-unit-new-plant"
            type="text"
            required
            maxLength={80}
            value={newPlantName}
            onChange={(e) => setNewPlantName(e.target.value)}
            placeholder="Nama penempatan plant baru (misal: Bekasi, Fajar, Sunter)..."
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
          Tambah Plant
        </Button>
      </form>

      <OrgUnitListToolbar
        query={searchQuery}
        onQueryChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        placeholder="Cari nama plant..."
      />

      <OrgUnitListFrame
        loading={loading}
        totalCount={plants.length}
        filteredCount={filteredPlants.length}
        loadingText="Memuat daftar penempatan plant..."
        emptyText="Belum ada data penempatan plant."
      >
        {filteredPlants.map((plant) => {
          const isEditing = editingPlant?.plant_id === plant.plant_id;
          return (
            <OrgUnitActionRow
              key={plant.plant_id}
              isActive={plant.is_active !== false}
              isEditing={isEditing}
              busy={busy}
              primaryContent={
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`truncate font-medium ${plant.is_active ? 'text-on-surface' : 'text-muted line-through'}`}
                  >
                    {plant.name}
                  </span>
                  {!plant.is_active && (
                    <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-[#2a2a2a] dark:text-[#a1a1a1]">
                      Nonaktif
                    </span>
                  )}
                </div>
              }
              editContent={
                <input
                  type="text"
                  maxLength={80}
                  data-no-persist="true"
                  value={editingPlant?.name || ''}
                  onChange={(e) => setEditingPlant({ ...editingPlant, name: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSavePlant(plant);
                    } else if (e.key === 'Escape') {
                      setEditingPlant(null);
                    }
                  }}
                  className="h-9 w-full rounded-lg border border-primary bg-white px-3 text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary/15 dark:bg-[#1a1a1a] dark:text-[#ededed]"
                />
              }
              onSave={() => handleSavePlant(plant)}
              onCancel={() => setEditingPlant(null)}
              onToggle={() => handleTogglePlant(plant)}
              onEdit={() => setEditingPlant({ ...plant })}
              onDelete={() => handleDeletePlant(plant)}
            />
          );
        })}
      </OrgUnitListFrame>
    </div>
  );
}

PlantUnitsTab.propTypes = {
  plants: PropTypes.array.isRequired,
  loading: PropTypes.bool,
  onChanged: PropTypes.func,
};
