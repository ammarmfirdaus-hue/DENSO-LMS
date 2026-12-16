import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import {
  ArrowRightLeft,
  Building2,
  Camera,
  CheckCircle2,
  Download,
  Edit3,
  GraduationCap,
  Mail,
  Pencil,
  Presentation,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  UserX
} from 'lucide-react';
import { api } from '../../api/client';
import { hasPermission } from '../../utils/access-control';
import { getCourseReviewLabel } from '../../utils/course-status';
import Button from '../../components/Button';
import Card from '../../components/Card';
import DataTable from '../../components/DataTable';
import ListFilterBar from '../../components/ListFilterBar';
import Modal from '../../components/Modal';
import PageHeader from '../../components/PageHeader';
import Pagination, { usePagination } from '../../components/Pagination';
import SearchableSelect from '../../components/SearchableSelect';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import UserAvatar from '../../components/UserAvatar';
import { useOrgUnits } from '../../utils/org-units';
import OrgUnitsModal from './OrgUnitsModal';
import showAlert from '../../utils/alert';
import { compressImageToWebP } from '../../utils/compress-forum-image';
import { useQueryParamState } from '../../utils/useQueryParamState';

const FIELD_CLASS =
  'mt-1 h-10 w-full rounded-md border border-outline/80 bg-white px-3 text-sm text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

const DISABLED_FIELD_CLASS =
  'mt-1 h-10 w-full cursor-not-allowed rounded-md border border-outline/50 bg-surface-low px-3 text-sm text-muted dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-400';

const IMPORT_COLUMNS = ['npk', 'fullname', 'email', 'role', 'status', 'password'];

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') {
      cell += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && char === ',') {
      row.push(cell);
      cell = '';
    } else if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  if (quoted) throw new Error('Format CSV tidak valid: tanda kutip belum ditutup.');
  if (!rows.length) throw new Error('File CSV belum memiliki data.');
  const headers = rows.shift().map((value) => value.replace(/^\uFEFF/, '').trim().toLowerCase());
  const missing = IMPORT_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length) throw new Error(`Kolom wajib belum ada: ${missing.join(', ')}.`);
  return rows.map((values, index) => ({
    ...Object.fromEntries(
      headers.map((header, column) => [header, (values[column] || '').trim()])
    ),
    _row: index + 2
  }));
}

function downloadCsv(filename, rows) {
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const ACTIVITY_TYPE_LABELS = {
  course_completed: 'Course Selesai',
  course_enrolled: 'Terdaftar Course',
  material_completed: 'Materi Selesai',
  quiz_completed: 'Quiz Selesai',
  quiz_submitted: 'Quiz Dikirim',
  quiz_passed: 'Lulus Quiz',
  login: 'Masuk Portal',
  logout: 'Keluar Portal',
  profile_updated: 'Profil Diperbarui'
};

function formatActivityType(type) {
  const raw = String(type || '').trim();
  if (!raw) return 'Aktivitas';
  const key = raw.toLowerCase();
  if (ACTIVITY_TYPE_LABELS[key]) return ACTIVITY_TYPE_LABELS[key];
  return raw.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

const ROLE_COLOR_STYLES = {
  admin: {
    avatarBg: 'bg-transparent border border-red-200 text-red-600 dark:border-red-900/50 dark:text-red-300',
    border: 'border-red-200 dark:border-red-900/50'
  },
  reviewer: {
    avatarBg: 'bg-transparent border border-purple-200 text-purple-700 dark:border-purple-900/50 dark:text-purple-300',
    border: 'border-purple-200 dark:border-purple-900/50'
  },
  teacher: {
    avatarBg: 'bg-transparent border border-emerald-200 text-emerald-600 dark:border-emerald-900/50 dark:text-emerald-300',
    border: 'border-emerald-200 dark:border-emerald-900/50'
  },
  student: {
    avatarBg: 'bg-transparent border border-outline/50 text-on-surface dark:border-slate-700 dark:text-slate-200',
    border: 'border-slate-200 dark:border-slate-700'
  }
};

export default function UsersPage() {
  const currentUser = useOutletContext();
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = currentUser?.role === 'admin';
  const canManageUsers = hasPermission(currentUser, 'users.manage');
  const { departments, getPositionsForDepartment, refresh: refreshOrgUnits } = useOrgUnits();
  const [orgUnitsOpen, setOrgUnitsOpen] = useState(false);
  const [createUserDept, setCreateUserDept] = useState('');
  const [createReviewerDept, setCreateReviewerDept] = useState('');
  const [editDept, setEditDept] = useState('');

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useQueryParamState('role', 'all');
  const [statusFilter, setStatusFilter] = useQueryParamState('status', 'all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState(() => new Set());
  const importInput = useRef(null);
  const [sendImportEmail, setSendImportEmail] = useState(false);

  // Modals state
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [showCreateReviewerModal, setShowCreateReviewerModal] = useState(false);
  const [createUserRole, setCreateUserRole] = useState('student');
  const [editTarget, setEditTarget] = useState(null);
  const [editRole, setEditRole] = useState('student');
  const [editStatus, setEditStatus] = useState('active');
  const [uploadingTargetAvatar, setUploadingTargetAvatar] = useState(false);
  const [emailTarget, setEmailTarget] = useState(null);
  const [transferTarget, setTransferTarget] = useState(null);
  const [viewingUser, setViewingUser] = useState(null);
  const [userDetailData, setUserDetailData] = useState(null);
  const [loadingUserDetail, setLoadingUserDetail] = useState(false);

  useEffect(() => {
    if (!viewingUser?.employee_npk) {
      setUserDetailData(null);
      return;
    }
    let active = true;
    setLoadingUserDetail(true);
    api(`/users/${encodeURIComponent(viewingUser.employee_npk)}/detail`)
      .then((res) => {
        if (active) setUserDetailData(res || null);
      })
      .catch(() => {
        if (active) setUserDetailData(null);
      })
      .finally(() => {
        if (active) setLoadingUserDetail(false);
      });
    return () => {
      active = false;
    };
  }, [viewingUser?.employee_npk]);

  async function load() {
    setLoading(true);
    try {
      const result = await api('/users');
      setUsers(Array.isArray(result?.users) ? result.users : []);
      setError('');
    } catch (e) {
      setError(e.message || 'Gagal memuat daftar pengguna.');
      setUsers([]);
      showAlert.error('Gagal Memuat Pengguna', e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const handleJobSettled = () => load();
    window.addEventListener('dls_job_settled', handleJobSettled);
    window.addEventListener('dls_job_item_settled', handleJobSettled);
    return () => {
      window.removeEventListener('dls_job_settled', handleJobSettled);
      window.removeEventListener('dls_job_item_settled', handleJobSettled);
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const action = params.get('action');
    if (action === 'create-reviewer' || location.hash === '#create-reviewer') {
      setShowCreateReviewerModal(true);
    } else if (action === 'create-user' || action === 'create' || location.hash === '#create-user') {
      setShowCreateUserModal(true);
    }
  }, [location.search, location.hash]);

  const summary = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.status === 'active').length;
    const inactive = users.filter((u) => u.status !== 'active').length;
    const reviewers = users.filter((u) => u.role === 'reviewer').length;
    const students = users.filter((u) => u.role === 'student').length;
    const teachers = users.filter((u) => u.role === 'teacher').length;
    const admins = users.filter((u) => u.role === 'admin').length;
    return { total, active, inactive, reviewers, students, teachers, admins };
  }, [users]);

  const activeReviewers = useMemo(
    () => users.filter((u) => u.role === 'reviewer' && u.status === 'active'),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return (users || []).filter((u) => {
      if (!u) return false;
      const matchRole = roleFilter === 'all' || u.role === roleFilter;
      const matchStatus = statusFilter === 'all' || u.status === statusFilter;
      const term = `${u.fullname || ''} ${u.employee_npk || ''} ${u.email || ''} ${u.department || ''} ${u.position || ''} ${u.role || ''} ${u.phone_number || ''}`.toLowerCase();
      return matchRole && matchStatus && (!keyword || term.includes(keyword));
    });
  }, [users, roleFilter, statusFilter, search]);

  const page = usePagination(filteredUsers, 15);

  const eligibleUsers = useMemo(
    () =>
      filteredUsers.filter((u) => {
        if (!u || u.employee_npk === currentUser?.npk) return false;
        if (u.role === 'reviewer' && Number(u.active_reviews || 0) > 0) return false;
        return true;
      }),
    [filteredUsers, currentUser?.npk]
  );

  const selectedEligibleUsers = useMemo(
    () => eligibleUsers.filter((u) => selectedUsers.has(String(u.employee_npk))),
    [eligibleUsers, selectedUsers]
  );

  const allEligibleSelected =
    eligibleUsers.length > 0 && selectedEligibleUsers.length === eligibleUsers.length;

  function toggleAllEligibleUsers() {
    setSelectedUsers((prev) => {
      const next = new Set(prev);
      if (allEligibleSelected) {
        eligibleUsers.forEach((u) => next.delete(String(u.employee_npk)));
      } else {
        eligibleUsers.forEach((u) => next.add(String(u.employee_npk)));
      }
      return next;
    });
  }

  function toggleSelectUser(npk) {
    setSelectedUsers((prev) => {
      const next = new Set(prev);
      const key = String(npk);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  // Handle Create Regular User (Student, Teacher, Admin)
  async function handleCreateUser(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    values.role = createUserRole;
    values.sendEmail = values.sendEmail === 'on';

    setBusy(true);
    setError('');
    setNotice('');

    try {
      if (values.sendEmail) {
        await api('/jobs/users', {
          method: 'POST',
          body: JSON.stringify({
            items: [
              {
                ...values,
                action: 'upsert',
                status: 'active',
                label: `${values.fullname} (${values.npk})`
              }
            ]
          })
        });
        showAlert.success(
          'Pembuatan Akun Masuk Antrean',
          `Akun ${values.npk} akan dibuat dan kredensial dikirim ke ${values.email}.`
        );
      } else {
        await api('/users', {
          method: 'POST',
          body: JSON.stringify(values)
        });
        showAlert.success('Pengguna Dibuat', `Akun ${values.fullname} (${values.role}) berhasil ditambahkan.`);
      }

      setShowCreateUserModal(false);
      form.reset();
      await load();
    } catch (e) {
      setError(e.message || 'Gagal menambahkan pengguna baru.');
      showAlert.error('Gagal Membuat Pengguna', e.message);
    } finally {
      setBusy(false);
    }
  }

  // Handle Create Reviewer (HRD / Reviewer)
  async function handleCreateReviewer(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    values.role = 'reviewer';
    values.sendEmail = values.sendEmail === 'on';

    setBusy(true);
    setError('');
    setNotice('');

    try {
      if (values.sendEmail) {
        await api('/jobs/users', {
          method: 'POST',
          body: JSON.stringify({
            items: [
              {
                ...values,
                action: 'upsert',
                status: 'active',
                label: `${values.fullname} (${values.npk})`
              }
            ]
          })
        });
        showAlert.success(
          'Akun Reviewer Masuk Antrean',
          `Akun reviewer ${values.npk} akan dibuat dan kredensial dikirim ke ${values.email}.`
        );
      } else {
        await api('/reviewers', {
          method: 'POST',
          body: JSON.stringify(values)
        });
        showAlert.success('Reviewer Dibuat', `Akun reviewer ${values.fullname} berhasil ditambahkan.`);
      }

      setShowCreateReviewerModal(false);
      form.reset();
      await load();
    } catch (e) {
      setError(e.message || 'Gagal menambahkan reviewer baru.');
      showAlert.error('Gagal Membuat Reviewer', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadTargetAvatar(file) {
    if (!editTarget || !file) return;
    setUploadingTargetAvatar(true);
    try {
      const webpFile = await compressImageToWebP(file);
      const fd = new FormData();
      fd.append('image', webpFile, webpFile.name);
      const res = await api(`/users/${encodeURIComponent(editTarget.employee_npk)}/avatar`, {
        method: 'POST',
        body: fd
      });
      const nextAvatar = res.avatarPath || null;
      setEditTarget((prev) => (prev ? { ...prev, avatar_path: nextAvatar } : prev));
      setUsers((prev) =>
        prev.map((u) => (u.employee_npk === editTarget.employee_npk ? { ...u, avatar_path: nextAvatar } : u))
      );
      if (editTarget.employee_npk === currentUser?.npk) {
        window.dispatchEvent(new CustomEvent('dls_profile_updated', { detail: { avatar_path: nextAvatar } }));
      }
      showAlert.success('Foto Profil Diperbarui', `Foto profil ${editTarget.fullname} berhasil diperbarui.`);
    } catch (e) {
      showAlert.error('Gagal Mengunggah Foto', e.message || 'Pastikan format JPG, PNG, GIF, atau WebP.');
    } finally {
      setUploadingTargetAvatar(false);
    }
  }

  async function handleRemoveTargetAvatar() {
    if (!editTarget) return;
    setUploadingTargetAvatar(true);
    try {
      await api(`/users/${encodeURIComponent(editTarget.employee_npk)}/avatar`, { method: 'DELETE' });
      setEditTarget((prev) => (prev ? { ...prev, avatar_path: null } : prev));
      setUsers((prev) =>
        prev.map((u) => (u.employee_npk === editTarget.employee_npk ? { ...u, avatar_path: null } : u))
      );
      if (editTarget.employee_npk === currentUser?.npk) {
        window.dispatchEvent(new CustomEvent('dls_profile_updated', { detail: { avatar_path: null } }));
      }
      showAlert.success('Foto Profil Dihapus', `Foto profil ${editTarget.fullname} telah dihapus.`);
    } catch (e) {
      showAlert.error('Gagal Menghapus Foto', e.message);
    } finally {
      setUploadingTargetAvatar(false);
    }
  }

  // Handle Update User or Reviewer
  async function handleUpdate(event) {
    event.preventDefault();
    if (!editTarget) return;

    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    values.role = editRole;
    values.status = editStatus;
    values.sendEmail = values.sendEmail === 'on';

    const targetReviewerNpk = form.targetReviewerNpk?.value;
    if (targetReviewerNpk) values.targetReviewerNpk = targetReviewerNpk;

    const trimmedNewNpk = typeof values.newNpk === 'string' ? values.newNpk.trim() : '';
    const isRenamingNpk = isAdmin && Boolean(trimmedNewNpk) && trimmedNewNpk !== editTarget.employee_npk;
    if (isRenamingNpk) {
      values.newNpk = trimmedNewNpk;
    } else {
      delete values.newNpk;
    }

    const isStudentPromotion = editTarget.role === 'student' && editRole === 'teacher';
    if (isStudentPromotion) {
      const confirmed = await showAlert.confirm({
        title: 'Promosikan Student menjadi Teacher?',
        text: `Akun ${editTarget.fullname} akan memakai role Teacher. Riwayat course tetap tersimpan dan bisa diakses melalui Mode Belajar.`,
        confirmText: 'Promosikan ke Teacher',
        cancelText: 'Batal',
        icon: 'question'
      });
      if (!confirmed) return;
    }

    if (values.sendEmail && values.password && values.password.length < 12) {
      showAlert.error('Kata Sandi Kurang Panjang', 'Kata sandi minimal 12 karakter jika ingin dikirim via email.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');

    try {
      const result =
        values.sendEmail && !isStudentPromotion && !isRenamingNpk
          ? await api('/jobs/users', {
              method: 'POST',
              body: JSON.stringify({
                items: [
                  {
                    ...values,
                    action: 'upsert',
                    npk: editTarget.employee_npk,
                    label: `${values.fullname} (${editTarget.employee_npk})`
                  }
                ]
              })
            })
          : await api(`/users/${encodeURIComponent(editTarget.employee_npk)}`, {
              method: 'PUT',
              body: JSON.stringify(values)
            });

      if (editTarget.employee_npk === currentUser?.npk && !values.sendEmail) {
        window.dispatchEvent(
          new CustomEvent('dls_profile_updated', {
            detail: {
              name: values.fullname,
              email: values.email,
              department: values.department,
              position: values.position,
              phone_number: values.phoneNumber
            }
          })
        );
      }

      setEditTarget(null);
      await load();

      if (values.sendEmail && !isStudentPromotion && !isRenamingNpk) {
        showAlert.success(
          'Perubahan Masuk Antrean',
          `Perubahan akun ${editTarget.employee_npk} dan email kredensial akan diproses di latar belakang.`
        );
      } else if (isStudentPromotion) {
        showAlert.success('Student Dipromosikan', `Akun ${editTarget.employee_npk} sekarang berstatus Teacher.`);
      } else if (isRenamingNpk) {
        showAlert.success(
          'Perubahan Disimpan',
          `Data akun ${values.fullname} berhasil diperbarui (NPK berubah dari ${editTarget.employee_npk} menjadi ${trimmedNewNpk}).`
        );
      } else {
        showAlert.success('Perubahan Disimpan', `Data akun ${values.fullname} berhasil diperbarui.`);
      }
    } catch (e) {
      setError(e.message || 'Gagal memperbarui akun.');
      showAlert.error('Gagal Memperbarui Akun', e.message);
    } finally {
      setBusy(false);
    }
  }

  // Handle Deactivate Account
  async function handleDeactivate(user) {
    if (user.employee_npk === currentUser?.npk) {
      showAlert.error('Operasi Ditolak', 'Anda tidak dapat menonaktifkan akun sendiri.');
      return;
    }

    if (user.role === 'reviewer' && Number(user.active_reviews || 0) > 0) {
      setTransferTarget({ ...user, pendingAction: 'deactivate' });
      return;
    }

    const confirmed = await showAlert.confirm({
      title: 'Nonaktifkan Akun?',
      text: `Akun ${user.fullname} (${user.employee_npk}) tidak akan dapat masuk ke portal. Data dan riwayat tetap tersimpan.`,
      confirmText: 'Ya, Nonaktifkan',
      cancelText: 'Batal',
      icon: 'warning'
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
              action: 'deactivate',
              npk: user.employee_npk,
              fullname: user.fullname,
              email: user.email,
              role: user.role,
              label: `${user.fullname} (${user.employee_npk})`
            }
          ]
        })
      });
      showAlert.success(
        'Penonaktifan Masuk Antrean',
        `Akun ${user.fullname} sedang diproses untuk dinonaktifkan.`
      );
      setSelectedUsers((prev) => {
        const next = new Set(prev);
        next.delete(String(user.employee_npk));
        return next;
      });
      await load();
    } catch (e) {
      setError(e.message || 'Gagal menonaktifkan akun.');
      showAlert.error('Gagal Menonaktifkan Akun', e.message);
    } finally {
      setBusy(false);
    }
  }

  // Handle Reactivate Account
  async function handleReactivate(user) {
    setBusy(true);
    setError('');
    setNotice('');

    try {
      await api(`/users/${encodeURIComponent(user.employee_npk)}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullname: user.fullname,
          email: user.email,
          role: user.role,
          status: 'active'
        })
      });
      showAlert.success('Akun Diaktifkan', `Akses masuk untuk ${user.fullname} berhasil dipulihkan.`);
      await load();
    } catch (e) {
      setError(e.message || 'Gagal mengaktifkan akun.');
      showAlert.error('Gagal Mengaktifkan Akun', e.message);
    } finally {
      setBusy(false);
    }
  }

  // Handle Hard Delete
  async function handleDelete(user) {
    if (user.employee_npk === currentUser?.npk) {
      showAlert.error('Operasi Ditolak', 'Anda tidak dapat menghapus akun sendiri.');
      return;
    }

    if (user.role === 'reviewer' && Number(user.active_reviews || 0) > 0) {
      setTransferTarget({ ...user, pendingAction: 'delete' });
      return;
    }

    const confirmed = await showAlert.confirm({
      title: 'Hapus Akun Pengguna?',
      text: `Akun ${user.fullname} (${user.employee_npk}) akan dihapus secara permanen jika tidak memiliki riwayat materi/tugas.`,
      confirmText: 'Ya, Hapus Akun',
      cancelText: 'Batal',
      icon: 'warning'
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
              npk: user.employee_npk,
              fullname: user.fullname,
              email: user.email,
              role: user.role,
              label: `${user.fullname} (${user.employee_npk})`
            }
          ]
        })
      });
      showAlert.success('Penghapusan Masuk Antrean', `Penghapusan akun ${user.fullname} sedang diproses.`);
      setSelectedUsers((prev) => {
        const next = new Set(prev);
        next.delete(String(user.employee_npk));
        return next;
      });
      await load();
    } catch (e) {
      setError(e.message || 'Gagal menghapus akun.');
      showAlert.error('Gagal Menghapus Akun', e.message);
    } finally {
      setBusy(false);
    }
  }

  // Handle Transfer Review Tasks
  async function handleTransferReviewTasks(event) {
    event.preventDefault();
    if (!transferTarget) return;

    const targetReviewerNpk = event.currentTarget.targetReviewerNpk?.value;
    if (!targetReviewerNpk) {
      showAlert.error('Pilih Reviewer Pengganti', 'Silakan pilih reviewer pengganti aktif.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');

    try {
      await api(`/reviewers/${encodeURIComponent(transferTarget.employee_npk)}/transfer-review-tasks`, {
        method: 'POST',
        body: JSON.stringify({ targetReviewerNpk })
      });

      if (transferTarget.pendingAction === 'deactivate') {
        await api('/jobs/users', {
          method: 'POST',
          body: JSON.stringify({
            items: [
              {
                action: 'deactivate',
                npk: transferTarget.employee_npk,
                fullname: transferTarget.fullname,
                email: transferTarget.email,
                role: transferTarget.role,
                label: `${transferTarget.fullname} (${transferTarget.employee_npk})`
              }
            ]
          })
        });
        showAlert.success(
          'Tugas Dialihkan & Akun Dinonaktifkan',
          `Seluruh tugas aktif dialihkan dan akun ${transferTarget.fullname} dinonaktifkan.`
        );
      } else if (transferTarget.pendingAction === 'delete') {
        await api('/jobs/users', {
          method: 'POST',
          body: JSON.stringify({
            items: [
              {
                action: 'delete',
                npk: transferTarget.employee_npk,
                fullname: transferTarget.fullname,
                email: transferTarget.email,
                role: transferTarget.role,
                label: `${transferTarget.fullname} (${transferTarget.employee_npk})`
              }
            ]
          })
        });
        showAlert.success(
          'Tugas Dialihkan & Akun Dihapus',
          `Seluruh tugas aktif dialihkan dan akun ${transferTarget.fullname} dihapus.`
        );
      } else {
        showAlert.success(
          'Tugas Review Berhasil Dialihkan',
          `Seluruh antrean review aktif dari ${transferTarget.fullname} dialihkan ke reviewer pengganti.`
        );
      }

      setTransferTarget(null);
      await load();
    } catch (e) {
      setError(e.message || 'Gagal mengalihkan tugas review.');
      showAlert.error('Gagal Mengalihkan Tugas', e.message);
    } finally {
      setBusy(false);
    }
  }

  // Handle Send Credential Email
  async function handleSendEmail(event) {
    event.preventDefault();
    if (!emailTarget) return;

    const password = event.currentTarget.password.value;
    if (password.length < 12) {
      showAlert.error('Kata Sandi Kurang Panjang', 'Kata sandi baru minimal 12 karakter.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');

    try {
      await api('/jobs/users', {
        method: 'POST',
        body: JSON.stringify({
          items: [
            {
              action: 'upsert',
              npk: emailTarget.employee_npk,
              fullname: emailTarget.fullname,
              email: emailTarget.email,
              role: emailTarget.role,
              status: emailTarget.status,
              password,
              sendEmail: true,
              label: `${emailTarget.fullname} (${emailTarget.employee_npk})`
            }
          ]
        })
      });

      showAlert.success(
        'Pengiriman Email Masuk Antrean',
        `Kredensial akun untuk ${emailTarget.fullname} akan dikirim ke ${emailTarget.email}.`
      );
      setEmailTarget(null);
      await load();
    } catch (e) {
      setError(e.message || 'Gagal mengirim email kredensial.');
      showAlert.error('Gagal Mengirim Email', e.message);
    } finally {
      setBusy(false);
    }
  }

  // Handle Bulk Delete
  async function handleBulkDelete() {
    if (!selectedEligibleUsers.length) return;
    const confirmed = await showAlert.confirm({
      title: `Hapus ${selectedEligibleUsers.length} Akun Terpilih?`,
      text: 'Akun terpilih akan dihapus melalui antrean latar belakang. Akun dengan riwayat akan tetap aman.',
      confirmText: `Hapus ${selectedEligibleUsers.length} Akun`,
      cancelText: 'Batal',
      icon: 'warning'
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');

    try {
      await api('/jobs/users', {
        method: 'POST',
        body: JSON.stringify({
          items: selectedEligibleUsers.map((u) => ({
            action: 'delete',
            npk: u.employee_npk,
            fullname: u.fullname,
            email: u.email,
            role: u.role,
            label: `${u.fullname} (${u.employee_npk})`
          }))
        })
      });
      showAlert.success(
        'Antrean Hapus Dibuat',
        `${selectedEligibleUsers.length} akun dijadwalkan untuk dihapus secara berurutan.`
      );
      setSelectedUsers(new Set());
      await load();
    } catch (e) {
      setError(e.message || 'Gagal memproses antrean hapus.');
      showAlert.error('Gagal Memproses Antrean', e.message);
    } finally {
      setBusy(false);
    }
  }

  // Handle Export CSV
  function handleExportCsv() {
    const rows = [
      ['NPK', 'Nama Lengkap', 'Email', 'Role', 'Status', 'Departemen', 'Jabatan', 'Telepon', 'Tugas Review Aktif'],
      ...filteredUsers.map((u) => [
        u.employee_npk || '',
        u.fullname || '',
        u.email || '',
        u.role || '',
        u.status || '',
        u.department || '',
        u.position || '',
        u.phone_number || '',
        u.role === 'reviewer' ? u.active_reviews || 0 : ''
      ])
    ];
    downloadCsv(`pengguna-denso-lms-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }

  const columns = [
    {
      key: 'select',
      className: 'w-10 !px-3',
      label: (
        <input
          type="checkbox"
          aria-label="Pilih semua pengguna aktif pada hasil filter"
          disabled={!eligibleUsers.length || busy}
          checked={allEligibleSelected}
          onChange={toggleAllEligibleUsers}
          className="h-4 w-4 rounded border-outline accent-primary"
        />
      )
    },
    { key: 'user', label: 'Pengguna / Reviewer', className: 'min-w-[175px] !px-3' },
    { key: 'role', label: 'Peran & Unit', className: 'min-w-[130px] !px-2.5' },
    { key: 'contact', label: 'Kontak', className: 'min-w-[160px] !px-2.5' },
    { key: 'status', label: 'Status', align: 'center', className: 'w-24 !px-2.5 whitespace-nowrap' },
    { key: 'reviews', label: 'Review', align: 'center', className: 'w-24 !px-2.5 whitespace-nowrap' },
    { key: 'actions', label: 'Aksi', align: 'right', className: 'w-[168px] !px-3 whitespace-nowrap' }
  ];

  return (
    <div className="w-full max-w-none min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Administrasi & Manajemen"
        title="Kelola Pengguna"
        description="Akun Student, Teacher, Admin, dan Reviewer."
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              icon={<Download className="h-4 w-4" />}
              onClick={handleExportCsv}
              disabled={loading || !users.length}
            >
              Export CSV
            </Button>
            {canManageUsers && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full sm:w-auto"
                  icon={<Building2 className="h-4 w-4" />}
                  onClick={() => setOrgUnitsOpen(true)}
                >
                  Departemen &amp; Jabatan
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  className="w-full sm:w-auto"
                  icon={<UserPlus className="h-4 w-4" />}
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
                  icon={<ShieldCheck className="h-4 w-4" />}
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

      {/* 4 StatCards with Reviewer page visual style */}
      <section aria-label="Ringkasan Pengguna" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Total Pengguna"
          to="/users#users-list"
          value={summary.total}
          icon={<Users className="h-5 w-5" />}
          tone="primary"
          subtext="Seluruh akun terdaftar di portal"
          loading={loading}
        />
        <StatCard
          label="Reviewer (HRD)"
          to="/users?role=reviewer#users-list"
          value={summary.reviewers}
          icon={<ShieldCheck className="h-5 w-5" />}
          tone="tertiary"
          subtext="Akses persetujuan materi"
          loading={loading}
        />
        <StatCard
          label="Student & Teacher"
          to="/users?role=student#users-list"
          value={summary.students + summary.teachers}
          icon={<GraduationCap className="h-5 w-5" />}
          tone="secondary"
          subtext={`${summary.students} student · ${summary.teachers} teacher`}
          loading={loading}
        />
        <StatCard
          label="Akun Non-aktif"
          to="/users?status=inactive#users-list"
          value={summary.inactive}
          icon={<UserX className="h-5 w-5" />}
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
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          {notice}
        </div>
      )}

      {/* Card Table Container matching Reviewer layout */}
      <Card
        id="users-list"
        className="scroll-mt-20"
        title="Daftar Akun Pengguna & Reviewer"
        subtitle="Data identitas, peran, status, dan penugasan seluruh akun portal."
        noPadding
        action={
          <span className="inline-flex items-center rounded-full border border-outline/40 bg-surface-low px-3 py-1 text-xs font-semibold tabular-nums text-secondary dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
            {filteredUsers.length} dari {users.length} akun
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
          {/* Quick Role Tabs */}
          <div className="flex w-full items-center gap-2 overflow-x-auto border-b border-outline/30 pb-3 hide-scrollbar sm:flex-wrap sm:overflow-visible dark:border-slate-800">
            {[
              { id: 'all', label: 'Semua Peran', count: summary.total },
              { id: 'reviewer', label: 'Reviewer (HRD)', count: summary.reviewers },
              { id: 'student', label: 'Student', count: summary.students },
              { id: 'teacher', label: 'Teacher', count: summary.teachers },
              { id: 'admin', label: 'Admin', count: summary.admins }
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
                      : 'bg-transparent border border-outline/40 text-on-surface hover:border-outline dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600'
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
              { value: 'inactive', label: 'Hanya Non-aktif' }
            ]}
          />

          {selectedEligibleUsers.length > 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/90 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/70 dark:bg-red-950/35">
              <p className="text-sm font-medium text-red-900 dark:text-red-200">
                {selectedEligibleUsers.length} akun dipilih untuk diproses dalam antrean hapus.
              </p>
              <Button
                type="button"
                variant="danger"
                size="sm"
                icon={<Trash2 className="h-4 w-4" />}
                disabled={busy}
                onClick={handleBulkDelete}
                className="w-full sm:w-auto"
              >
                Hapus Terpilih ({selectedEligibleUsers.length})
              </Button>
            </div>
          )}
        </div>

        <DataTable
          columns={columns}
          data={page.pagedItems}
          loading={loading || page.listLoading}
          emptyText="Tidak ada data akun pengguna yang cocok dengan kriteria filter."
        >
          {page.pagedItems.map((user) => {
            const isSelf = user.employee_npk === currentUser?.npk;
            const isReviewer = user.role === 'reviewer';
            const activeReviews = Number(user.active_reviews || 0);
            const hasActiveReviews = isReviewer && activeReviews > 0;
            const isSelected = selectedUsers.has(String(user.employee_npk));
            const canSelect = !isSelf && (!isReviewer || !hasActiveReviews);
            const style = ROLE_COLOR_STYLES[user.role] || ROLE_COLOR_STYLES.student;

            return (
              <tr
                key={user.employee_npk}
                className={`group transition hover:bg-surface-low/50 dark:hover:bg-slate-800/50 ${
                  isSelected ? 'bg-primary/5 dark:bg-red-950/20' : ''
                }`}
              >
                {/* Checkbox */}
                <td className="!px-3 py-3 align-middle">
                  <input
                    type="checkbox"
                    aria-label={`Pilih akun ${user.fullname}`}
                    disabled={!canSelect || busy}
                    checked={isSelected}
                    onChange={() => toggleSelectUser(user.employee_npk)}
                    className="h-4 w-4 rounded border-outline accent-primary"
                  />
                </td>

                {/* User / Reviewer info */}
                <td className="!px-3 py-3 align-middle max-w-[220px]">
                  <button
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setViewingUser(user)}
                    className="flex w-full cursor-pointer appearance-none items-center gap-2.5 border-0 bg-transparent p-0 text-left group-hover:opacity-90"
                  >
                    <UserAvatar
                      name={user.fullname}
                      avatarPath={user.avatar_path}
                      fallbackClass={style.avatarBg}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-on-surface hover:text-primary transition truncate">
                          {user.fullname}
                        </span>
                        {isSelf && (
                          <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                            Anda
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-muted truncate">
                        {user.employee_npk}
                      </p>
                    </div>
                  </button>
                </td>

                {/* Peran & Departemen */}
                <td className="!px-2.5 py-3 align-middle max-w-[165px]">
                  <div className="space-y-1">
                    <StatusBadge status={user.role} />
                    <div className="truncate text-xs text-muted" title={`${user.department || (user.role === 'student' ? 'Student' : 'Umum')}${user.position ? ` · ${user.position}` : ''}`}>
                      {user.department || (user.role === 'student' ? 'Student' : 'Umum')}
                      {user.position ? ` · ${user.position}` : ''}
                    </div>
                  </div>
                </td>

                {/* Kontak */}
                <td className="!px-2.5 py-3 align-middle max-w-[185px]">
                  <div className="space-y-0.5 text-xs">
                    <div className="text-on-surface font-medium truncate" title={user.email || ''}>
                      {user.email || '—'}
                    </div>
                    <div className="text-muted font-mono truncate">
                      {user.phone_number || '—'}
                      {user.plant ? (
                        <span className="ml-1.5 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {user.plant}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </td>

                {/* Status */}
                <td className="!px-2.5 py-3 align-middle text-center">
                  <StatusBadge status={user.status} dot />
                </td>

                {/* Tugas Review */}
                <td className="!px-2.5 py-3 align-middle text-center">
                  {isReviewer ? (
                    hasActiveReviews ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                        {user.total_reviews || 0}
                        <span className="text-[10px] font-normal">({activeReviews} aktif)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-surface-low px-2 py-0.5 text-xs font-semibold text-secondary dark:bg-slate-800 dark:text-slate-300">
                        {user.total_reviews || 0}
                      </span>
                    )
                  ) : (
                    <span className="text-xs text-muted">—</span>
                  )}
                </td>

                {/* Aksi */}
                <td className="!px-3 py-3 align-middle text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-1.5" data-dls-action-layout-ignore="true">
                    {/* Tombol Edit */}
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      icon={<Edit3 className="h-3.5 w-3.5" />}
                      disabled={busy}
                      title="Edit akun pengguna"
                      aria-label={`Edit ${user.fullname}`}
                      onClick={() => {
                        setEditTarget(user);
                        setEditRole(user.role);
                        setEditStatus(user.status);
                        setError('');
                        setNotice('');
                      }}
                    />

                    {/* Tombol Email / Aktifkan */}
                    {user.status === 'active' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        icon={<Mail className="h-3.5 w-3.5" />}
                        disabled={busy || !user.email}
                        title="Kirim kredensial / email ke pengguna"
                        aria-label={`Email ${user.fullname}`}
                        onClick={() => setEmailTarget(user)}
                      />
                    ) : (
                      <Button
                        type="button"
                        variant="primary"
                        size="xs"
                        icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        disabled={busy}
                        title="Aktifkan kembali akun"
                        aria-label={`Aktifkan ${user.fullname}`}
                        onClick={() => handleReactivate(user)}
                        className="!border-emerald-600 !bg-emerald-600 !text-white hover:!bg-emerald-700 dark:!border-emerald-500 dark:!bg-emerald-600 dark:hover:!bg-emerald-500"
                      />
                    )}

                    {/* Tombol Alihkan (Khusus Reviewer dengan Tugas Aktif) */}
                    {isReviewer && user.status === 'active' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="xs"
                        icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                        disabled={busy || !hasActiveReviews}
                        title={
                          hasActiveReviews
                            ? 'Alihkan seluruh tugas review aktif ke reviewer lain.'
                            : 'Tidak ada tugas review aktif untuk dialihkan.'
                        }
                        aria-label={`Alihkan tugas ${user.fullname}`}
                        onClick={() => {
                          setTransferTarget(user);
                          setError('');
                          setNotice('');
                        }}
                        className="!border-violet-600 !bg-violet-600 !text-white hover:!bg-violet-700 dark:!border-violet-500 dark:!bg-violet-600 dark:hover:!bg-violet-500"
                      />
                    )}

                    {/* Tombol Nonaktifkan */}
                    {user.status === 'active' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="xs"
                        icon={<UserX className="h-3.5 w-3.5" />}
                        disabled={busy || isSelf}
                        title={
                          isSelf
                            ? 'Anda tidak dapat menonaktifkan akun sendiri.'
                            : 'Nonaktifkan akses pengguna'
                        }
                        aria-label={`Nonaktifkan ${user.fullname}`}
                        onClick={() => handleDeactivate(user)}
                        className="!border-amber-600 !bg-amber-600 !text-white hover:!bg-amber-700 dark:!border-amber-500 dark:!bg-amber-600 dark:hover:!bg-amber-500"
                      />
                    )}

                    {/* Tombol Hapus */}
                    <Button
                      type="button"
                      variant="danger"
                      size="xs"
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                      disabled={busy || isSelf}
                      title={
                        isSelf
                          ? 'Anda tidak dapat menghapus akun sendiri.'
                          : 'Hapus akun pengguna'
                      }
                      aria-label={`Hapus ${user.fullname}`}
                      onClick={() => handleDelete(user)}
                      className="!border-red-600 !bg-red-600 !text-white hover:!bg-red-700 dark:!border-red-500 dark:!bg-red-600 dark:hover:!bg-red-500"
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </DataTable>
      </Card>

      {/* ============================================================== */}
      {/* MODAL 1: Tambah Pengguna Baru (Student, Teacher, Admin)        */}
      {/* ============================================================== */}
      <Modal
        isOpen={showCreateUserModal}
        onClose={() => !busy && setShowCreateUserModal(false)}
        title="Tambah Pengguna Baru"
        subtitle="Daftarkan akun pengguna baru untuk Student, Teacher, atau Admin."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateUser} data-persist-form="true" className="space-y-4">
          {/* Role Picker */}
          <div>
            <label className="block text-xs font-semibold text-secondary dark:text-slate-300 mb-2">
              Pilih Peran Pengguna *
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'student', label: 'Student', desc: 'Peserta Belajar', Icon: GraduationCap },
                { id: 'teacher', label: 'Teacher', desc: 'Instruktur / Guru', Icon: Presentation },
                { id: 'admin', label: 'Admin', desc: 'Pengelola Sistem', Icon: ShieldCheck }
              ].map((r) => {
                const active = createUserRole === r.id;
                const Icon = r.Icon;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setCreateUserRole(r.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition ${
                      active
                        ? 'border-primary bg-primary/10 text-primary dark:border-red-500 dark:bg-red-950/40 dark:text-red-300'
                        : 'border-outline/50 bg-surface-lowest text-secondary hover:border-outline dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="size-5" />
                    <span className="text-xs font-bold">{r.label}</span>
                    <span className="text-[10px] text-muted">{r.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                NPK *
              </span>
              <input
                name="npk"
                required
                maxLength="50"
                placeholder={createUserRole === 'student' ? 'Contoh: 2024001' : 'Contoh: T-202401'}
                className={FIELD_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Nama Lengkap *
              </span>
              <input
                name="fullname"
                required
                maxLength="150"
                placeholder="Contoh: Dimas Pratama"
                className={FIELD_CLASS}
              />
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Alamat Email *
              </span>
              <input
                type="email"
                name="email"
                required
                maxLength="254"
                placeholder="user@denso.co.id"
                className={FIELD_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Kata Sandi Awal *
              </span>
              <input
                type="password"
                name="password"
                required
                minLength="12"
                maxLength="200"
                placeholder="Minimal 12 karakter"
                className={FIELD_CLASS}
              />
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Departemen / Divisi
              </span>
              <select
                name="department"
                value={createUserDept}
                onChange={(e) => setCreateUserDept(e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="">— Pilih Departemen —</option>
                {departments.map((d) => (
                  <option key={d.department_id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Jabatan / Posisi
              </span>
              <select name="position" defaultValue="" className={FIELD_CLASS}>
                <option value="">— Pilih Jabatan / Posisi —</option>
                {getPositionsForDepartment(createUserDept).map((p) => (
                  <option key={p.position_id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-slate-300">
              Nomor Telepon / WhatsApp
            </span>
            <input
              name="phoneNumber"
              maxLength="30"
              placeholder="Contoh: 081234567890"
              className={FIELD_CLASS}
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Tempat Lahir
              </span>
              <input
                name="birthPlace"
                maxLength="120"
                placeholder="Contoh: Bekasi"
                className={FIELD_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Tanggal Lahir
              </span>
              <input
                type="date"
                name="birthDate"
                className={FIELD_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Penempatan Plant
              </span>
              <select name="plant" className={FIELD_CLASS} defaultValue="">
                <option value="">— Pilih Plant —</option>
                <option value="Bekasi">Bekasi</option>
                <option value="Fajar">Fajar</option>
                <option value="Sunter">Sunter</option>
              </select>
            </label>
          </div>

          <label className="flex items-center gap-2 pt-1 text-xs text-secondary dark:text-slate-300">
            <input
              type="checkbox"
              name="sendEmail"
              className="h-4 w-4 rounded border-outline accent-primary"
            />
            <span>Kirim data akun & kredensial ke email pengguna</span>
          </label>

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-slate-700/70">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setShowCreateUserModal(false)}
            >
              Batal
            </Button>
            <Button type="submit" loading={busy} disabled={busy}>
              {busy ? 'Menyimpan...' : 'Simpan Pengguna'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ============================================================== */}
      {/* MODAL 2: Tambah Reviewer Baru (HRD / Reviewer)                */}
      {/* ============================================================== */}
      <Modal
        isOpen={showCreateReviewerModal}
        onClose={() => !busy && setShowCreateReviewerModal(false)}
        title="Tambah Reviewer Baru"
        subtitle="Daftarkan akun reviewer (HRD / Pimpinan perusahaan yang meninjau materi)."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateReviewer} data-persist-form="true" className="space-y-4">
          <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3.5 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-200">
            <strong>Kewenangan Reviewer:</strong> Akun ini akan memiliki wewenang khusus untuk meninjau, menyetujui, atau meminta revisi materi pembelajaran sebelum diterbitkan ke seluruh student.
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                NPK Reviewer *
              </span>
              <input
                name="npk"
                required
                maxLength="50"
                placeholder="Contoh: DLS-REV-01"
                className={FIELD_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Nama Lengkap *
              </span>
              <input
                name="fullname"
                required
                maxLength="150"
                placeholder="Contoh: Budi Hartono, S.Psi"
                className={FIELD_CLASS}
              />
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Email Kerja (Perusahaan) *
              </span>
              <input
                type="email"
                name="email"
                required
                maxLength="254"
                placeholder="reviewer@denso.co.id"
                className={FIELD_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Kata Sandi Awal *
              </span>
              <input
                type="password"
                name="password"
                required
                minLength="12"
                maxLength="200"
                placeholder="Minimal 12 karakter"
                className={FIELD_CLASS}
              />
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Departemen / Divisi
              </span>
              <select
                name="department"
                value={createReviewerDept}
                onChange={(e) => setCreateReviewerDept(e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="">— Pilih Departemen —</option>
                {departments.map((d) => (
                  <option key={d.department_id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Jabatan / Posisi
              </span>
              <select name="position" defaultValue="" className={FIELD_CLASS}>
                <option value="">— Pilih Jabatan / Posisi —</option>
                {getPositionsForDepartment(createReviewerDept).map((p) => (
                  <option key={p.position_id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-secondary dark:text-slate-300">
              Nomor Telepon / WhatsApp
            </span>
            <input
              name="phoneNumber"
              maxLength="30"
              placeholder="Contoh: 081234567890"
              className={FIELD_CLASS}
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Tempat Lahir
              </span>
              <input
                name="birthPlace"
                maxLength="120"
                placeholder="Contoh: Bekasi"
                className={FIELD_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Tanggal Lahir
              </span>
              <input
                type="date"
                name="birthDate"
                className={FIELD_CLASS}
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Penempatan Plant
              </span>
              <select name="plant" className={FIELD_CLASS} defaultValue="">
                <option value="">— Pilih Plant —</option>
                <option value="Bekasi">Bekasi</option>
                <option value="Fajar">Fajar</option>
                <option value="Sunter">Sunter</option>
              </select>
            </label>
          </div>

          <label className="flex items-center gap-2 pt-1 text-xs text-secondary dark:text-slate-300">
            <input
              type="checkbox"
              name="sendEmail"
              className="h-4 w-4 rounded border-outline accent-primary"
            />
            <span>Kirim data akun & kredensial ke email reviewer</span>
          </label>

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-slate-700/70">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setShowCreateReviewerModal(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={busy}
              disabled={busy}
            >
              {busy ? 'Menyimpan...' : 'Simpan Akun Reviewer'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ============================================================== */}
      {/* MODAL 3: Edit Akun (Universal Pengguna / Reviewer)            */}
      {/* ============================================================== */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => !busy && !uploadingTargetAvatar && setEditTarget(null)}
        title={editTarget?.role === 'reviewer' ? 'Edit Akun Reviewer' : 'Edit Akun Pengguna'}
        subtitle={
          editTarget
            ? `Perbarui foto profil, identitas, peran, organisasi, dan kredensial ${editTarget.fullname} (${editTarget.employee_npk}).`
            : ''
        }
        maxWidth="2xl"
      >
        {editTarget && (
          <form key={editTarget.employee_npk} onSubmit={handleUpdate} data-no-persist="true" className="space-y-5">
            {/* Bagian 1: Foto Profil */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline/70 bg-surface-low/60 p-4 dark:border-slate-700/80 dark:bg-slate-800/40">
              <div className="flex items-center gap-3.5">
                <UserAvatar
                  name={editTarget.fullname}
                  avatarPath={editTarget.avatar_path}
                  sizeClass="size-14"
                  roundedClass="rounded-xl"
                  textClass="text-lg font-bold"
                  fallbackClass={ROLE_COLOR_STYLES[editTarget.role]?.avatarBg || 'bg-primary/10 text-primary'}
                />
                <div>
                  <p className="text-sm font-semibold text-on-surface">Foto Profil Pengguna</p>
                  <p className="text-xs text-muted">Format JPG, PNG, GIF, atau WebP.</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-white px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-slate-700 dark:bg-slate-900">
                  <Camera className="size-3.5 text-primary" />
                  <span>
                    {uploadingTargetAvatar
                      ? 'Mengunggah…'
                      : editTarget.avatar_path
                      ? 'Ganti Foto'
                      : 'Unggah Foto'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    disabled={uploadingTargetAvatar || busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) handleUploadTargetAvatar(file);
                    }}
                    className="sr-only"
                  />
                </label>
                {editTarget.avatar_path && (
                  <button
                    type="button"
                    disabled={uploadingTargetAvatar || busy}
                    onClick={handleRemoveTargetAvatar}
                    title="Hapus foto profil"
                    className="grid size-9 cursor-pointer place-items-center rounded-lg border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Bagian 2: Identitas & Hak Akses */}
            <div className="space-y-3.5 rounded-xl border border-outline/60 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <h4 className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">Identitas & Hak Akses</h4>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                    {isAdmin ? 'NPK *' : 'NPK (Tetap)'}
                  </span>
                  {isAdmin ? (
                    <>
                      <input
                        name="newNpk"
                        required
                        defaultValue={editTarget.employee_npk}
                        maxLength="50"
                        pattern={'[A-Za-z0-9._\\-]+'}
                        title="Hanya huruf, angka, titik, garis bawah, atau tanda hubung."
                        className={FIELD_CLASS}
                      />
                      <span className="mt-1 block text-[11px] text-muted">
                        Admin dapat mengubah NPK; riwayat &amp; data terkait otomatis tersinkron.
                      </span>
                    </>
                  ) : (
                    <input disabled value={editTarget.employee_npk} className={DISABLED_FIELD_CLASS} />
                  )}
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                    Nama Lengkap *
                  </span>
                  <input
                    name="fullname"
                    required
                    defaultValue={editTarget.fullname}
                    maxLength="150"
                    className={FIELD_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                    Alamat Email *
                  </span>
                  <input
                    type="email"
                    name="email"
                    required
                    defaultValue={editTarget.email}
                    maxLength="254"
                    className={FIELD_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                    Status Akun
                  </span>
                  <select
                    name="status"
                    value={editStatus}
                    disabled={editTarget.employee_npk === currentUser?.npk}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className={editTarget.employee_npk === currentUser?.npk ? DISABLED_FIELD_CLASS : FIELD_CLASS}
                  >
                    <option value="active">Aktif</option>
                    <option value="inactive">Non-aktif</option>
                  </select>
                </label>
              </div>

              {isAdmin && (
                <label className="block">
                  <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                    Peran Akun
                  </span>
                  <select
                    name="role"
                    value={editRole}
                    disabled={editTarget.employee_npk === currentUser?.npk}
                    onChange={(e) => setEditRole(e.target.value)}
                    className={editTarget.employee_npk === currentUser?.npk ? DISABLED_FIELD_CLASS : FIELD_CLASS}
                  >
                    <option value="student">Student</option>
                    <option value="teacher" disabled={currentUser?.role === 'teacher'}>Teacher</option>
                    <option value="reviewer">Reviewer (HRD)</option>
                    <option value="admin" disabled={currentUser?.role === 'teacher'}>Admin</option>
                  </select>
                  {editTarget.employee_npk === currentUser?.npk && (
                    <span className="mt-1 block text-[11px] text-muted">
                      Peran dan status akun yang sedang digunakan tidak dapat diubah sendiri.
                    </span>
                  )}
                </label>
              )}
            </div>

            {/* Warning if reviewer with active reviews is being set to inactive */}
            {editTarget.role === 'reviewer' && editStatus === 'inactive' && Number(editTarget.active_reviews) > 0 && (
              <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-800 dark:bg-amber-950/35">
                <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
                  Perhatian: Reviewer ini memiliki {editTarget.active_reviews} tugas review aktif.
                  Pilih reviewer pengganti untuk mentransfer seluruh tugas aktif sebelum dinonaktifkan: *
                </p>
                <SearchableSelect
                  name="targetReviewerNpk"
                  title="Pilih Reviewer Pengganti"
                  required
                  className={FIELD_CLASS}
                  placeholder="Cari reviewer pengganti yang aktif..."
                  options={activeReviewers
                    .filter((r) => r.employee_npk !== editTarget.employee_npk)
                    .map((r) => ({
                      value: r.employee_npk,
                      label: `${r.fullname} (${r.employee_npk}) — ${r.active_reviews || 0} tugas aktif`
                    }))}
                />
              </div>
            )}

            {/* Bagian 3: Informasi Organisasi & Kontak */}
            <div className="space-y-3.5 rounded-xl border border-outline/60 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <h4 className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">Informasi Organisasi & Kontak</h4>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                    Departemen / Divisi
                  </span>
                  <select
                    name="department"
                    defaultValue={editTarget.department || ''}
                    onChange={(e) => setEditDept(e.target.value)}
                    className={FIELD_CLASS}
                  >
                    <option value="">— Pilih Departemen —</option>
                    {editTarget.department && !departments.some((d) => d.name === editTarget.department) && (
                      <option value={editTarget.department}>{editTarget.department}</option>
                    )}
                    {departments.map((d) => (
                      <option key={d.department_id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                    Jabatan / Posisi
                  </span>
                  <select
                    name="position"
                    defaultValue={editTarget.position || ''}
                    className={FIELD_CLASS}
                  >
                    <option value="">— Pilih Jabatan / Posisi —</option>
                    {editTarget.position && !getPositionsForDepartment(editDept || editTarget.department || '').some((p) => p.name === editTarget.position) && (
                      <option value={editTarget.position}>{editTarget.position}</option>
                    )}
                    {getPositionsForDepartment(editDept || editTarget.department || '').map((p) => (
                      <option key={p.position_id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                  Nomor Telepon / WhatsApp
                </span>
                <input
                  name="phoneNumber"
                  defaultValue={editTarget.phone_number || ''}
                  maxLength="30"
                  placeholder="Contoh: 0812-8400-0001"
                  className={FIELD_CLASS}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                    Tempat Lahir
                  </span>
                  <input
                    name="birthPlace"
                    defaultValue={editTarget.birth_place || ''}
                    maxLength="120"
                    placeholder="Contoh: Bekasi"
                    className={FIELD_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                    Tanggal Lahir
                  </span>
                  <input
                    type="date"
                    name="birthDate"
                    defaultValue={editTarget.birth_date ? String(editTarget.birth_date).slice(0, 10) : ''}
                    className={FIELD_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                    Penempatan Plant
                  </span>
                  <select name="plant" defaultValue={editTarget.plant || ''} className={FIELD_CLASS}>
                    <option value="">— Pilih Plant —</option>
                    <option value="Bekasi">Bekasi</option>
                    <option value="Fajar">Fajar</option>
                    <option value="Sunter">Sunter</option>
                  </select>
                </label>
              </div>
            </div>

            {/* Bagian 4: Keamanan & Kredensial */}
            <div className="space-y-3 rounded-xl border border-outline/60 bg-surface-low/60 p-4 dark:border-slate-700/70 dark:bg-slate-800/40">
              <h4 className="text-xs font-semibold uppercase tracking-[0.05em] text-muted">Keamanan & Kredensial</h4>
              <label className="block">
                <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                  Ganti Kata Sandi (Opsional)
                </span>
                <input
                  type="password"
                  name="password"
                  minLength="12"
                  maxLength="200"
                  placeholder="Kosongkan jika tidak ingin mengubah kata sandi"
                  className={FIELD_CLASS}
                />
              </label>
              <p className="text-[11px] text-muted">
                Minimal 12 karakter jika ingin mengganti kata sandi.
              </p>
              {isAdmin && (
                <label className="flex items-center gap-2 pt-1 text-xs font-medium text-on-surface">
                  <input
                    type="checkbox"
                    name="sendEmail"
                    disabled={editStatus !== 'active'}
                    className="size-4 rounded border-outline text-primary focus:ring-primary"
                  />
                  <span>Kirim email pemberitahuan kredensial akun setelah disimpan</span>
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-slate-700/70">
              <Button
                type="button"
                variant="outline"
                disabled={busy || uploadingTargetAvatar}
                onClick={() => setEditTarget(null)}
              >
                Batal
              </Button>
              <Button type="submit" loading={busy} disabled={busy || uploadingTargetAvatar}>
                {busy ? 'Menyimpan...' : 'Perbarui Akun'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ============================================================== */}
      {/* MODAL 4: Kirim Kredensial Email                                */}
      {/* ============================================================== */}
      <Modal
        isOpen={Boolean(emailTarget)}
        onClose={() => !busy && setEmailTarget(null)}
        title="Kirim Data Akun & Kredensial"
        subtitle={emailTarget ? `${emailTarget.fullname} · NPK: ${emailTarget.employee_npk}` : ''}
        maxWidth="md"
      >
        {emailTarget && (
          <form key={emailTarget.employee_npk} onSubmit={handleSendEmail} className="space-y-4">
            <p className="rounded-xl border border-outline/60 bg-surface-low/70 p-4 text-sm leading-6 text-secondary dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
              Email dikirim ke <strong className="text-on-surface">{emailTarget.email}</strong> beserta NPK dan kata sandi baru yang dapat langsung digunakan untuk login.
            </p>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Kata sandi baru *
              </span>
              <input
                required
                type="password"
                name="password"
                minLength="12"
                maxLength="200"
                autoComplete="new-password"
                placeholder="Minimal 12 karakter"
                className={FIELD_CLASS}
              />
            </label>
            <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-slate-700/70">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setEmailTarget(null)}
              >
                Batal
              </Button>
              <Button type="submit" loading={busy} disabled={busy}>
                {busy ? 'Memproses...' : 'Ganti & Kirim Email'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ============================================================== */}
      {/* MODAL 5: Alihkan Tugas Review (Reviewer Only)                  */}
      {/* ============================================================== */}
      <Modal
        isOpen={Boolean(transferTarget)}
        onClose={() => !busy && setTransferTarget(null)}
        title={
          transferTarget?.pendingAction === 'deactivate'
            ? 'Alihkan Tugas & Nonaktifkan Reviewer'
            : transferTarget?.pendingAction === 'delete'
            ? 'Alihkan Tugas & Hapus Reviewer'
            : 'Alihkan Tugas Review'
        }
        subtitle={
          transferTarget
            ? `${transferTarget.fullname} memiliki ${transferTarget.active_reviews || 0} tugas review aktif.`
            : ''
        }
        maxWidth="md"
      >
        {transferTarget && (
          <form key={transferTarget.employee_npk} onSubmit={handleTransferReviewTasks} className="space-y-4">
            <p className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm leading-6 text-amber-900 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-200">
              {transferTarget.pendingAction
                ? `Reviewer ini memiliki ${transferTarget.active_reviews || 0} tugas review aktif. Seluruh tugas aktif akan dialihkan ke reviewer pengganti sebelum akun ${transferTarget.pendingAction === 'delete' ? 'dihapus / dinonaktifkan' : 'dinonaktifkan'}.`
                : 'Seluruh materi yang masih menunggu peninjauan akan dipindahkan ke reviewer tujuan yang dipilih di bawah ini.'}
            </p>
            <label className="block">
              <span className="text-xs font-semibold text-secondary dark:text-slate-300">
                Reviewer Tujuan / Pengganti *
              </span>
              <SearchableSelect
                name="targetReviewerNpk"
                title="Pilih Reviewer Tujuan"
                required
                className={FIELD_CLASS}
                placeholder="Cari nama atau NPK reviewer..."
                options={activeReviewers
                  .filter((r) => r.employee_npk !== transferTarget.employee_npk)
                  .map((r) => ({
                    value: r.employee_npk,
                    label: `${r.fullname} (${r.employee_npk}) — ${r.active_reviews || 0} tugas aktif`
                  }))}
              />
            </label>
            <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-slate-700/70">
              <Button type="button" variant="outline" disabled={busy} onClick={() => setTransferTarget(null)}>
                Batal
              </Button>
              <Button type="submit" loading={busy} disabled={busy} icon={<ArrowRightLeft className="h-4 w-4" />}>
                {busy
                  ? 'Memproses...'
                  : transferTarget.pendingAction === 'deactivate'
                  ? 'Alihkan & Nonaktifkan'
                  : transferTarget.pendingAction === 'delete'
                  ? 'Alihkan & Hapus'
                  : 'Alihkan Tugas'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ============================================================== */}
      {/* MODAL 6: Detail Pengguna / Reviewer                            */}
      {/* ============================================================== */}
      <Modal
        isOpen={Boolean(viewingUser)}
        onClose={() => setViewingUser(null)}
        title="Detail Akun Pengguna"
        subtitle="Informasi lengkap profil, riwayat pembelajaran/tugas, dan aktivitas akun."
        maxWidth="4xl"
      >
        {viewingUser && (() => {
          const detailUser = userDetailData?.user || viewingUser;
          const stats = userDetailData?.stats || {};
          const relatedCourses = userDetailData?.courses || [];
          const recentActivities = userDetailData?.activities || [];
          const isStu = detailUser.role === 'student';

          return (
            <div className="space-y-5">
              {/* Header Profil */}
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-outline/60 bg-surface-low/40 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <UserAvatar
                  name={detailUser.fullname}
                  avatarPath={detailUser.avatar_path}
                  sizeClass="size-16"
                  roundedClass="rounded-xl"
                  textClass="text-xl font-bold"
                  fallbackClass={ROLE_COLOR_STYLES[detailUser.role]?.avatarBg || 'bg-primary/10 text-primary'}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-bold text-on-surface">{detailUser.fullname}</h3>
                    <StatusBadge status={detailUser.status} dot />
                    {userDetailData?.user && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          detailUser.profileComplete
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {detailUser.profileComplete ? 'Profil Lengkap' : 'Profil Belum Lengkap'}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-xs text-muted">NPK: {detailUser.employee_npk}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusBadge status={detailUser.role} />
                    <span className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-on-surface ring-1 ring-outline/40 dark:bg-slate-900 dark:text-slate-300">
                      {detailUser.department || (isStu ? 'Student' : 'Umum')}
                    </span>
                    {detailUser.position && (
                      <span className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-on-surface ring-1 ring-outline/40 dark:bg-slate-900 dark:text-slate-300">
                        {detailUser.position}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Informasi Kontak & Tanggal */}
              <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-slate-800 dark:bg-slate-900 sm:col-span-2">
                  <span className="block text-muted">Alamat Email</span>
                  <span className="mt-0.5 block break-words font-semibold text-on-surface">
                    {detailUser.email || '—'}
                  </span>
                </div>
                <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-slate-800 dark:bg-slate-900">
                  <span className="block text-muted">Nomor Telepon</span>
                  <span className="mt-0.5 block font-semibold text-on-surface">
                    {detailUser.phone_number || '—'}
                  </span>
                </div>
                <div className="rounded-lg border border-outline/50 bg-surface-lowest p-3 dark:border-slate-800 dark:bg-slate-900">
                  <span className="block text-muted">Terdaftar Pada</span>
                  <span className="mt-0.5 block font-semibold text-on-surface">
                    {detailUser.created_at
                      ? new Date(detailUser.created_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })
                      : '—'}
                  </span>
                </div>
              </div>

              {/* Ringkasan Statistik Role-Aware */}
              {loadingUserDetail ? (
                <div className="rounded-xl border border-dashed border-outline/60 p-6 text-center text-xs text-muted">
                  Memuat statistik pembelajaran dan aktivitas pengguna…
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {isStu ? (
                      <>
                        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="text-[11px] text-muted">Course Diikuti</span>
                          <p className="mt-1 text-lg font-bold text-on-surface">{stats.totalCourses ?? 0}</p>
                        </div>
                        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="text-[11px] text-muted">Course Selesai</span>
                          <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                            {stats.completedCourses ?? 0}
                          </p>
                        </div>
                        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="text-[11px] text-muted">Rata-rata Progres</span>
                          <p className="mt-1 text-lg font-bold text-primary">{stats.avgProgress ?? 0}%</p>
                        </div>
                        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="text-[11px] text-muted">Rata-rata Nilai</span>
                          <p className="mt-1 text-lg font-bold text-on-surface">
                            {stats.avgScore !== null && stats.avgScore !== undefined ? stats.avgScore : '—'}
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="text-[11px] text-muted">
                            {detailUser.role === 'reviewer' ? 'Course Ditinjau' : 'Course Terkait'}
                          </span>
                          <p className="mt-1 text-lg font-bold text-on-surface">{stats.totalCourses ?? 0}</p>
                        </div>
                        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="text-[11px] text-muted">Sudah Terbit</span>
                          <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                            {stats.publishedCourses ?? 0}
                          </p>
                        </div>
                        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="text-[11px] text-muted">Menunggu Review</span>
                          <p className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400">
                            {stats.pendingCourses ?? 0}
                          </p>
                        </div>
                        <div className="rounded-xl border border-outline/50 bg-surface-low/40 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="text-[11px] text-muted">Log Aktivitas</span>
                          <p className="mt-1 text-lg font-bold text-on-surface">{recentActivities.length}</p>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Daftar Course & Riwayat Aktivitas */}
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="rounded-xl border border-outline/50 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                      <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">
                        {isStu ? `Daftar Course (${relatedCourses.length})` : `Course Terkait (${relatedCourses.length})`}
                      </h4>
                      {relatedCourses.length ? (
                        <div className="max-h-52 space-y-2.5 overflow-y-auto pr-1">
                          {relatedCourses.map((c) => (
                            <div
                              key={c.course_code}
                              className="rounded-lg border border-outline/40 bg-surface-low/40 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="font-mono text-[10px] font-bold text-primary">{c.course_code}</span>
                                  <p className="truncate font-semibold text-on-surface">{c.title}</p>
                                </div>
                                {isStu ? (
                                  <span className="shrink-0 font-bold text-on-surface">{Number(c.progress || 0)}%</span>
                                ) : (
                                  <StatusBadge
                                    status={c.review_status === 'published' ? 'published' : 'pending_review'}
                                    label={getCourseReviewLabel(c.review_status)}
                                  />
                                )}
                              </div>
                              {isStu && (
                                <div className="mt-1.5 flex items-center gap-2">
                                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                    <div
                                      className="h-full rounded-full bg-primary"
                                      style={{ width: `${Math.min(100, Number(c.progress || 0))}%` }}
                                    />
                                  </div>
                                  {c.score !== null && c.score !== undefined && (
                                    <span className="text-[10px] font-semibold text-muted">Nilai: {c.score}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="py-6 text-center text-xs text-muted">Belum ada data course terkait.</p>
                      )}
                    </div>

                    <div className="rounded-xl border border-outline/50 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                      <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">
                        Aktivitas Terakhir ({recentActivities.length})
                      </h4>
                      {recentActivities.length ? (
                        <div className="max-h-52 space-y-2.5 overflow-y-auto pr-1">
                          {recentActivities.map((act) => (
                            <div
                              key={act.activity_id}
                              className="rounded-lg border border-outline/40 bg-surface-low/40 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-primary">
                                  {formatActivityType(act.activity_type)}
                                </span>
                                <span className="text-[10px] text-muted">
                                  {act.created_at
                                    ? new Date(act.created_at).toLocaleDateString('id-ID', { dateStyle: 'short' })
                                    : ''}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-on-surface">{act.description}</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="py-6 text-center text-xs text-muted">Belum ada riwayat aktivitas tercatat.</p>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Footer Aksi Cepat */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline/40 pt-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  {canManageUsers && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={<Pencil className="size-3.5" />}
                      onClick={() => {
                        const u = detailUser;
                        setViewingUser(null);
                        setEditTarget(u);
                        setEditRole(u.role);
                        setEditStatus(u.status);
                      }}
                    >
                      Edit Akun
                    </Button>
                  )}
                  {isAdmin && detailUser.status === 'active' && detailUser.email && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={<Mail className="size-3.5" />}
                      onClick={() => {
                        const u = detailUser;
                        setViewingUser(null);
                        setEmailTarget(u);
                      }}
                    >
                      Kirim Email
                    </Button>
                  )}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setViewingUser(null)}
                >
                  Tutup
                </Button>
              </div>
            </div>
          );
        })()}
      </Modal>
      <OrgUnitsModal
        isOpen={orgUnitsOpen}
        onClose={() => setOrgUnitsOpen(false)}
        onChanged={refreshOrgUnits}
      />
    </div>
  );
}
