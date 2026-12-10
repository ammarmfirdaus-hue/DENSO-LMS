import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  ClipboardList,
  Download,
  Mail,
  Pencil,
  RotateCcw,
  Trash2,
  TrendingUp
} from 'lucide-react';
import { api } from '../../api/client';
import ListFilterBar from '../../components/ListFilterBar';
import Pagination, { usePagination } from '../../components/Pagination';
import PageHeader from '../../components/PageHeader';
import StatCard from '../../components/StatCard';
import Card from '../../components/Card';
import Button from '../../components/Button';
import StatusBadge from '../../components/StatusBadge';
import UserAvatar from '../../components/UserAvatar';
import DataTable from '../../components/DataTable';
import Modal from '../../components/Modal';
import SearchableSelect from '../../components/SearchableSelect';
import showAlert from '../../utils/alert';
import { useQueryParamState } from '../../utils/useQueryParamState';
import { useOrgUnits } from '../../utils/org-units';
import { buildGradesXlsx } from './grade-export';
import { hasPermission } from '../../utils/access-control';

const FIELD_CLASS =
  'mt-1.5 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

function exportGrades(rows) {
  const workbook = buildGradesXlsx(rows);
  const url = URL.createObjectURL(
    new Blob([workbook], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `rekap-nilai-student-${new Date().toISOString().slice(0, 10)}.xlsx`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Halaman Kelola Nilai untuk memantau nilai quiz, nilai course, progres belajar,
 * pengiriman notifikasi, dan ekspor laporan XLSX.
 */
export default function GradesPage() {
  const user = useOutletContext();
  const isAdmin = user?.role === 'admin';
  const canEditGrades = hasPermission(user, 'grades.edit');
  const canSendNotification = hasPermission(user, 'notifications.send');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useQueryParamState('status', 'all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selectedGrades, setSelectedGrades] = useState(() => new Set());
  const [editing, setEditing] = useState(null);
  const [notifying, setNotifying] = useState(null);
  const [viewingGrade, setViewingGrade] = useState(null);
  const [sendEmail, setSendEmail] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setRows((await api('/grades')).grades || []);
      setError('');
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Memuat Data Nilai', e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    window.addEventListener('dls_job_settled', load);
    return () => window.removeEventListener('dls_job_settled', load);
  }, []);

  const { departments, getPositionsForDepartment } = useOrgUnits();
  const [categoryFilter, setCategoryFilter] = useQueryParamState('category', 'all');
  const [courseFilter, setCourseFilter] = useQueryParamState('course', 'all');
  const [passFilter, setPassFilter] = useQueryParamState('pass', 'all');
  const [departmentFilter, setDepartmentFilter] = useQueryParamState('department', 'all');
  const [positionFilter, setPositionFilter] = useQueryParamState('position', 'all');

  const courseOptions = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      if (r.course_code && !map.has(r.course_code)) {
        map.set(r.course_code, r.course_title || r.course_code);
      }
    }
    return Array.from(map.entries())
      .map(([code, title]) => ({ code, title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [rows]);

  const departmentOptions = useMemo(() => {
    const set = new Set();
    departments.forEach((d) => d.name && set.add(d.name));
    rows.forEach((r) => r.department && set.add(r.department));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departments, rows]);

  const positionOptions = useMemo(() => {
    const set = new Set();
    if (departmentFilter !== 'all' && departmentFilter !== '__empty__') {
      getPositionsForDepartment(departmentFilter).forEach((p) => p.name && set.add(p.name));
    } else {
      departments.forEach((d) => {
        getPositionsForDepartment(d.name).forEach((p) => p.name && set.add(p.name));
      });
    }
    rows.forEach((r) => {
      if (!r.position) return;
      if (departmentFilter === 'all' || r.department === departmentFilter) {
        set.add(r.position);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departmentFilter, departments, getPositionsForDepartment, rows]);

  const filtered = useMemo(
    () =>
      rows.filter(
        (row) => {
          const catMatch =
            categoryFilter === 'all' ||
            row.category === categoryFilter ||
            (categoryFilter === 'Opsional' && row.category === 'Pilihan');
          const courseMatch = courseFilter === 'all' || row.course_code === courseFilter;
          const passMatch = passFilter === 'all' || row.pass_status === passFilter;
          const statusMatch = status === 'all' || row.enrollment_status === status;
          const deptMatch =
            departmentFilter === 'all' ||
            (departmentFilter === '__empty__'
              ? !row.department
              : row.department === departmentFilter);
          const posMatch =
            positionFilter === 'all' ||
            (positionFilter === '__empty__' ? !row.position : row.position === positionFilter);
          const searchMatch = `${row.student_npk} ${row.student_name || ''} ${row.department || ''} ${row.position || ''} ${row.course_title || ''} ${row.course_code || ''} ${row.category || ''} ${row.enrollment_status}`
            .toLowerCase()
            .includes(search.trim().toLowerCase());
          return catMatch && courseMatch && passMatch && statusMatch && deptMatch && posMatch && searchMatch;
        }
      ),
    [rows, search, status, categoryFilter, courseFilter, passFilter, departmentFilter, positionFilter]
  );

  const hasActiveFilters =
    search.trim() !== '' ||
    status !== 'all' ||
    categoryFilter !== 'all' ||
    courseFilter !== 'all' ||
    passFilter !== 'all' ||
    departmentFilter !== 'all' ||
    positionFilter !== 'all';

  function resetAllFilters() {
    setSearch('');
    setStatus('all');
    setCategoryFilter('all');
    setCourseFilter('all');
    setPassFilter('all');
    setDepartmentFilter('all');
    setPositionFilter('all');
  }

  const page = usePagination(filtered);
  const selectedFiltered = filtered.filter((row) =>
    selectedGrades.has(`${row.student_npk}::${row.course_code}`)
  );

  const summary = useMemo(() => {
    const avgProgress = rows.length
      ? Math.round(rows.reduce((sum, r) => sum + Number(r.progress || 0), 0) / rows.length)
      : 0;
    const quizRows = rows.filter((r) => r.quiz_score != null);
    const avgQuiz = quizRows.length
      ? Math.round(
          (quizRows.reduce((sum, r) => sum + Number(r.quiz_score || 0), 0) / quizRows.length) * 10
        ) / 10
      : null;
    const completed = rows.filter((r) => r.enrollment_status === 'completed').length;
    const activeCount = rows.filter((r) => r.enrollment_status === 'active').length;
    return {
      total: rows.length,
      avgProgress,
      avgQuiz,
      completed,
      activeCount
    };
  }, [rows]);

  function toggleGradeSelection(row) {
    const key = `${row.student_npk}::${row.course_code}`;
    setSelectedGrades((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAllFilteredGrades() {
    setSelectedGrades((previous) => {
      const next = new Set(previous);
      const allSelected =
        filtered.length > 0 &&
        filtered.every((row) => next.has(`${row.student_npk}::${row.course_code}`));
      filtered.forEach((row) => {
        const key = `${row.student_npk}::${row.course_code}`;
        if (allSelected) next.delete(key);
        else next.add(key);
      });
      return next;
    });
  }

  async function deleteSelectedGrades() {
    if (!isAdmin || !selectedFiltered.length) return;
    const confirmed = await showAlert.confirm({
      title: `Hapus ${selectedFiltered.length} nilai?`,
      text: 'Nilai dan umpan balik akan dikosongkan. Data progres course student tetap disimpan.',
      confirmText: `Proses ${selectedFiltered.length} Nilai`,
      cancelText: 'Batal',
      danger: true
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api('/jobs/records/delete', {
        method: 'POST',
        body: JSON.stringify({
          items: selectedFiltered.map((row) => ({
            kind: 'grade',
            npk: row.student_npk,
            courseCode: row.course_code,
            label: `${row.student_npk} · ${row.course_title || row.course_code}`
          }))
        })
      });
      setSelectedGrades(new Set());
      showAlert.success(
        'Penghapusan Masuk Antrean',
        `${result.total} nilai akan diproses satu per satu. Progress tersimpan jika halaman dimuat ulang.`
      );
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Membuat Antrean Hapus', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveGrade(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(
        `/grades/${encodeURIComponent(editing.student_npk)}/${encodeURIComponent(editing.course_code)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ score: Number(editing.score), feedback: editing.feedback || '' })
        }
      );
      setEditing(null);
      setNotice('Nilai berhasil diperbarui.');
      showAlert.success('Nilai Diperbarui', 'Nilai peserta telah berhasil diperbarui.');
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Memperbarui Nilai', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteGrade(row) {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Nilai?',
      text: `Nilai ${row.student_npk} untuk ${row.course_title || row.course_code} akan dihapus. Progres course tetap disimpan.`,
      confirmText: 'Ya, Hapus Nilai',
      cancelText: 'Batal',
      danger: true
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(
        `/grades/${encodeURIComponent(row.student_npk)}/${encodeURIComponent(row.course_code)}`,
        { method: 'DELETE' }
      );
      setNotice('Nilai dihapus; data progres tetap tersimpan.');
      showAlert.success('Nilai Dihapus', 'Nilai peserta dihapus; data progres pembelajaran tetap tersimpan.');
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menghapus Nilai', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendNotification(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const form = new FormData(event.currentTarget);
    try {
      const result = await api(
        `/grades/${encodeURIComponent(notifying.student_npk)}/${encodeURIComponent(notifying.course_code)}/notify`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: form.get('title'),
            message: form.get('message'),
            sendEmail
          })
        }
      );
      const targetNpk = notifying.student_npk;
      setNotifying(null);
      setSendEmail(false);
      const msg = `Notifikasi terkirim ke ${targetNpk}.${result.emailQueued ? ' Email masuk antrean.' : ''}`;
      setNotice(msg);
      showAlert.success('Notifikasi Terkirim', msg);
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Mengirim Notifikasi', e.message);
    } finally {
      setBusy(false);
    }
  }

  const tableColumns = [
    ...(isAdmin
      ? [
          {
            key: 'select',
            label: (
              <input
                type="checkbox"
                aria-label="Pilih semua nilai hasil filter"
                disabled={!filtered.length || busy}
                checked={filtered.length > 0 && selectedFiltered.length === filtered.length}
                onChange={toggleAllFilteredGrades}
                className="size-4 rounded accent-primary"
              />
            ),
            className: 'w-11'
          }
        ]
      : []),
    { key: 'npk', label: 'Student' },
    { key: 'department', label: 'Departemen & Jabatan' },
    { key: 'course_code', label: 'Kode Course', className: 'whitespace-nowrap' },
    { key: 'course', label: 'Nama Course' },
    { key: 'category', label: 'Kategori', className: 'text-center whitespace-nowrap' },
    { key: 'quiz', label: 'Post Test', className: 'text-center whitespace-nowrap' },
    { key: 'score', label: 'Nilai Quiz', className: 'text-center whitespace-nowrap' },
    { key: 'progress', label: 'Progres', className: 'whitespace-nowrap' },
    { key: 'status', label: 'Status', className: 'text-center whitespace-nowrap' },
    { key: 'actions', label: 'Aksi', className: 'text-right whitespace-nowrap' }
  ];

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow="Penilaian & Progres"
        title="Kelola Nilai"
        description="Pantau snapshot nilai Post Test, penilaian course, dan progres belajar student yang tersinkronisasi."
        actions={
          <Button
            type="button"
            variant="primary"
            icon={<Download className="size-4" />}
            disabled={!filtered.length}
            onClick={() => exportGrades(filtered)}
          >
            Ekspor Excel
          </Button>
        }
      />

      {/* Ringkasan Statistik */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Rekaman"
          to="/grades#grades-list"
          value={summary.total}
          icon={<ClipboardList className="size-5" />}
          tone="secondary"
          subtext="Data enrollment tersinkron"
          loading={loading}
        />
        <StatCard
          label="Rata-rata Progres"
          to="/grades#grades-list"
          value={`${summary.avgProgress}%`}
          icon={<TrendingUp className="size-5" />}
          tone="info"
          subtext="Penyelesaian materi course"
          loading={loading}
        />
        <StatCard
          label="Rata-rata Nilai Quiz"
          to="/grades#grades-list"
          value={summary.avgQuiz == null ? '—' : summary.avgQuiz.toLocaleString('id-ID')}
          icon={<Award className="size-5" />}
          tone="tertiary"
          subtext="Dari percobaan quiz student"
          loading={loading}
        />
        <StatCard
          label="Status Selesai"
          to="/grades?status=completed#grades-list"
          value={summary.completed}
          icon={<CheckCircle2 className="size-5" />}
          tone="primary"
          subtext="Peserta menyelesaikan course"
          loading={loading}
        />
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {notice}
        </div>
      )}

      <Card
        id="grades-list"
        className="scroll-mt-20"
        title="Daftar Nilai & Progres Student"
        subtitle="Rekap nilai Post Test, nilai quiz, departemen/divisi, dan progres belajar student."
        noPadding
        action={
          <span className="inline-flex items-center rounded-full border border-outline/40 bg-surface-low px-3 py-1 text-xs font-semibold tabular-nums text-secondary dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
            {filtered.length} dari {rows.length} data
          </span>
        }
        footer={
          <div className="px-2">
            <Pagination
              {...page}
              onPageChange={page.setPage}
              onPageSizeChange={page.setPageSize}
            />
          </div>
        }
      >
        <div className="space-y-4 p-4 sm:p-6">
          {/* Quick Status Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline/30 pb-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: 'Semua Status', count: summary.total },
                { id: 'active', label: 'Aktif', count: summary.activeCount },
                { id: 'completed', label: 'Selesai', count: summary.completed }
              ].map((tab) => {
                const active = status === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setStatus(tab.id)}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-primary text-white shadow-sm'
                        : 'border border-outline/40 bg-transparent text-on-surface hover:border-outline dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-transparent text-muted dark:text-slate-400'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={resetAllFilters}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline/60 bg-surface-lowest px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:border-red-400 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900"
              >
                <RotateCcw className="size-3.5" />
                Reset Filter
              </button>
            )}
          </div>

          <ListFilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Cari NPK, nama student, departemen/divisi, jabatan, atau judul/kode course..."
            filter={courseFilter}
            onFilter={setCourseFilter}
            label="Filter Course"
            options={[
              { value: 'all', label: 'Semua Course' },
              ...courseOptions.map((c) => ({
                value: c.code,
                label: `${c.title} (${c.code})`
              }))
            ]}
          />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs font-semibold text-on-surface-variant">
              Departemen / Divisi
              <SearchableSelect
                value={departmentFilter}
                onChange={(e) => {
                  setDepartmentFilter(e.target.value);
                  setPositionFilter('all');
                }}
                title="Filter Departemen / Divisi"
                placeholder="Semua Departemen / Divisi"
                clearable={false}
                className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface outline-none transition focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                options={[
                  { value: 'all', label: 'Semua Departemen / Divisi' },
                  ...departmentOptions.map((dept) => ({ value: dept, label: dept })),
                  { value: '__empty__', label: 'Belum Ada Departemen' }
                ]}
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Jabatan / Posisi
              <SearchableSelect
                value={positionFilter}
                onChange={(e) => setPositionFilter(e.target.value)}
                title="Filter Jabatan / Posisi"
                placeholder="Semua Jabatan"
                clearable={false}
                className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface outline-none transition focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                options={[
                  { value: 'all', label: 'Semua Jabatan' },
                  ...positionOptions.map((pos) => ({ value: pos, label: pos })),
                  { value: '__empty__', label: 'Belum Ada Jabatan' }
                ]}
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Kategori Course
              <SearchableSelect
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                title="Filter Kategori Course"
                placeholder="Semua Kategori"
                clearable={false}
                className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface outline-none transition focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                options={[
                  { value: 'all', label: 'Semua Kategori' },
                  { value: 'Wajib', label: 'Mandatory (Wajib)' },
                  { value: 'Pilihan', label: 'Opsional (Catalog)' }
                ]}
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Status Post Test
              <SearchableSelect
                value={passFilter}
                onChange={(e) => setPassFilter(e.target.value)}
                title="Filter Status Post Test"
                placeholder="Semua Hasil Post Test"
                clearable={false}
                className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface outline-none transition focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                options={[
                  { value: 'all', label: 'Semua Hasil Post Test' },
                  { value: 'passed', label: 'Lulus Post Test' },
                  { value: 'failed', label: 'Belum Lulus' },
                  { value: 'not_taken', label: 'Belum Mengerjakan' }
                ]}
              />
            </label>
          </div>

          {isAdmin && selectedFiltered.length > 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/90 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/70 dark:bg-red-950/35">
              <p className="text-sm font-medium text-red-900 dark:text-red-200">
                {selectedFiltered.length} data nilai dipilih untuk dihapus.
              </p>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={busy}
                onClick={deleteSelectedGrades}
                icon={<Trash2 className="size-4" />}
                className="w-full sm:w-auto"
              >
                Hapus Nilai Terpilih ({selectedFiltered.length})
              </Button>
            </div>
          )}
        </div>

        <DataTable
          columns={tableColumns}
          loading={loading}
          empty={!filtered.length}
          emptyMessage={
            rows.length
              ? 'Tidak ada data nilai yang cocok dengan kriteria filter.'
              : 'Belum ada data progres tersinkron. Pastikan sinkronisasi Student aktif.'
          }
          ariaLabel="Tabel nilai student"
        >
          {page.pagedItems.map((row, index) => (
            <tr
              key={`${row.student_npk}-${row.course_code}-${index}`}
              onClick={(e) => {
                if (e.target.closest('input, button, a, select')) return;
                setViewingGrade(row);
              }}
              className="group cursor-pointer transition hover:bg-surface-low/50 dark:hover:bg-slate-800/50"
              title="Klik untuk melihat detail nilai"
            >
              {isAdmin && (
                <td className="px-4 py-3.5 align-middle">
                  <input
                    type="checkbox"
                    aria-label={`Pilih nilai ${row.student_npk} ${row.course_title || row.course_code}`}
                    disabled={busy}
                    checked={selectedGrades.has(`${row.student_npk}::${row.course_code}`)}
                    onChange={() => toggleGradeSelection(row)}
                    className="size-4 rounded accent-primary"
                  />
                </td>
              )}
              <td className="px-3 py-3.5 align-middle">
                <div className="flex items-center gap-2.5">
                  <UserAvatar
                    name={row.student_name || row.student_npk}
                    avatarPath={row.student_avatar}
                    fallbackClass="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-on-surface group-hover:text-primary transition">
                      {row.student_name || row.student_npk}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-muted">{row.student_npk}</p>
                  </div>
                </div>
              </td>
              <td className="max-w-[160px] px-3 py-3.5 align-middle">
                <div className="space-y-0.5 text-xs">
                  <p className="truncate font-semibold text-on-surface" title={row.department || ''}>
                    {row.department || '—'}
                  </p>
                  {row.position && (
                    <p className="truncate text-[11px] text-muted" title={row.position}>
                      {row.position}
                    </p>
                  )}
                </div>
              </td>
              <td className="px-3 py-3.5 align-middle whitespace-nowrap">
                <span className="font-mono text-xs font-semibold text-muted">
                  {row.course_code || '—'}
                </span>
              </td>
              <td className="max-w-[220px] px-3 py-3.5 align-middle">
                <p className="line-clamp-2 text-xs font-semibold text-on-surface" title={row.course_title || row.course_code}>
                  {row.course_title || row.course_code}
                </p>
              </td>
              <td className="px-3 py-3.5 align-middle text-center whitespace-nowrap">
                <StatusBadge
                  status={row.category || 'Wajib'}
                  label={row.category === 'Pilihan' ? 'Opsional' : 'Mandatory'}
                />
              </td>
              <td className="px-3 py-3.5 align-middle text-center whitespace-nowrap">
                {row.quiz_score == null ? (
                  <span className="text-xs text-muted">—</span>
                ) : (
                  <span className="font-bold text-primary tabular-nums">
                    {Number(row.quiz_score).toLocaleString('id-ID')}
                  </span>
                )}
              </td>
              <td className="px-3 py-3.5 align-middle text-center">
                {row.score === null || row.score === undefined ? (
                  <span className="text-xs text-muted">—</span>
                ) : (
                  <span className="font-bold text-on-surface tabular-nums">
                    {Number(row.score).toLocaleString('id-ID')}
                  </span>
                )}
                {row.grade_feedback && (
                  <p
                    className="mx-auto mt-0.5 max-w-[140px] truncate text-[11px] text-muted"
                    title={row.grade_feedback}
                  >
                    {row.grade_feedback}
                  </p>
                )}
              </td>
              <td className="px-3 py-3.5 align-middle whitespace-nowrap">
                <div className="flex items-center gap-2">
                  <div className="h-1.5 w-14 overflow-hidden rounded-full bg-surface-container dark:bg-slate-700">
                    <div
                      className="h-full rounded-full bg-secondary dark:bg-sky-400"
                      style={{ width: `${Math.min(100, Math.max(0, Number(row.progress || 0)))}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-on-surface">
                    {row.progress}%
                  </span>
                </div>
              </td>
              <td className="px-3 py-3.5 align-middle text-center whitespace-nowrap">
                <div className="inline-flex flex-col items-center gap-1">
                  <StatusBadge status={row.enrollment_status} dot />
                  <span className="text-[10px] text-muted">
                    {new Date(row.graded_at || row.synced_at).toLocaleDateString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </span>
                </div>
              </td>
              <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                  {canEditGrades && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={busy}
                      title="Edit nilai"
                      aria-label={`Edit nilai ${row.student_npk}`}
                      icon={<Pencil className="size-3.5" />}
                      onClick={() =>
                        setEditing({
                          ...row,
                          score: row.score ?? '',
                          feedback: row.grade_feedback || ''
                        })
                      }
                    />
                  )}

                  {canSendNotification && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={busy}
                      title="Kirim pesan ke student"
                      aria-label={`Kirim pesan ke ${row.student_npk}`}
                      icon={<Mail className="size-3.5" />}
                      onClick={() => {
                        setNotifying(row);
                        setSendEmail(false);
                      }}
                    />
                  )}

                  {isAdmin && (
                    <Button
                      type="button"
                      size="xs"
                      variant="danger"
                      disabled={busy}
                      icon={<Trash2 className="size-3.5" />}
                      onClick={() => deleteGrade(row)}
                      title="Hapus nilai"
                    />
                  )}
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      </Card>

      {/* Modal Edit Nilai */}
      <Modal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit Nilai Quiz"
        subtitle={
          editing ? `${editing.student_name || editing.student_npk} (${editing.student_npk}) · ${editing.course_title || editing.course_code}` : ''
        }
        maxWidth="xl"
      >
        {editing && (
          <form onSubmit={saveGrade} className="space-y-4">
            <label className="block text-xs font-bold text-on-surface-variant">
              Nilai (0–100) *
              <input
                autoFocus
                required
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={editing.score}
                onChange={(event) => setEditing({ ...editing, score: event.target.value })}
                className={FIELD_CLASS}
              />
            </label>

            <label className="block text-xs font-bold text-on-surface-variant">
              Umpan Balik
              <textarea
                maxLength="1000"
                value={editing.feedback}
                onChange={(event) => setEditing({ ...editing, feedback: event.target.value })}
                rows="3"
                className="mt-1.5 w-full rounded-md border border-outline bg-surface-lowest p-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Batal
              </Button>
              <Button type="submit" variant="primary" disabled={busy} loading={busy}>
                Simpan Nilai
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Kirim Pesan */}
      <Modal
        isOpen={Boolean(notifying)}
        onClose={() => setNotifying(null)}
        title="Kirim Pesan ke Student"
        subtitle={
          notifying
            ? `Penerima: ${notifying.student_name || notifying.student_npk} (${notifying.student_npk}) · ${notifying.course_title || notifying.course_code}`
            : ''
        }
        maxWidth="xl"
      >
        {notifying && (
          <form onSubmit={sendNotification} className="space-y-4">
            <label className="block text-xs font-bold text-on-surface-variant">
              Judul *
              <input
                name="title"
                required
                minLength="3"
                maxLength="180"
                defaultValue={
                  notifying.score == null
                    ? `Pengingat course ${notifying.course_title || notifying.course_code}`
                    : `Nilai course ${notifying.course_title || notifying.course_code}`
                }
                className={FIELD_CLASS}
              />
            </label>

            <label className="block text-xs font-bold text-on-surface-variant">
              Pesan *
              <textarea
                name="message"
                required
                maxLength="2000"
                rows="4"
                defaultValue={
                  notifying.score == null
                    ? `Mohon selesaikan tugas pada course ${notifying.course_title || notifying.course_code}.`
                    : `Nilai Anda untuk course ${notifying.course_title || notifying.course_code} adalah ${notifying.score}. ${notifying.grade_feedback || ''}`
                }
                className="mt-1.5 w-full rounded-md border border-outline bg-surface-lowest p-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-outline/50 bg-surface-low/50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(event) => setSendEmail(event.target.checked)}
                className="mt-0.5 size-4 rounded accent-primary"
              />
              <span>
                <strong className="text-on-surface">Kirim juga melalui email</strong>
                <span className="mt-0.5 block text-muted">
                  Email masuk antrean jika SMTP aktif dan Student memiliki alamat email.
                </span>
              </span>
            </label>

            <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setNotifying(null)}>
                Batal
              </Button>
              <Button type="submit" variant="primary" disabled={busy} loading={busy}>
                Kirim Pesan
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Detail Nilai Student */}
      <Modal
        isOpen={Boolean(viewingGrade)}
        onClose={() => setViewingGrade(null)}
        title="Detail Nilai & Progres Belajar"
        subtitle="Rincian profil peserta, hasil Post Test, nilai quiz, progres modul, dan umpan balik pengajar."
        maxWidth="3xl"
      >
        {viewingGrade && (() => {
          const progressVal = Math.min(100, Math.max(0, Number(viewingGrade.progress ?? 0)));
          const passingScore = Number(viewingGrade.passing_score ?? 75);
          const passStatusLabel =
            viewingGrade.pass_status === 'passed'
              ? 'Lulus Post Test'
              : viewingGrade.pass_status === 'failed'
                ? 'Belum Lulus'
                : 'Belum Mengerjakan';
          const passStatusTone =
            viewingGrade.pass_status === 'passed'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : viewingGrade.pass_status === 'failed'
                ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                : 'bg-slate-200/70 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

          return (
          <div className="space-y-6">
            {/* Header Profil Student & Course */}
            <div className="flex flex-col gap-4 rounded-2xl border border-outline/60 bg-surface-low/50 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex min-w-0 items-center gap-4">
                <UserAvatar
                  name={viewingGrade.student_name || viewingGrade.student_npk}
                  avatarPath={viewingGrade.student_avatar}
                  sizeClass="size-14"
                  roundedClass="rounded-xl"
                  textClass="text-lg font-bold"
                  fallbackClass="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-bold text-on-surface sm:text-lg">
                      {viewingGrade.student_name || viewingGrade.student_npk}
                    </h3>
                    <StatusBadge status={viewingGrade.enrollment_status || 'active'} dot />
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${passStatusTone}`}>
                      {passStatusLabel}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-muted">
                    NPK: {viewingGrade.student_npk}
                    {viewingGrade.department ? ` · ${viewingGrade.department}` : ''}
                    {viewingGrade.position ? ` (${viewingGrade.position})` : ''}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-primary">
                      {viewingGrade.course_code}
                    </span>
                    <span className="text-muted">·</span>
                    <span className="font-semibold text-on-surface">
                      {viewingGrade.course_title || viewingGrade.course_code}
                    </span>
                    <StatusBadge
                      status={viewingGrade.category || 'Wajib'}
                      label={viewingGrade.category === 'Pilihan' ? 'Opsional' : 'Mandatory'}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Kartu Metrik Utama */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-outline/50 bg-surface-lowest p-4 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-xs font-semibold text-muted block">Nilai Post Test</span>
                <span className="mt-1.5 block text-2xl font-bold text-primary tabular-nums">
                  {viewingGrade.quiz_score != null
                    ? Number(viewingGrade.quiz_score).toLocaleString('id-ID')
                    : '—'}
                </span>
                <span className="mt-1 block text-[11px] text-muted">
                  KKM Kelulusan: <strong>{passingScore}</strong> · {passStatusLabel}
                </span>
              </div>

              <div className="rounded-xl border border-outline/50 bg-surface-lowest p-4 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-xs font-semibold text-muted block">Nilai Quiz</span>
                <span className="mt-1.5 block text-2xl font-bold text-on-surface tabular-nums">
                  {viewingGrade.score != null
                    ? Number(viewingGrade.score).toLocaleString('id-ID')
                    : '—'}
                </span>
                <span className="mt-1 block text-[11px] text-muted">
                  {viewingGrade.score != null ? 'Nilai tugas / evaluasi tersimpan' : 'Belum dinilai oleh pengajar'}
                </span>
              </div>

              <div className="rounded-xl border border-outline/50 bg-surface-lowest p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-muted">Progres Belajar</span>
                  <span className="text-base font-bold text-on-surface tabular-nums">{progressVal}%</span>
                </div>
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-surface-low dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${progressVal >= 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                    style={{ width: `${progressVal}%` }}
                  />
                </div>
                <span className="mt-2 block text-[11px] text-muted">
                  {progressVal >= 100 ? 'Seluruh modul pembelajaran selesai' : 'Sedang berjalan'}
                </span>
              </div>
            </div>

            {/* Detail Identitas & Riwayat Penilaian */}
            <div className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border border-outline/50 bg-surface-lowest p-4 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-muted block">Departemen / Divisi</span>
                <span className="mt-1 block text-sm font-semibold text-on-surface">
                  {viewingGrade.department || '—'}
                </span>
                {viewingGrade.position && (
                  <span className="mt-0.5 block text-xs text-muted">{viewingGrade.position}</span>
                )}
              </div>

              <div className="rounded-xl border border-outline/50 bg-surface-lowest p-4 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-muted block">Dinilai Oleh</span>
                <span className="mt-1 block text-sm font-semibold text-on-surface">
                  {viewingGrade.graded_by || 'Sistem Otomatis / Belum Dinilai'}
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  {viewingGrade.graded_at
                    ? new Date(viewingGrade.graded_at).toLocaleString('id-ID', {
                        dateStyle: 'medium',
                        timeStyle: 'short'
                      })
                    : 'Belum ada catatan penilaian manual'}
                </span>
              </div>

              <div className="rounded-xl border border-outline/50 bg-surface-lowest p-4 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-muted block">Sinkronisasi Data Terakhir</span>
                <span className="mt-1 block text-sm font-semibold text-on-surface">
                  {viewingGrade.synced_at || viewingGrade.source_updated_at
                    ? new Date(viewingGrade.synced_at || viewingGrade.source_updated_at).toLocaleString('id-ID', {
                        dateStyle: 'medium',
                        timeStyle: 'short'
                      })
                    : '—'}
                </span>
              </div>

              <div className="rounded-xl border border-outline/50 bg-surface-lowest p-4 sm:col-span-2 lg:col-span-3 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-muted block font-semibold">Catatan / Umpan Balik Pengajar</span>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-on-surface">
                  {viewingGrade.grade_feedback || 'Belum ada catatan atau umpan balik dari pengajar.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline/40 pt-4 dark:border-slate-800">
              <div className="flex flex-wrap gap-2">
                {canEditGrades && (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<Pencil className="size-3.5" />}
                    onClick={() => {
                      const g = viewingGrade;
                      setViewingGrade(null);
                      setEditing({
                        ...g,
                        score: g.score ?? '',
                        feedback: g.grade_feedback || ''
                      });
                    }}
                  >
                    Ubah Nilai
                  </Button>
                )}
                {canSendNotification && (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<Mail className="size-3.5" />}
                    onClick={() => {
                      const g = viewingGrade;
                      setViewingGrade(null);
                      setNotifying(g);
                      setSendEmail(false);
                    }}
                  >
                    Kirim Pesan
                  </Button>
                )}
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setViewingGrade(null)}
              >
                Tutup
              </Button>
            </div>
          </div>
          );
        })()}
      </Modal>
    </div>
  );
}
