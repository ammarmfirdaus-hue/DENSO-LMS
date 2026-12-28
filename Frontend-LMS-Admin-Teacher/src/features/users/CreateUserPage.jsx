import { useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileCheck2,
  GraduationCap,
  Mail,
  Presentation,
  RotateCcw,
  ShieldCheck,
  Upload,
  UserPlus
} from 'lucide-react';
import { Link, Navigate, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../../api/client';
import { hasPermission } from '../../utils/access-control';
import { useOrgUnits } from '../../utils/org-units';
import { downloadUserImportTemplate, parseUserImportFile } from './user-import-template';
import usePersistentDraft from '../../hooks/usePersistentDraft';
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
    description: 'Mengikuti course dan mengerjakan kuis.',
    Icon: GraduationCap,
    color: 'blue'
  },
  {
    value: 'teacher',
    label: 'Teacher',
    description: 'Mengelola course dan materi pembelajaran.',
    Icon: Presentation,
    color: 'emerald'
  },
  {
    value: 'admin',
    label: 'Admin',
    description: 'Mengelola pengguna dan pengaturan sistem.',
    Icon: ShieldCheck,
    color: 'red'
  },
  {
    value: 'reviewer',
    label: 'Reviewer',
    description: 'Meninjau materi sebelum diterbitkan.',
    Icon: FileCheck2,
    color: 'purple'
  }
];

const ROLE_COLOR = {
  blue: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-300',
  emerald: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  red: 'border-red-300 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-950/40 dark:text-red-300',
  purple: 'border-purple-300 bg-purple-50 text-purple-700 dark:border-purple-700 dark:bg-purple-950/40 dark:text-purple-300'
};

const CREATE_USER_DRAFT_KEY = 'dls_draft_create_user_v1';

function createInitialUserDraft() {
  return {
    npk: '',
    fullname: '',
    email: '',
    selectedRole: 'student',
    sendEmail: false
  };
}

// Admin-only page for creating a single user account with persistent draft support.
export default function CreateUserPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  const { departments, positions, plants } = useOrgUnits();
  const canManageUsers = hasPermission(user, 'users.manage');
  const [draft, setDraft, clearDraft, hasSavedDraft] = usePersistentDraft(
    CREATE_USER_DRAFT_KEY,
    createInitialUserDraft
  );
  const { npk, fullname, email, selectedRole, sendEmail } = draft;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [importRows, setImportRows] = useState([]);
  const [importName, setImportName] = useState('');

  if (!canManageUsers || user?.role !== 'admin') {
    return <Navigate to="/users" replace />;
  }

  // Routes creation through /jobs/users when emailing initial credentials so SMTP runs in the background.
  async function createUser(event) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const readStr = (key) => {
      const val = fd.get(key);
      return typeof val === 'string' ? val : '';
    };
    const values = {
      npk: readStr('npk'),
      fullname: readStr('fullname'),
      email: readStr('email'),
      password: readStr('password'),
      role: selectedRole,
      sendEmail
    };
    setBusy(true);
    setError('');

    try {
      if (sendEmail) {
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
        void showAlert.success(
          'Pembuatan Akun Masuk Antrean',
          `Akun ${values.npk} akan dibuat dan kredensial dikirim ke ${values.email}.`
        );
      } else {
        await api('/users', { method: 'POST', body: JSON.stringify(values) });
        void showAlert.success(
          'Pengguna Berhasil Ditambahkan',
          `Akun untuk ${values.fullname} berhasil dibuat.`
        );
      }
      clearDraft();
      void navigate('/users#users-list');
    } catch (e) {
      setError(e.message || 'Terjadi kesalahan saat membuat pengguna.');
      void showAlert.error('Gagal Menambahkan Pengguna', e.message || 'Silakan coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  async function readImportFile(file) {
    setError(''); setImportRows([]); setImportName(file?.name || '');
    if (!file) return;
    try {
      const rows = await parseUserImportFile(file, {
        departments,
        positions,
        plants,
        allowedRoles: ['student', 'teacher', 'admin', 'reviewer'],
      });
      setImportRows(rows);
    } catch (e) { setError(e.message || 'File CSV tidak dapat dibaca.'); }
  }

  async function importUsers() {
    const validRows = importRows.filter((row) => !row.issue);
    if (!validRows.length) return;
    setBusy(true); setError('');
    try {
      const result = await api('/jobs/users', {
        method: 'POST',
        body: JSON.stringify({
          items: validRows.map(({ line: _line, issue: _issue, ...values }) => ({
            ...values,
            action: 'upsert',
            status: 'active',
            label: `${values.fullname} (${values.npk})`
          }))
        })
      });
      const skippedCount = importRows.length - validRows.length;
      const skippedNote = skippedCount > 0 ? `; ${skippedCount} baris dilewati karena tidak valid` : '';
      void showAlert.success(
        'Impor Masuk Antrean',
        `Antrean #${result?.jobId || '-'} berjalan untuk ${validRows.length} akun secara real-time${skippedNote}.`
      );
      setImportRows([]); setImportName(''); void navigate('/users#users-list');
    } catch (e) { setError(e.message || 'Impor pengguna gagal diproses.'); void showAlert.error('Impor Gagal', e.message || 'Silakan periksa data dan coba lagi.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="w-full max-w-none space-y-6">
      <PageHeader
        eyebrow="Administrasi Pengguna"
        title="Tambah Pengguna Baru"
        description="Buat akun Student, Teacher, Admin, atau Reviewer dari satu halaman yang ringkas."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasSavedDraft && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={clearDraft}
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
        title="Data Akun"
        subtitle="Akun Student tersimpan ke database Student secara otomatis. Email diperlukan bila kredensial akan dikirim."
      >
        <section className="mb-5 rounded-xl border border-outline bg-surface-low p-4 dark:border-[#3f3f3f] dark:bg-[#242424]/50" aria-label="Impor pengguna">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-sm font-semibold text-on-surface">Impor banyak pengguna</h2><p className="mt-1 text-xs text-muted">Template Excel memakai dropdown dari data master saat ini.</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => downloadUserImportTemplate({ departments: departments.map((item) => item.name), positions: positions.map((item) => item.name), plants: plants.map((item) => item.name) })} className="inline-flex h-9 items-center gap-2 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface"><Download className="size-4" />Unduh template Excel</button>
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-white"><Upload className="size-4" />Pilih file<input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="sr-only" onChange={(event) => readImportFile(event.target.files?.[0])} /></label>
            </div>
          </div>
          {importName && <p className="mt-3 text-xs text-muted">File: {importName} · {importRows.length} baris · {importRows.filter((row) => !row.issue).length} valid</p>}
          {importRows.length > 0 && <div className="mt-3 max-h-48 overflow-auto rounded-lg border border-outline"><table className="w-full text-left text-xs"><thead className="sticky top-0 bg-surface-low"><tr><th className="p-2">Baris</th><th className="p-2">NPK</th><th className="p-2">Nama</th><th className="p-2">Status</th></tr></thead><tbody>{importRows.map((row) => <tr key={row.line} className="border-t border-outline/50"><td className="p-2">{row.line}</td><td className="p-2">{row.npk}</td><td className="p-2">{row.fullname}</td><td className={`p-2 ${row.issue ? 'text-red-600' : 'text-emerald-600'}`}>{row.issue || 'Siap diimpor'}</td></tr>)}</tbody></table></div>}
          {importRows.some((row) => !row.issue) && <div className="mt-3 flex justify-end"><Button type="button" onClick={importUsers} disabled={busy} loading={busy} icon={<Upload className="size-4" />}>Impor {importRows.filter((row) => !row.issue).length} Pengguna</Button></div>}
        </section>
        <form onSubmit={createUser} className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block text-xs font-semibold text-on-surface-variant">
              NPK <span className="text-red-600">*</span>
              <input
                required
                name="npk"
                maxLength="50"
                inputMode="text"
                autoComplete="username"
                value={npk}
                onChange={(e) => setDraft({ npk: e.target.value })}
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
                value={fullname}
                onChange={(e) => setDraft({ fullname: e.target.value })}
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
                value={email}
                onChange={(e) => setDraft({ email: e.target.value })}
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
                placeholder="Minimal 12 karakter"
                className={`${FIELD_CLASS} mt-1.5`}
              />
            </label>
          </div>

          <fieldset>
            <legend className="text-xs font-semibold text-on-surface-variant">Pilih peran <span className="text-red-600">*</span></legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {ROLE_OPTIONS.map(({ value, label, description, Icon, color }) => {
                const selected = selectedRole === value;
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
                      name="role"
                      value={value}
                      checked={selected}
                      onChange={() => setDraft({ selectedRole: value })}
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
              id="create-user-send-email"
              type="checkbox"
              name="sendEmail"
              checked={sendEmail}
              onChange={(event) => setDraft({ sendEmail: event.target.checked })}
              className="mt-0.5 size-4 cursor-pointer rounded accent-primary"
            />
            <label htmlFor="create-user-send-email" className="cursor-pointer">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                <Mail className="size-4 text-primary" />
                Kirim NPK dan kata sandi awal melalui email
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-muted">
                Pembuatan akun dan pengiriman email diproses melalui antrean. Pastikan SMTP sudah siap.
              </span>
            </label>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-outline/40 pt-5 sm:flex-row sm:justify-end dark:border-[#2e2e2e]">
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
              Tambah Pengguna
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
