import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronsUpDown,
  Download,
  FileCheck2,
  GraduationCap,
  Mail,
  Plus,
  Presentation,
  RotateCcw,
  ShieldCheck,
  Upload,
  UserPlus,
} from 'lucide-react';
import { Link, Navigate, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../../api/client';
import { hasPermission } from '../../utils/access-control';
import { useOrgUnits } from '../../utils/org-units';
import { downloadUserImportTemplate, parseUserImportFile } from './utils/user-import-template';
import usePersistentDraft from '../../hooks/usePersistentDraft';
import BatchItemCard from '../../components/BatchItemCard';
import Button from '../../components/Button';
import Card from '../../components/Card';
import PageHeader from '../../components/PageHeader';
import showAlert from '../../utils/alert';

const FIELD_CLASS =
  'h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

const ROLE_OPTIONS = [
  {
    value: 'student',
    label: 'Student',
    description: 'Mengikuti kursus dan mengerjakan kuis.',
    Icon: GraduationCap,
    color: 'blue',
  },
  {
    value: 'teacher',
    label: 'Teacher',
    description: 'Mengelola kursus dan materi pembelajaran.',
    Icon: Presentation,
    color: 'emerald',
  },
  {
    value: 'admin',
    label: 'Admin',
    description: 'Mengelola pengguna dan pengaturan sistem.',
    Icon: ShieldCheck,
    color: 'red',
  },
  {
    value: 'reviewer',
    label: 'Reviewer',
    description: 'Meninjau materi sebelum diterbitkan.',
    Icon: FileCheck2,
    color: 'purple',
  },
];

const ROLE_COLOR = {
  blue: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-300',
  emerald:
    'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  red: 'border-red-300 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-950/40 dark:text-red-300',
  purple:
    'border-purple-300 bg-purple-50 text-purple-700 dark:border-purple-700 dark:bg-purple-950/40 dark:text-purple-300',
};

const CREATE_USER_DRAFT_KEY = 'dls_draft_create_user_v1';
const VALID_ROLES = new Set(['student', 'teacher', 'admin', 'reviewer']);

function makeUserKey() {
  return `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeUserDraftItem(overrides = {}) {
  return {
    _key: overrides._key || makeUserKey(),
    npk: '',
    fullname: '',
    email: '',
    password: '',
    selectedRole: 'student',
    department: '',
    position: '',
    plant: '',
    phoneNumber: '',
    birthPlace: '',
    birthDate: '',
    sendEmail: false,
    ...overrides,
  };
}

function createInitialUsersBatch() {
  return { users: [makeUserDraftItem()] };
}

function extractUserDraftList(raw) {
  if (Array.isArray(raw?.users) && raw.users.length) {
    return raw.users.map((u) => (u?._key ? u : makeUserDraftItem(u)));
  }
  if (raw && typeof raw === 'object' && ('npk' in raw || 'fullname' in raw || 'email' in raw)) {
    return [makeUserDraftItem(raw)];
  }
  return [makeUserDraftItem()];
}

function isSimpleEmail(value) {
  const s = String(value || '').trim();
  if (s.length < 3 || s.length > 254 || /\s/.test(s)) return false;
  const at = s.indexOf('@');
  if (at <= 0 || s.includes('@', at + 1)) return false;
  const dot = s.indexOf('.', at + 2);
  return dot > at + 1 && !s.endsWith('.');
}

function getUserCardIssue(item) {
  const issues = [];
  if (!String(item.npk || '').trim()) issues.push('NPK wajib');
  if (!String(item.fullname || '').trim()) issues.push('Nama wajib');
  if (!isSimpleEmail(item.email)) issues.push('Email tidak valid');
  if (String(item.password || '').length < 12) issues.push('Kata sandi min. 12 karakter');
  if (!VALID_ROLES.has(item.selectedRole)) issues.push('Peran tidak valid');
  return issues.join(' · ');
}

// Admin-only multi-user builder supporting "+ Tambah Pengguna Lagi?", Excel/CSV import into editable cards, and queue submission.
export default function CreateUserPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  const { departments, positions, plants } = useOrgUnits();
  const canManageUsers = hasPermission(user, 'users.manage');
  const [rawDraft, setRawDraft, clearDraft, hasSavedDraft] = usePersistentDraft(
    CREATE_USER_DRAFT_KEY,
    createInitialUsersBatch
  );
  const [collapsedKeys, setCollapsedKeys] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [importRows, setImportRows] = useState([]);
  const [importName, setImportName] = useState('');

  const userList = useMemo(() => extractUserDraftList(rawDraft), [rawDraft]);
  const isMulti = userList.length > 1;

  if (!canManageUsers || user?.role !== 'admin') {
    return <Navigate to="/users" replace />;
  }

  function updateUserItem(key, patch) {
    setRawDraft((prev) => ({
      users: extractUserDraftList(prev).map((item) =>
        item._key === key ? { ...item, ...patch, _key: item._key } : item
      ),
    }));
  }

  function toggleExpandUser(key) {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function addAnotherUserForm() {
    const newItem = makeUserDraftItem();
    setCollapsedKeys(new Set(userList.map((u) => u._key)));
    setRawDraft((prev) => ({ users: [...extractUserDraftList(prev), newItem] }));
    setTimeout(() => {
      document
        .getElementById(`user-draft-card-${newItem._key}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  function duplicateUserForm(key) {
    const source = userList.find((u) => u._key === key);
    if (!source) return;
    const cloned = makeUserDraftItem({ ...source, _key: makeUserKey(), npk: '', email: '' });
    setCollapsedKeys(new Set(userList.map((u) => u._key)));
    setRawDraft((prev) => ({ users: [...extractUserDraftList(prev), cloned] }));
    setTimeout(() => {
      document.getElementById(`user-draft-card-${cloned._key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  function removeUserForm(key) {
    if (userList.length <= 1) return;
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
    setRawDraft((prev) => ({ users: extractUserDraftList(prev).filter((u) => u._key !== key) }));
  }

  function loadImportIntoCards(mode = 'append') {
    if (!importRows.length) return;
    const incoming = importRows.map((row) =>
      makeUserDraftItem({
        npk: String(row.npk || ''),
        fullname: String(row.fullname || ''),
        email: String(row.email || ''),
        password: String(row.password || ''),
        selectedRole: VALID_ROLES.has(row.role) ? row.role : 'student',
        department: String(row.department || ''),
        position: String(row.position || ''),
        plant: String(row.plant || ''),
        phoneNumber: String(row.phoneNumber || ''),
        birthPlace: String(row.birthPlace || ''),
        birthDate: String(row.birthDate || ''),
        sendEmail: Boolean(row.sendEmail),
      })
    );
    if (mode === 'append') {
      const existing = extractUserDraftList(rawDraft);
      const hasTypedFirst =
        existing.length > 1 || Boolean(existing[0]?.npk || existing[0]?.fullname || existing[0]?.email);
      const merged = hasTypedFirst ? [...existing, ...incoming] : incoming;
      setCollapsedKeys(new Set(merged.slice(1).map((u) => u._key)));
      setRawDraft({ users: merged });
    } else {
      setCollapsedKeys(new Set(incoming.slice(1).map((u) => u._key)));
      setRawDraft({ users: incoming });
    }
    setImportRows([]);
    setImportName('');
  }

  async function submitUsersForm(event) {
    event.preventDefault();
    const first = userList[0];

    // Single-user flow preserves direct POST /users when email sending is disabled.
    if (userList.length === 1) {
      const fd = new FormData(event.currentTarget);
      const readStr = (key, fallback = '') => {
        const val = fd.get(key);
        return typeof val === 'string' ? val : fallback;
      };
      const values = {
        npk: readStr('npk', first.npk),
        fullname: readStr('fullname', first.fullname),
        email: readStr('email', first.email),
        password: readStr('password', first.password),
        role: first.selectedRole,
        department: first.department || undefined,
        position: first.position || undefined,
        plant: first.plant || undefined,
        phoneNumber: first.phoneNumber || undefined,
        birthPlace: first.birthPlace || undefined,
        birthDate: first.birthDate || undefined,
        sendEmail: first.sendEmail,
      };
      setBusy(true);
      setError('');
      try {
        if (values.sendEmail) {
          await api('/jobs/users', {
            method: 'POST',
            body: JSON.stringify({
              items: [{ ...values, action: 'upsert', status: 'active', label: `${values.fullname} (${values.npk})` }],
            }),
          });
          void showAlert.success(
            'Pembuatan Akun Masuk Antrean',
            `Akun ${values.npk} akan dibuat dan kredensial dikirim ke ${values.email}.`
          );
        } else {
          await api('/users', { method: 'POST', body: JSON.stringify(values) });
          void showAlert.success('Pengguna Berhasil Ditambahkan', `Akun untuk ${values.fullname} berhasil dibuat.`);
        }
        clearDraft();
        void navigate('/users#users-list');
      } catch (e) {
        setError(e.message || 'Terjadi kesalahan saat membuat pengguna.');
        void showAlert.error('Gagal Menambahkan Pengguna', e.message || 'Silakan coba lagi.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // Batch multi-user submission routes through /jobs/users for real-time progress monitoring.
    const invalidIndex = userList.findIndex((item) => Boolean(getUserCardIssue(item)));
    if (invalidIndex >= 0) {
      const target = userList[invalidIndex];
      const reason = getUserCardIssue(target);
      setCollapsedKeys((prev) => {
        const next = new Set(prev);
        next.delete(target._key);
        return next;
      });
      setError(`Pengguna #${invalidIndex + 1} belum lengkap: ${reason}.`);
      void showAlert.warning(`Periksa Pengguna #${invalidIndex + 1}`, reason);
      return;
    }

    setBusy(true);
    setError('');
    try {
      const result = await api('/jobs/users', {
        method: 'POST',
        body: JSON.stringify({
          items: userList.map(({ _key, selectedRole, ...rest }) => ({
            ...rest,
            role: selectedRole,
            action: 'upsert',
            status: 'active',
            label: `${rest.fullname} (${rest.npk})`,
          })),
        }),
      });
      void showAlert.success(
        'Pembuatan Akun Masuk Antrean',
        `Antrean #${result?.jobId || '-'} memproses ${userList.length} akun secara real-time.`
      );
      clearDraft();
      setCollapsedKeys(new Set());
      void navigate('/users#users-list');
    } catch (e) {
      setError(e.message || 'Terjadi kesalahan saat memproses antrean pengguna.');
      void showAlert.error('Gagal Menambahkan Pengguna', e.message || 'Silakan coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  async function readImportFile(file) {
    setError('');
    setImportRows([]);
    setImportName(file?.name || '');
    if (!file) return;
    try {
      const rows = await parseUserImportFile(file, {
        departments,
        positions,
        plants,
        allowedRoles: ['student', 'teacher', 'admin', 'reviewer'],
      });
      setImportRows(rows);
    } catch (e) {
      setError(e.message || 'File CSV tidak dapat dibaca.');
    }
  }

  async function importUsers() {
    const validRows = importRows.filter((row) => !row.issue);
    if (!validRows.length) return;
    setBusy(true);
    setError('');
    try {
      const result = await api('/jobs/users', {
        method: 'POST',
        body: JSON.stringify({
          items: validRows.map(({ line: _line, issue: _issue, ...values }) => ({
            ...values,
            action: 'upsert',
            status: 'active',
            label: `${values.fullname} (${values.npk})`,
          })),
        }),
      });
      const skippedCount = importRows.length - validRows.length;
      const skippedNote = skippedCount > 0 ? `; ${skippedCount} baris dilewati karena tidak valid` : '';
      void showAlert.success(
        'Impor Masuk Antrean',
        `Antrean #${result?.jobId || '-'} berjalan untuk ${validRows.length} akun secara real-time${skippedNote}.`
      );
      setImportRows([]);
      setImportName('');
      void navigate('/users#users-list');
    } catch (e) {
      setError(e.message || 'Impor pengguna gagal diproses.');
      void showAlert.error('Impor Gagal', e.message || 'Silakan periksa data dan coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  const validImportCount = importRows.filter((row) => !row.issue).length;
  const invalidImportCount = importRows.length - validImportCount;

  return (
    <div className="w-full max-w-none space-y-6">
      <PageHeader
        eyebrow="Administrasi Pengguna"
        title="Tambah Pengguna Baru"
        description="Buat satu atau beberapa akun sekaligus, atau impor dari Excel/CSV menjadi card yang siap diedit."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasSavedDraft && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={() => {
                  clearDraft();
                  setCollapsedKeys(new Set());
                }}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-muted transition hover:border-red-400 hover:text-red-600 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
              >
                <RotateCcw className="size-3.5" />
                Reset Draft
              </button>
            )}
            <Link
              to="/users"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-outline bg-surface-lowest px-4 text-sm font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary"
            >
              <ArrowLeft className="size-4" />
              Kembali ke Pengguna
            </Link>
          </div>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <Card
        title="Impor Massal (Excel / CSV)"
        subtitle="Unduh template dropdown master data, lalu impor langsung atau muat menjadi card form yang bisa diedit."
      >
        <section aria-label="Impor pengguna" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-on-surface">Impor banyak pengguna</h2>
              <p className="mt-0.5 text-xs text-muted">Template Excel memakai dropdown dari data master saat ini.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={() =>
                  downloadUserImportTemplate({
                    departments: departments.map((item) => item.name),
                    positions: positions.map((item) => item.name),
                    plants: plants.map((item) => item.name),
                  })
                }
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
              >
                <Download className="size-4" />
                Unduh template Excel
              </button>
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-white transition hover:bg-primary/90">
                <Upload className="size-4" />
                Pilih file
                <input
                  type="file"
                  accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  className="sr-only"
                  onChange={(event) => readImportFile(event.target.files?.[0])}
                />
              </label>
            </div>
          </div>
          {importName && (
            <p className="text-xs text-muted">
              File: {importName} · {importRows.length} baris · {validImportCount} valid
              {invalidImportCount > 0 ? ` · ${invalidImportCount} perlu diperbaiki` : ''}
            </p>
          )}
          {importRows.length > 0 && (
            <div className="max-h-48 overflow-auto rounded-lg border border-outline dark:border-[#3f3f3f]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-surface-low dark:bg-[#242424]">
                  <tr>
                    <th className="p-2">Baris</th>
                    <th className="p-2">NPK</th>
                    <th className="p-2">Nama</th>
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {importRows.map((row) => (
                    <tr key={row.line} className="border-t border-outline/50 dark:border-[#2e2e2e]">
                      <td className="p-2 font-mono">{row.line}</td>
                      <td className="p-2 font-mono">{row.npk || '—'}</td>
                      <td className="p-2">{row.fullname || '—'}</td>
                      <td
                        className={`p-2 ${row.issue ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                      >
                        {row.issue || 'Siap diimpor'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {importRows.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={<Plus className="size-3.5" />}
                onClick={() => loadImportIntoCards('append')}
              >
                Muat ke Form Card (+{importRows.length})
              </Button>
              {validImportCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={importUsers}
                  disabled={busy}
                  loading={busy}
                  icon={<Upload className="size-4" />}
                >
                  Impor {validImportCount} Pengguna
                </Button>
              )}
            </div>
          )}
        </section>
      </Card>

      <form onSubmit={submitUsersForm} className="space-y-4">
        {isMulti && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline/60 bg-surface-lowest px-4 py-2.5 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
            <p className="text-xs font-semibold text-on-surface-variant">
              Daftar Pengguna (<span className="font-mono font-bold tabular-nums text-primary">{userList.length}</span>{' '}
              form)
            </p>
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={() => {
                const allCollapsed = userList.every((u) => collapsedKeys.has(u._key));
                setCollapsedKeys(allCollapsed ? new Set() : new Set(userList.map((u) => u._key)));
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#242424]"
            >
              <ChevronsUpDown className="size-3.5" />
              <span>{userList.every((u) => collapsedKeys.has(u._key)) ? 'Buka Semua Card' : 'Ringkas Semua Card'}</span>
            </button>
          </div>
        )}

        <div className={isMulti ? 'space-y-3' : 'space-y-6'}>
          {userList.map((item, idx) => {
            const issueText = getUserCardIssue(item);
            const hasInput = Boolean(item.npk || item.fullname || item.email || item.password);
            const roleLabel = ROLE_OPTIONS.find((r) => r.value === item.selectedRole)?.label || item.selectedRole;
            let statusTone = 'neutral';
            let statusLabel = 'Draft';
            if (hasInput) {
              statusTone = issueText ? 'danger' : 'success';
              statusLabel = issueText ? 'Perlu diperbaiki' : 'Siap';
            }
            const metaParts = [roleLabel];
            if (item.email) metaParts.push(item.email);
            if (item.department) metaParts.push(item.department);
            const metaText = issueText && hasInput ? issueText : metaParts.join(' · ');

            const formBody = (
              <div className="space-y-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="block text-xs font-semibold text-on-surface-variant">
                    NPK <span className="text-red-600">*</span>
                    <input
                      required
                      name="npk"
                      maxLength="50"
                      inputMode="text"
                      autoComplete="username"
                      value={item.npk}
                      onChange={(e) => updateUserItem(item._key, { npk: e.target.value })}
                      placeholder="Contoh: DLS-EMP-001"
                      className={`${FIELD_CLASS} mt-1.5`}
                    />
                  </label>
                  <label className="block text-xs font-semibold text-on-surface-variant">
                    Nama lengkap <span className="text-red-600">*</span>
                    <input
                      required
                      name="fullname"
                      maxLength="150"
                      autoComplete="name"
                      value={item.fullname}
                      onChange={(e) => updateUserItem(item._key, { fullname: e.target.value })}
                      placeholder="Nama pengguna"
                      className={`${FIELD_CLASS} mt-1.5`}
                    />
                  </label>
                  <label className="block text-xs font-semibold text-on-surface-variant">
                    Email pengguna <span className="text-red-600">*</span>
                    <input
                      required
                      type="email"
                      name="email"
                      maxLength="254"
                      autoComplete="email"
                      value={item.email}
                      onChange={(e) => updateUserItem(item._key, { email: e.target.value })}
                      placeholder="nama@perusahaan.com"
                      className={`${FIELD_CLASS} mt-1.5`}
                    />
                    <span className="mt-1 block text-[11px] font-normal text-muted">
                      Gunakan email aktif untuk menerima informasi akun.
                    </span>
                  </label>
                  <label className="block text-xs font-semibold text-on-surface-variant">
                    Kata sandi awal <span className="text-red-600">*</span>
                    <input
                      required
                      type="password"
                      name="password"
                      minLength="12"
                      maxLength="200"
                      autoComplete="new-password"
                      value={item.password}
                      onChange={(e) => updateUserItem(item._key, { password: e.target.value })}
                      placeholder="Minimal 12 karakter"
                      className={`${FIELD_CLASS} mt-1.5`}
                    />
                  </label>
                </div>

                <fieldset>
                  <legend className="text-xs font-semibold text-on-surface-variant">
                    Pilih peran <span className="text-red-600">*</span>
                  </legend>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {ROLE_OPTIONS.map(({ value, label, description, Icon, color }) => {
                      const selected = item.selectedRole === value;
                      return (
                        <label
                          key={value}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                            selected
                              ? `${ROLE_COLOR[color]} ring-2 ring-primary/15`
                              : 'border-outline bg-surface-lowest hover:border-primary/40 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`role-${item._key}`}
                            value={value}
                            checked={selected}
                            onChange={() => updateUserItem(item._key, { selectedRole: value })}
                            className="sr-only"
                          />
                          <Icon className={`size-5 shrink-0 ${selected ? 'text-primary' : 'text-muted'}`} />
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-on-surface">{label}</span>
                            <span className="mt-0.5 block text-xs font-normal text-muted">{description}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="flex items-start gap-3 rounded-xl border border-outline bg-surface-low p-3.5 dark:border-[#3f3f3f] dark:bg-[#242424]/50">
                  <input
                    id={`create-user-send-email-${item._key}`}
                    type="checkbox"
                    name="sendEmail"
                    checked={Boolean(item.sendEmail)}
                    onChange={(event) => updateUserItem(item._key, { sendEmail: event.target.checked })}
                    className="mt-0.5 size-4 cursor-pointer rounded accent-primary"
                  />
                  <label htmlFor={`create-user-send-email-${item._key}`} className="cursor-pointer">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                      <Mail className="size-4 text-primary" />
                      Kirim NPK dan kata sandi awal melalui email
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted">
                      Pembuatan akun dan pengiriman email diproses melalui antrean. Pastikan SMTP sudah siap.
                    </span>
                  </label>
                </div>
              </div>
            );

            if (!isMulti) {
              return (
                <Card
                  key={item._key}
                  title="Data Akun"
                  subtitle="Akun Student tersimpan ke database Student secara otomatis. Email diperlukan bila kredensial akan dikirim."
                >
                  {formBody}
                </Card>
              );
            }

            return (
              <BatchItemCard
                key={item._key}
                id={`user-draft-card-${item._key}`}
                index={idx}
                code={item.npk?.trim() || 'NPK-?'}
                title={item.fullname?.trim() || 'Pengguna Baru (belum diberi nama)'}
                meta={metaText}
                statusLabel={statusLabel}
                statusTone={statusTone}
                isExpanded={!collapsedKeys.has(item._key)}
                showHeader={true}
                canRemove={userList.length > 1}
                onToggleExpand={() => toggleExpandUser(item._key)}
                onDuplicate={() => duplicateUserForm(item._key)}
                onRemove={() => removeUserForm(item._key)}
              >
                {formBody}
              </BatchItemCard>
            );
          })}
        </div>

        {/* Bottom CTA to append another user form card */}
        <button
          type="button"
          data-dls-action-ignore="true"
          disabled={busy}
          onClick={addAnotherUserForm}
          className="group flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-outline/80 bg-surface-lowest/70 px-6 py-5 text-center transition hover:border-primary hover:bg-primary/[0.04] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]/60 dark:hover:border-red-500 dark:hover:bg-red-950/20"
        >
          <span className="inline-flex items-center gap-2 text-sm font-bold text-on-surface transition group-hover:text-primary dark:text-[#ededed] dark:group-hover:text-red-300">
            <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-white">
              <Plus className="size-4" />
            </span>
            <span>Tambah Pengguna Lagi?</span>
          </span>
          <span className="text-xs text-muted">
            Saat ini {userList.length} form pengguna terbuka. Klik untuk menambahkan form pengguna baru di bawah ini.
          </span>
        </button>

        <div className="flex flex-col gap-3 rounded-xl border border-outline/75 bg-surface-lowest px-4 py-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
          <p className="text-xs text-muted">
            {isMulti
              ? `${userList.length} akun akan dikirim bersama melalui antrean latar belakang dengan progres real-time.`
              : 'Draft akun tersimpan otomatis di browser dan dapat dilanjutkan kapan saja.'}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <Link
              to="/users"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-outline px-4 text-sm font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary"
            >
              Batal
            </Link>
            <Button
              type="submit"
              disabled={busy}
              loading={busy}
              icon={<UserPlus className="size-4" />}
              className="sm:min-w-48"
            >
              {isMulti ? `Simpan Semua (${userList.length} Pengguna)` : 'Tambah Pengguna'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
