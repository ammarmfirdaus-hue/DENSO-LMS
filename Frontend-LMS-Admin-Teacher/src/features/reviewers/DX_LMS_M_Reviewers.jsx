import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ClipboardCheck, Download, ShieldCheck, Trash2, UserPlus, Users, UserX } from 'lucide-react';
import { api } from '../../api/client';
import Button from '../../components/Button';
import Card from '../../components/Card';
import useAutoClear from '../../hooks/useAutoClear';
import DataTable from '../../components/DataTable';
import ListFilterBar from '../../components/ListFilterBar';
import PageHeader from '../../components/PageHeader';
import Pagination, { usePagination } from '../../components/Pagination';
import StatCard from '../../components/StatCard';
import showAlert from '../../utils/alert';
import { useQueryParamState } from '../../hooks/useQueryParamState';
import { useQueueRefresh } from '../../hooks/useQueueRefresh';
import { buildAccountDirectoryColumns } from '../../components/table/table-columns';
import { exportReviewersExcel } from './services/exportReviewersExcel';
import { CreateReviewerModal, EditReviewerModal, EmailReviewerModal } from './components/ReviewerAccountModals';
import { ReviewerDetailModal, ReviewerTransferModal } from './components/ReviewerWorkflowModals';
import ReviewerRow from './components/ReviewerRow';

// Reviewer directory management page: CRUD, task reassignment before deactivation/delete, credential emails, and bulk delete queue.
export default function ReviewersPage() {
  const [reviewers, setReviewers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useQueryParamState('status', 'all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoClear(notice, setNotice);
  const [busy, setBusy] = useState(false);
  const [selectedReviewers, setSelectedReviewers] = useState(() => new Set());
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [editStatus, setEditStatus] = useState('active');
  const [emailTarget, setEmailTarget] = useState(null);
  const [transferTarget, setTransferTarget] = useState(null);
  const [viewingReviewer, setViewingReviewer] = useState(null);
  const location = useLocation();
  const loadSeqRef = useRef(0);

  const load = useCallback(async ({ silent = false } = {}) => {
    const seq = ++loadSeqRef.current;
    if (!silent) setLoading(true);
    try {
      const result = await api('/reviewers');
      if (seq !== loadSeqRef.current) return;
      const nextReviewers = Array.isArray(result?.reviewers) ? result.reviewers : [];
      setReviewers(nextReviewers);
      const validNpks = new Set(nextReviewers.map((r) => String(r.employee_npk)));
      setSelectedReviewers((prev) => {
        const next = new Set([...prev].filter((npk) => validNpks.has(npk)));
        return next.size === prev.size ? prev : next;
      });
      setError('');
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      if (!silent) {
        setError(e.message || 'Gagal memuat daftar reviewer.');
        setReviewers([]);
        void showAlert.error('Gagal Memuat Daftar Reviewer', e.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const seq = ++loadSeqRef.current;
    void (async () => {
      try {
        const result = await api('/reviewers');
        if (!active || seq !== loadSeqRef.current) return;
        const nextReviewers = Array.isArray(result?.reviewers) ? result.reviewers : [];
        setReviewers(nextReviewers);
        const validNpks = new Set(nextReviewers.map((r) => String(r.employee_npk)));
        setSelectedReviewers((prev) => {
          const next = new Set([...prev].filter((npk) => validNpks.has(npk)));
          return next.size === prev.size ? prev : next;
        });
        setError('');
      } catch (e) {
        if (!active || seq !== loadSeqRef.current) return;
        setError(e.message || 'Gagal memuat daftar reviewer.');
        setReviewers([]);
        void showAlert.error('Gagal Memuat Daftar Reviewer', e.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useQueueRefresh(
    useCallback(() => load({ silent: true }), [load]),
    { includeItemSettled: true }
  );

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('action') === 'create' || location.hash === '#create-reviewer') {
      const timer = setTimeout(() => setShowCreateModal(true), 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [location.search, location.hash]);

  const filteredReviewers = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return (reviewers || []).filter((r) => {
      if (!r) return false;
      const matchStatus = statusFilter === 'all' || r.status === statusFilter;
      const term =
        `${r.fullname || ''} ${r.employee_npk || ''} ${r.email || ''} ${r.department || ''} ${r.position || ''} ${r.phone_number || ''}`.toLowerCase();
      return matchStatus && (!keyword || term.includes(keyword));
    });
  }, [reviewers, statusFilter, search]);

  const page = usePagination(filteredReviewers, 25);
  const selectedAllReviewers = useMemo(
    () => (reviewers || []).filter((reviewer) => selectedReviewers.has(String(reviewer?.employee_npk))),
    [reviewers, selectedReviewers]
  );
  const selectedFilteredReviewers = useMemo(
    () => filteredReviewers.filter((reviewer) => selectedReviewers.has(String(reviewer?.employee_npk))),
    [filteredReviewers, selectedReviewers]
  );
  const eligibleReviewers = useMemo(
    () => filteredReviewers.filter((reviewer) => Number(reviewer?.active_reviews || 0) === 0),
    [filteredReviewers]
  );
  const selectedEligibleReviewers = useMemo(
    () => eligibleReviewers.filter((reviewer) => selectedReviewers.has(String(reviewer?.employee_npk))),
    [eligibleReviewers, selectedReviewers]
  );
  const summary = useMemo(
    () => ({
      total: (reviewers || []).length,
      active: (reviewers || []).filter((r) => r?.status === 'active').length,
      inactive: (reviewers || []).filter((r) => r?.status === 'inactive').length,
      totalReviews: (reviewers || []).reduce((sum, r) => sum + (Number(r?.total_reviews) || 0), 0),
    }),
    [reviewers]
  );

  async function handleCreate(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      npk: fd.get('npk'),
      fullname: fd.get('fullname'),
      email: fd.get('email'),
      password: fd.get('password'),
      department: fd.get('department'),
      position: fd.get('position'),
      phoneNumber: fd.get('phoneNumber'),
    };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api('/reviewers', { method: 'POST', body: JSON.stringify(payload) });
      setNotice(res.message);
      void showAlert.success(
        'Reviewer Ditambahkan',
        res.message || 'Akun reviewer HRD/Manajemen berhasil didaftarkan.'
      );
      setShowCreateModal(false);
      await load();
    } catch (err) {
      setError(err.message);
      void showAlert.error('Gagal Menambah Reviewer', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdate(e) {
    e.preventDefault();
    if (!editTarget) return;
    const fd = new FormData(e.currentTarget);
    const targetReviewerNpk = fd.get('targetReviewerNpk');
    const payload = {
      fullname: fd.get('fullname'),
      email: fd.get('email'),
      department: fd.get('department'),
      position: fd.get('position'),
      phoneNumber: fd.get('phoneNumber'),
      status: fd.get('status'),
      password: fd.get('password') || '',
      ...(targetReviewerNpk ? { targetReviewerNpk } : {}),
    };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api(`/reviewers/${encodeURIComponent(editTarget.employee_npk)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setNotice(res.message);
      void showAlert.success('Perubahan Disimpan', res.message || 'Data akun reviewer berhasil diperbarui.');
      setEditTarget(null);
      await load();
    } catch (err) {
      setError(err.message);
      void showAlert.error('Gagal Menyimpan Data Reviewer', err.message);
    } finally {
      setBusy(false);
    }
  }

  // Updates reviewer active/inactive status cleanly without duplicating request payloads.
  async function updateReviewerStatus(reviewer, nextStatus, defaultMsg, successTitle, errTitle, reloadOpts) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api(`/reviewers/${encodeURIComponent(reviewer.employee_npk)}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullname: reviewer.fullname,
          email: reviewer.email,
          department: reviewer.department || '',
          position: reviewer.position || '',
          phoneNumber: reviewer.phone_number || '',
          status: nextStatus,
          password: '',
        }),
      });
      const msg = res.message || defaultMsg;
      setNotice(msg);
      void showAlert.success(successTitle, msg);
      await load(reloadOpts);
    } catch (err) {
      setError(err.message);
      void showAlert.error(errTitle, err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeactivate(reviewer) {
    if (Number(reviewer.active_reviews) > 0) {
      setTransferTarget({ ...reviewer, pendingAction: 'deactivate' });
      return;
    }
    const confirmed = await showAlert.confirm({
      title: 'Nonaktifkan Reviewer?',
      text: `Akun ${reviewer.fullname} tidak dapat masuk ke portal. Riwayat review tetap tersimpan.`,
      confirmText: 'Ya, Nonaktifkan',
      cancelText: 'Batal',
      icon: 'warning',
    });
    if (!confirmed) return;
    await updateReviewerStatus(
      reviewer,
      'inactive',
      'Akun reviewer dinonaktifkan.',
      'Reviewer Dinonaktifkan',
      'Gagal Menonaktifkan Reviewer',
      { silent: true }
    );
  }

  async function handleTransferReviewTasks(event) {
    event.preventDefault();
    if (!transferTarget) return;
    const targetReviewerNpk = new FormData(event.currentTarget).get('targetReviewerNpk');
    if (!targetReviewerNpk) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (transferTarget.pendingAction === 'deactivate') {
        await api(`/reviewers/${encodeURIComponent(transferTarget.employee_npk)}`, {
          method: 'PUT',
          body: JSON.stringify({
            fullname: transferTarget.fullname,
            email: transferTarget.email,
            department: transferTarget.department || '',
            position: transferTarget.position || '',
            phoneNumber: transferTarget.phone_number || '',
            status: 'inactive',
            password: '',
            targetReviewerNpk,
          }),
        });
        const message = `Tugas review dialihkan dan akun ${transferTarget.fullname} berhasil dinonaktifkan.`;
        setNotice(message);
        void showAlert.success('Berhasil Dialihkan & Dinonaktifkan', message);
      } else if (transferTarget.pendingAction === 'delete') {
        await api(`/reviewers/${encodeURIComponent(transferTarget.employee_npk)}`, {
          method: 'DELETE',
          body: JSON.stringify({ targetReviewerNpk }),
        });
        const message = `Tugas review dialihkan dan akun ${transferTarget.fullname} berhasil dihapus permanen; riwayat tetap tersimpan.`;
        setNotice(message);
        void showAlert.success('Berhasil Dialihkan & Dihapus', message);
      } else {
        const res = await api(`/reviewers/${encodeURIComponent(transferTarget.employee_npk)}/transfer-review-tasks`, {
          method: 'POST',
          body: JSON.stringify({ targetReviewerNpk }),
        });
        const message = res.message || 'Tugas review berhasil dialihkan.';
        setNotice(message);
        if (res.emailSent === false) void showAlert.warning('Tugas Dialihkan, Email Belum Terkirim', message);
        else void showAlert.success('Tugas Review Dialihkan', message);
      }
      setTransferTarget(null);
      await load();
    } catch (err) {
      setError(err.message);
      void showAlert.error('Gagal Mengalihkan Tugas Review', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleHardDelete(reviewer) {
    if (Number(reviewer.active_reviews) > 0) {
      setTransferTarget({ ...reviewer, pendingAction: 'delete' });
      return;
    }
    const confirmed = await showAlert.confirm({
      title: 'Hapus Reviewer Permanen?',
      text: `Akun ${reviewer.fullname} akan dihapus permanen dari portal. Seluruh riwayat peninjauan dan catatan review tetap tersimpan.`,
      confirmText: 'Ya, Hapus Permanen',
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api('/jobs/users', {
        method: 'POST',
        body: JSON.stringify({
          items: [
            {
              action: 'delete',
              npk: reviewer.employee_npk,
              role: 'reviewer',
              label: `${reviewer.fullname} (${reviewer.employee_npk})`,
            },
          ],
        }),
      });
      void showAlert.success(
        'Penghapusan Masuk Antrean',
        `Penghapusan permanen reviewer ${reviewer.fullname} diproses melalui antrean.`
      );
    } catch (err) {
      setError(err.message);
      void showAlert.error('Gagal Menghapus Reviewer', err.message);
    } finally {
      setBusy(false);
    }
  }

  function toggleReviewerSelection(npk) {
    const key = String(npk);
    setSelectedReviewers((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAllFilteredReviewers() {
    const allSelected = filteredReviewers.length > 0 && selectedFilteredReviewers.length === filteredReviewers.length;
    setSelectedReviewers((prev) => {
      const next = new Set(prev);
      filteredReviewers.forEach((r) =>
        allSelected ? next.delete(String(r.employee_npk)) : next.add(String(r.employee_npk))
      );
      return next;
    });
  }

  async function handleBulkDelete() {
    if (!selectedEligibleReviewers.length) return;
    const count = selectedEligibleReviewers.length;
    const confirmed = await showAlert.confirm({
      title: `Hapus ${count} Reviewer Permanen?`,
      text: 'Akun terpilih akan dihapus permanen dari portal melalui antrean latar belakang, sedangkan seluruh catatan & riwayat review tetap tersimpan. Reviewer dengan tugas aktif tidak dapat dihapus.',
      confirmText: `Hapus ${count} Reviewer`,
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api('/jobs/users', {
        method: 'POST',
        body: JSON.stringify({
          items: selectedEligibleReviewers.map((r) => ({
            action: 'delete',
            npk: r.employee_npk,
            role: 'reviewer',
            label: `${r.fullname} (${r.employee_npk})`,
          })),
        }),
      });
      setSelectedReviewers(new Set());
      void showAlert.success(
        'Penghapusan Masuk Antrean',
        `${result.total || count} reviewer akan diproses satu per satu. Progress tetap tersimpan jika halaman dimuat ulang.`
      );
    } catch (err) {
      setError(err.message);
      void showAlert.error('Gagal Membuat Antrean Hapus', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleReactivate(reviewer) {
    await updateReviewerStatus(
      reviewer,
      'active',
      'Akun reviewer diaktifkan kembali.',
      'Reviewer Diaktifkan',
      'Gagal Mengaktifkan Reviewer'
    );
  }

  async function handleSendEmail(event) {
    event.preventDefault();
    if (!emailTarget) return;
    const password = new FormData(event.currentTarget).get('password');
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api('/jobs/users', {
        method: 'POST',
        body: JSON.stringify({
          items: [
            {
              action: 'email',
              npk: emailTarget.employee_npk,
              fullname: emailTarget.fullname,
              email: emailTarget.email,
              role: 'reviewer',
              status: emailTarget.status,
              password,
              label: `${emailTarget.fullname} (${emailTarget.employee_npk})`,
            },
          ],
        }),
      });
      setEmailTarget(null);
      void showAlert.success(
        'Email Masuk Antrean',
        `NPK dan kata sandi baru akan dikirim ke ${emailTarget.email}. Kata sandi akun reviewer akan diganti.`
      );
    } catch (err) {
      setError(err.message);
      void showAlert.error('Gagal Mengirim Email', err.message);
    } finally {
      setBusy(false);
    }
  }

  const allFilteredSelected =
    filteredReviewers.length > 0 && selectedFilteredReviewers.length === filteredReviewers.length;
  const columns = buildAccountDirectoryColumns({
    preset: 'reviewer',
    selectAriaLabel: 'Pilih semua reviewer pada hasil filter',
    disableSelect: !filteredReviewers.length || busy,
    allSelected: allFilteredSelected,
    onToggleSelectAll: toggleAllFilteredReviewers,
  });

  return (
    <div className="w-full max-w-none min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Administrasi & Manajemen"
        title="Kelola Reviewer"
        description="Akun reviewer HRD & pimpinan untuk persetujuan materi."
        onRefresh={() => load()}
        refreshing={loading}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Download className="size-4" />}
              onClick={() =>
                exportReviewersExcel(selectedAllReviewers.length ? selectedAllReviewers : filteredReviewers, {
                  selectedOnly: selectedAllReviewers.length > 0,
                })
              }
              disabled={loading || (!selectedAllReviewers.length && !filteredReviewers.length)}
            >
              {selectedAllReviewers.length ? `Export Terpilih (${selectedAllReviewers.length})` : 'Export Excel'}
            </Button>
            <Button
              type="button"
              icon={<UserPlus className="size-4" />}
              onClick={() => {
                setShowCreateModal(true);
                setError('');
                setNotice('');
              }}
            >
              Tambah Reviewer Baru
            </Button>
          </div>
        }
      />

      <section aria-label="Ringkasan Reviewer" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Total Reviewer"
          to="/reviewers#reviewers-list"
          value={summary.total}
          icon={<Users className="size-5" />}
          tone="primary"
          subtext="Terdaftar sebagai HRD & manajemen"
          loading={loading}
        />
        <StatCard
          label="Reviewer Aktif"
          to="/reviewers?status=active#reviewers-list"
          value={summary.active}
          icon={<ShieldCheck className="size-5" />}
          tone="tertiary"
          subtext="Siap menerima penugasan review"
          loading={loading}
        />
        <StatCard
          label="Non-aktif"
          to="/reviewers?status=inactive#reviewers-list"
          value={summary.inactive}
          icon={<UserX className="size-5" />}
          tone="warning"
          subtext="Akses portal review dinonaktifkan"
          loading={loading}
        />
        <StatCard
          label="Total Course Direview"
          to="/courses?reviewStatus=pending_review#courses-list"
          value={summary.totalReviews}
          icon={<ClipboardCheck className="size-5" />}
          tone="secondary"
          subtext="Akumulasi tinjauan course"
          loading={loading}
        />
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </div>
      )}
      {notice && (
        <output className="block rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
          {notice}
        </output>
      )}

      <Card
        id="reviewers-list"
        className="scroll-mt-20"
        title="Daftar Akun Reviewer"
        subtitle="Data identitas HRD / Manajemen terkait persetujuan materi."
        noPadding
        action={
          <span className="inline-flex items-center rounded-full border border-outline/40 bg-surface-low px-3 py-1 text-xs font-semibold tabular-nums text-secondary dark:border-[#3f3f3f] dark:bg-[#242424]/70 dark:text-[#b8b8b8]">
            {filteredReviewers.length} dari {reviewers.length} reviewer
          </span>
        }
        footer={
          <div className="px-2">
            <Pagination {...page} onPageChange={page.setPage} onPageSizeChange={page.setPageSize} />
          </div>
        }
      >
        <div className="space-y-4 p-4 sm:p-6">
          <ListFilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Cari nama, NPK, email, jabatan, atau departemen..."
            filter={statusFilter}
            onFilter={setStatusFilter}
            label="Filter Status"
            options={[
              { value: 'all', label: 'Semua Status' },
              { value: 'active', label: 'Hanya Aktif' },
              { value: 'inactive', label: 'Hanya Non-aktif' },
            ]}
          />
          {selectedAllReviewers.length > 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-outline/40 bg-surface-low/90 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-[#3f3f3f] dark:bg-[#242424]/70">
              <div className="text-sm font-medium text-on-surface">
                <span>{selectedAllReviewers.length} reviewer dicentang</span>
                {selectedEligibleReviewers.length < selectedAllReviewers.length && (
                  <span className="ml-1.5 text-xs text-muted">
                    ({selectedEligibleReviewers.length} dapat dihapus; reviewer dengan tugas aktif hanya dapat diekspor)
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedEligibleReviewers.length > 0 && (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    icon={<Trash2 className="size-4" />}
                    disabled={busy}
                    onClick={handleBulkDelete}
                    className="w-full sm:w-auto"
                  >
                    Hapus Terpilih ({selectedEligibleReviewers.length})
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        <Pagination position="top" {...page} onPageChange={page.setPage} onPageSizeChange={page.setPageSize} />

        <DataTable
          columns={columns}
          loading={loading || page.listLoading}
          empty={!page.pagedItems.length}
          emptyMessage={
            reviewers.length
              ? 'Tidak ada reviewer yang cocok dengan kata kunci atau filter status saat ini.'
              : 'Belum ada akun reviewer. Tambahkan akun reviewer untuk memulai proses peninjauan materi.'
          }
          emptyAction={
            !reviewers.length ? (
              <Button
                type="button"
                size="sm"
                icon={<UserPlus className="size-4" />}
                onClick={() => setShowCreateModal(true)}
              >
                Tambah Reviewer Baru
              </Button>
            ) : null
          }
          ariaLabel="Tabel daftar reviewer"
          className="mx-4 mb-4 rounded-lg shadow-none sm:mx-6 sm:mb-5"
        >
          {page.pagedItems.map((reviewer) => (
            <ReviewerRow
              key={reviewer.employee_npk}
              reviewer={reviewer}
              busy={busy}
              isChecked={selectedReviewers.has(String(reviewer.employee_npk))}
              onToggleSelect={toggleReviewerSelection}
              onView={setViewingReviewer}
              onEdit={(r) => {
                setEditTarget(r);
                setEditStatus(r.status);
                setError('');
                setNotice('');
              }}
              onEmail={setEmailTarget}
              onReactivate={handleReactivate}
              onTransfer={(r) => {
                setTransferTarget(r);
                setError('');
                setNotice('');
              }}
              onDeactivate={handleDeactivate}
              onHardDelete={handleHardDelete}
            />
          ))}
        </DataTable>
      </Card>

      <ReviewerTransferModal
        transferTarget={transferTarget}
        reviewers={reviewers}
        busy={busy}
        onClose={() => setTransferTarget(null)}
        onSubmit={handleTransferReviewTasks}
      />
      <CreateReviewerModal
        isOpen={showCreateModal}
        busy={busy}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreate}
      />
      <EditReviewerModal
        editTarget={editTarget}
        editStatus={editStatus}
        setEditStatus={setEditStatus}
        reviewers={reviewers}
        busy={busy}
        onClose={() => setEditTarget(null)}
        onSubmit={handleUpdate}
      />
      <EmailReviewerModal
        emailTarget={emailTarget}
        busy={busy}
        onClose={() => setEmailTarget(null)}
        onSubmit={handleSendEmail}
      />
      <ReviewerDetailModal
        viewingReviewer={viewingReviewer}
        onClose={() => setViewingReviewer(null)}
        onEdit={(r) => {
          setViewingReviewer(null);
          setEditTarget(r);
          setEditStatus(r.status);
        }}
      />
    </div>
  );
}
