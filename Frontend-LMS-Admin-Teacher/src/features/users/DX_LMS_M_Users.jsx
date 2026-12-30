import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useOutletContext } from 'react-router-dom';
import { Building2, Download, GraduationCap, ShieldCheck, Trash2, UserPlus, Users, UserX } from 'lucide-react';
import { api } from '../../api/client';
import { hasPermission } from '../../utils/access-control';
import Button from '../../components/Button';
import useAutoClear from '../../hooks/useAutoClear';
import Card from '../../components/Card';
import DataTable from '../../components/DataTable';
import ListFilterBar from '../../components/ListFilterBar';
import PageHeader from '../../components/PageHeader';
import Pagination, { usePagination } from '../../components/Pagination';
import StatCard from '../../components/StatCard';
import { useOrgUnits } from '../../utils/org-units';
import showAlert from '../../utils/alert';
import { useQueryParamState } from '../../hooks/useQueryParamState';
import { useQueueRefresh } from '../../hooks/useQueueRefresh';
import { buildAccountDirectoryColumns } from '../../components/table/table-columns';
import OrgUnitsModal from './components/OrgUnitsModal';
import { UserCreateModals } from './components/users-page/UserCreateModals';
import UserDetailModal from './components/users-page/UserDetailModal';
import UserEditModal from './components/users-page/UserEditModal';
import { SendUserEmailModal, TransferUserTasksModal } from './components/users-page/UserEmailTransferModals';
import UserTableRow from './components/users-page/UserTableRow';
import { useUsersActions } from './hooks/useUsersActions';
import { exportUsersExcel } from './utils/usersUtils';

// Unified user and reviewer directory: CRUD, NPK rename, avatar upload, bulk job queues, Excel export, and task transfer.
export default function UsersPage() {
  const currentUser = useOutletContext();
  const location = useLocation();
  const isAdmin = currentUser?.role === 'admin';
  const canManageUsers = hasPermission(currentUser, 'users.manage');
  const { departments, positions, plants, getPositionsForDepartment, refresh: refreshOrgUnits } = useOrgUnits();
  const [orgUnitsOpen, setOrgUnitsOpen] = useState(false);
  const [createUserDept, setCreateUserDept] = useState('');
  const [createReviewerDept, setCreateReviewerDept] = useState('');
  const [editDept, setEditDept] = useState('');

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [roleFilter, setRoleFilter] = useQueryParamState('role', 'all');
  const [statusFilter, setStatusFilter] = useQueryParamState('status', 'all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoClear(notice, setNotice);
  const [selectedUsers, setSelectedUsers] = useState(() => new Set());

  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [showCreateReviewerModal, setShowCreateReviewerModal] = useState(false);
  const [createUserRole, setCreateUserRole] = useState('student');
  const [editTarget, setEditTarget] = useState(null);
  const [editRole, setEditRole] = useState('student');
  const [editStatus, setEditStatus] = useState('active');
  const [emailTarget, setEmailTarget] = useState(null);
  const [transferTarget, setTransferTarget] = useState(null);
  const [viewingUser, setViewingUser] = useState(null);
  const [detailEntry, setDetailEntry] = useState({ npk: '', data: null });
  const [detailLoadedNpk, setDetailLoadedNpk] = useState('');

  useEffect(() => {
    const npk = viewingUser?.employee_npk;
    if (!npk) return undefined;
    let active = true;
    api(`/users/${encodeURIComponent(npk)}/detail`)
      .then((res) => {
        if (active) setDetailEntry({ npk, data: res || null });
      })
      .catch(() => {
        if (active) setDetailEntry({ npk, data: null });
      })
      .finally(() => {
        if (active) setDetailLoadedNpk(npk);
      });
    return () => {
      active = false;
    };
  }, [viewingUser?.employee_npk]);

  const userDetailData =
    viewingUser?.employee_npk && detailEntry.npk === viewingUser.employee_npk ? detailEntry.data : null;
  const loadingUserDetail = Boolean(viewingUser?.employee_npk) && detailLoadedNpk !== viewingUser.employee_npk;

  const loadSeqRef = useRef(0);

  const applyUsersResult = useCallback((result) => {
    const nextUsers = Array.isArray(result?.users) ? result.users : [];
    setUsers(nextUsers);
    const validNpks = new Set(nextUsers.map((u) => String(u.employee_npk)));
    setSelectedUsers((prev) => {
      const next = new Set([...prev].filter((npk) => validNpks.has(npk)));
      return next.size === prev.size ? prev : next;
    });
    setError('');
  }, []);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const seq = ++loadSeqRef.current;
      if (!silent) setLoading(true);
      try {
        const result = await api('/users');
        if (seq !== loadSeqRef.current) return;
        applyUsersResult(result);
      } catch (e) {
        if (seq !== loadSeqRef.current) return;
        if (!silent) {
          setError(e.message || 'Gagal memuat daftar pengguna.');
          setUsers([]);
          void showAlert.error('Gagal Memuat Pengguna', e.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [applyUsersResult]
  );

  useEffect(() => {
    const seq = ++loadSeqRef.current;
    let active = true;
    void (async () => {
      try {
        const result = await api('/users');
        if (!active || seq !== loadSeqRef.current) return;
        applyUsersResult(result);
      } catch (e) {
        if (!active || seq !== loadSeqRef.current) return;
        setError(e.message || 'Gagal memuat daftar pengguna.');
        setUsers([]);
        void showAlert.error('Gagal Memuat Pengguna', e.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [applyUsersResult]);

  useQueueRefresh(
    useCallback(() => load({ silent: true }), [load]),
    { includeItemSettled: true }
  );

  const routeCreateAction = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const action = params.get('action');
    if (action === 'create-reviewer' || location.hash === '#create-reviewer') return 'reviewer';
    if (action === 'create-user' || action === 'create' || location.hash === '#create-user') return 'user';
    return '';
  }, [location.search, location.hash]);

  const routeActionKey = routeCreateAction ? `${location.search}${location.hash}` : '';
  const [prevRouteActionKey, setPrevRouteActionKey] = useState('');
  if (routeActionKey !== prevRouteActionKey) {
    setPrevRouteActionKey(routeActionKey);
    if (routeCreateAction === 'reviewer') setShowCreateReviewerModal(true);
    else if (routeCreateAction === 'user') setShowCreateUserModal(true);
  }

  const summary = useMemo(
    () => ({
      total: users.length,
      active: users.filter((u) => u.status === 'active').length,
      inactive: users.filter((u) => u.status !== 'active').length,
      reviewers: users.filter((u) => u.role === 'reviewer').length,
      students: users.filter((u) => u.role === 'student').length,
      teachers: users.filter((u) => u.role === 'teacher').length,
      admins: users.filter((u) => u.role === 'admin').length,
    }),
    [users]
  );

  const activeReviewers = useMemo(() => users.filter((u) => u.role === 'reviewer' && u.status === 'active'), [users]);

  const filteredUsers = useMemo(() => {
    const keyword = deferredSearch.trim().toLowerCase();
    return (users || []).filter((u) => {
      if (!u) return false;
      const matchRole = roleFilter === 'all' || u.role === roleFilter;
      const matchStatus = statusFilter === 'all' || u.status === statusFilter;
      const term =
        `${u.fullname || ''} ${u.employee_npk || ''} ${u.email || ''} ${u.department || ''} ${u.position || ''} ${u.role || ''} ${u.phone_number || ''}`.toLowerCase();
      return matchRole && matchStatus && (!keyword || term.includes(keyword));
    });
  }, [users, roleFilter, statusFilter, deferredSearch]);

  const page = usePagination(filteredUsers, 25);
  const selectedFilteredUsers = useMemo(
    () => filteredUsers.filter((u) => u && selectedUsers.has(String(u.employee_npk))),
    [filteredUsers, selectedUsers]
  );
  const selectedAllUsers = useMemo(
    () => (users || []).filter((u) => u && selectedUsers.has(String(u.employee_npk))),
    [users, selectedUsers]
  );
  const eligibleUsers = useMemo(
    () =>
      filteredUsers.filter(
        (u) => u && u.employee_npk !== currentUser?.npk && !(u.role === 'reviewer' && Number(u.active_reviews || 0) > 0)
      ),
    [filteredUsers, currentUser?.npk]
  );
  const selectedEligibleUsers = useMemo(
    () => eligibleUsers.filter((u) => selectedUsers.has(String(u.employee_npk))),
    [eligibleUsers, selectedUsers]
  );
  const selectedActiveEligibleCount = useMemo(
    () => selectedEligibleUsers.filter((u) => u.status === 'active').length,
    [selectedEligibleUsers]
  );
  const allFilteredSelected = filteredUsers.length > 0 && selectedFilteredUsers.length === filteredUsers.length;

  const actions = useUsersActions({
    currentUser,
    isAdmin,
    load,
    setUsers,
    setSelectedUsers,
    selectedEligibleUsers,
    setError,
    setNotice,
    createUserRole,
    editTarget,
    setEditTarget,
    editRole,
    editStatus,
    emailTarget,
    setEmailTarget,
    transferTarget,
    setTransferTarget,
    setShowCreateUserModal,
    setShowCreateReviewerModal,
  });

  function toggleAllFilteredUsers() {
    setSelectedUsers((prev) => {
      const next = new Set(prev);
      filteredUsers.forEach((u) =>
        allFilteredSelected ? next.delete(String(u.employee_npk)) : next.add(String(u.employee_npk))
      );
      return next;
    });
  }

  function toggleSelectUser(npk) {
    const key = String(npk);
    setSelectedUsers((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const columns = buildAccountDirectoryColumns({
    preset: 'user',
    selectAriaLabel: 'Pilih semua pengguna pada hasil filter',
    disableSelect: !filteredUsers.length || actions.busy,
    allSelected: allFilteredSelected,
    onToggleSelectAll: toggleAllFilteredUsers,
  });

  return (
    <div className="w-full max-w-none min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Administrasi & Manajemen"
        title="Manajemen Pengguna"
        description="Akun Student, Teacher, Admin, dan Reviewer."
        onRefresh={() => load()}
        refreshing={loading}
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              icon={<Download className="size-4" />}
              onClick={() =>
                exportUsersExcel(selectedAllUsers.length ? selectedAllUsers : filteredUsers, {
                  selectedOnly: selectedAllUsers.length > 0,
                })
              }
              disabled={loading || (!selectedAllUsers.length && !filteredUsers.length)}
            >
              {selectedAllUsers.length ? `Export Terpilih (${selectedAllUsers.length})` : 'Export Excel'}
            </Button>
            {canManageUsers && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full sm:w-auto"
                  icon={<Building2 className="size-4" />}
                  onClick={() => setOrgUnitsOpen(true)}
                >
                  Departemen, Jabatan &amp; Plant
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  className="w-full sm:w-auto"
                  icon={<UserPlus className="size-4" />}
                  onClick={() => {
                    setShowCreateUserModal(true);
                    setError('');
                    setNotice('');
                  }}
                >
                  Tambah Pengguna
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full sm:w-auto"
                  icon={<ShieldCheck className="size-4" />}
                  onClick={() => {
                    setShowCreateReviewerModal(true);
                    setError('');
                    setNotice('');
                  }}
                >
                  Tambah Reviewer
                </Button>
              </>
            )}
          </div>
        }
      />

      <section aria-label="Ringkasan Pengguna" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Total Pengguna"
          to="/users#users-list"
          value={summary.total}
          icon={<Users className="size-5" />}
          tone="primary"
          subtext="Seluruh akun terdaftar di portal"
          loading={loading}
        />
        <StatCard
          label="Reviewer (HRD)"
          to="/users?role=reviewer#users-list"
          value={summary.reviewers}
          icon={<ShieldCheck className="size-5" />}
          tone="tertiary"
          subtext="Akses persetujuan materi"
          loading={loading}
        />
        <StatCard
          label="Student & Teacher"
          to="/users?role=student#users-list"
          value={summary.students + summary.teachers}
          icon={<GraduationCap className="size-5" />}
          tone="secondary"
          subtext={`${summary.students} student · ${summary.teachers} teacher`}
          loading={loading}
        />
        <StatCard
          label="Akun Non-aktif"
          to="/users?status=inactive#users-list"
          value={summary.inactive}
          icon={<UserX className="size-5" />}
          tone="warning"
          subtext="Akses portal dinonaktifkan"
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
        id="users-list"
        className="scroll-mt-20 min-h-[420px]"
        title="Daftar Akun Pengguna & Reviewer"
        subtitle="Data identitas, peran, status, dan penugasan seluruh akun portal."
        noPadding
        action={
          <span className="inline-flex items-center rounded-full border border-outline/40 bg-surface-low px-3 py-1 text-xs font-semibold tabular-nums text-secondary dark:border-[#3f3f3f] dark:bg-[#242424]/70 dark:text-[#b8b8b8]">
            {filteredUsers.length} dari {users.length} akun
          </span>
        }
        footer={
          <div className="px-2">
            <Pagination {...page} onPageChange={page.setPage} onPageSizeChange={page.setPageSize} />
          </div>
        }
      >
        <div className="space-y-4 p-4 sm:p-6">
          <div className="flex w-full items-center gap-2 overflow-x-auto border-b border-outline/30 pb-3 hide-scrollbar sm:flex-wrap sm:overflow-visible dark:border-[#2e2e2e]">
            {[
              { id: 'all', label: 'Semua Peran', count: summary.total },
              { id: 'reviewer', label: 'Reviewer (HRD)', count: summary.reviewers },
              { id: 'student', label: 'Student', count: summary.students },
              { id: 'teacher', label: 'Teacher', count: summary.teachers },
              { id: 'admin', label: 'Admin', count: summary.admins },
            ].map((tab) => {
              const active = roleFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => setRoleFilter(tab.id)}
                  className={`inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:min-h-0 sm:px-3 sm:py-1.5 ${
                    active
                      ? 'bg-primary text-white shadow-sm'
                      : 'border border-outline/40 bg-transparent text-on-surface hover:border-outline dark:border-[#3f3f3f] dark:text-[#b8b8b8] dark:hover:border-slate-600'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${active ? 'bg-black/25 text-white' : 'bg-transparent text-muted dark:text-[#8f8f8f]'}`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <ListFilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Cari nama, NPK, email, jabatan, departemen, atau peran..."
            filter={statusFilter}
            onFilter={setStatusFilter}
            label="Filter Status"
            options={[
              { value: 'all', label: 'Semua Status' },
              { value: 'active', label: 'Hanya Aktif' },
              { value: 'inactive', label: 'Hanya Non-aktif' },
            ]}
          />

          {selectedAllUsers.length > 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-outline/40 bg-surface-low/90 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-[#3f3f3f] dark:bg-[#242424]/70">
              <div className="text-sm font-medium text-on-surface">
                <span>{selectedAllUsers.length} akun dicentang</span>
                {selectedEligibleUsers.length < selectedAllUsers.length && (
                  <span className="ml-1.5 text-xs text-muted">
                    ({selectedEligibleUsers.length} dapat dihapus/dinonaktifkan; akun sendiri &amp; reviewer dengan
                    tugas aktif hanya dapat diekspor)
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedActiveEligibleCount > 0 && (
                  <Button
                    type="button"
                    variant="warning"
                    size="sm"
                    icon={<UserX className="size-4" />}
                    disabled={actions.busy}
                    onClick={actions.handleBulkDeactivate}
                    className="w-full sm:w-auto"
                  >
                    Nonaktifkan ({selectedActiveEligibleCount})
                  </Button>
                )}
                {selectedEligibleUsers.length > 0 && (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    icon={<Trash2 className="size-4" />}
                    disabled={actions.busy}
                    onClick={actions.handleBulkDelete}
                    className="w-full sm:w-auto"
                  >
                    Hapus Terpilih ({selectedEligibleUsers.length})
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
          emptyMessage="Tidak ada data akun pengguna yang cocok dengan kriteria filter."
          className="min-h-[520px]"
        >
          {page.pagedItems.map((user) => (
            <UserTableRow
              key={user.employee_npk}
              user={user}
              currentUserNpk={currentUser?.npk}
              busy={actions.busy}
              isSelected={selectedUsers.has(String(user.employee_npk))}
              onToggleSelect={toggleSelectUser}
              onView={setViewingUser}
              onEdit={(u) => {
                setEditTarget(u);
                setEditRole(u.role);
                setEditStatus(u.status);
                setError('');
                setNotice('');
              }}
              onEmail={setEmailTarget}
              onReactivate={actions.handleReactivate}
              onTransfer={(u) => {
                setTransferTarget(u);
                setError('');
                setNotice('');
              }}
              onDeactivate={actions.handleDeactivate}
              onDelete={actions.handleDelete}
            />
          ))}
        </DataTable>
      </Card>

      <UserCreateModals
        showCreateUserModal={showCreateUserModal}
        setShowCreateUserModal={setShowCreateUserModal}
        createUserRole={createUserRole}
        setCreateUserRole={setCreateUserRole}
        createUserDept={createUserDept}
        setCreateUserDept={setCreateUserDept}
        showCreateReviewerModal={showCreateReviewerModal}
        setShowCreateReviewerModal={setShowCreateReviewerModal}
        createReviewerDept={createReviewerDept}
        setCreateReviewerDept={setCreateReviewerDept}
        departments={departments}
        getPositionsForDepartment={getPositionsForDepartment}
        plants={plants}
        positions={[...new Map(positions.map((item) => [item.position_id || item.name, item])).values()]}
        busy={actions.busy}
        onCreateUser={actions.handleCreateUser}
        onImportUsers={actions.handleImportUsers}
        onCreateReviewer={actions.handleCreateReviewer}
      />

      <UserEditModal
        editTarget={editTarget}
        setEditTarget={setEditTarget}
        editRole={editRole}
        setEditRole={setEditRole}
        editStatus={editStatus}
        setEditStatus={setEditStatus}
        editDept={editDept}
        setEditDept={setEditDept}
        currentUser={currentUser}
        isAdmin={isAdmin}
        activeReviewers={activeReviewers}
        departments={departments}
        getPositionsForDepartment={getPositionsForDepartment}
        plants={plants}
        busy={actions.busy}
        uploadingTargetAvatar={actions.uploadingTargetAvatar}
        onUploadAvatar={actions.handleUploadTargetAvatar}
        onRemoveAvatar={actions.handleRemoveTargetAvatar}
        onSubmit={actions.handleUpdate}
      />

      <SendUserEmailModal
        emailTarget={emailTarget}
        busy={actions.busy}
        onClose={() => setEmailTarget(null)}
        onSubmit={actions.handleSendEmail}
      />
      <TransferUserTasksModal
        transferTarget={transferTarget}
        activeReviewers={activeReviewers}
        busy={actions.busy}
        onClose={() => setTransferTarget(null)}
        onSubmit={actions.handleTransferReviewTasks}
      />

      <UserDetailModal
        viewingUser={viewingUser}
        userDetailData={userDetailData}
        loadingUserDetail={loadingUserDetail}
        canManageUsers={canManageUsers}
        isAdmin={isAdmin}
        onClose={() => setViewingUser(null)}
        onEdit={(u) => {
          setViewingUser(null);
          setEditTarget(u);
          setEditRole(u.role);
          setEditStatus(u.status);
        }}
        onEmail={(u) => {
          setViewingUser(null);
          setEmailTarget(u);
        }}
      />

      <OrgUnitsModal isOpen={orgUnitsOpen} onClose={() => setOrgUnitsOpen(false)} onChanged={refreshOrgUnits} />
    </div>
  );
}
