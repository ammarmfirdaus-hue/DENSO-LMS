import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Search, Square, Users } from 'lucide-react';
import { api } from '../../api/client';

/**
 * Pemilih target peserta course: All (semua student aktif) atau Specific (pilihan NPK tertentu).
 */
export default function TargetStudentSelector({
  scope = 'all',
  onScopeChange,
  selectedNpks = [],
  onSelectedNpksChange,
  disabled = false
}) {
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (scope !== 'specific' || students.length > 0) return;
    setLoading(true);
    api('/enrollments/options?studentSearch=')
      .then((res) => setStudents(res.students || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [scope, students.length]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        String(s.npk || '').toLowerCase().includes(q) ||
        String(s.fullname || '').toLowerCase().includes(q)
    );
  }, [students, search]);

  const selectedSet = useMemo(() => new Set(selectedNpks), [selectedNpks]);

  function toggleStudent(npk) {
    if (disabled) return;
    const next = new Set(selectedSet);
    if (next.has(npk)) next.delete(npk);
    else next.add(npk);
    onSelectedNpksChange?.(Array.from(next));
  }

  function selectAllFiltered() {
    if (disabled) return;
    const next = new Set(selectedSet);
    filtered.forEach((s) => next.add(s.npk));
    onSelectedNpksChange?.(Array.from(next));
  }

  function clearAll() {
    if (disabled) return;
    onSelectedNpksChange?.([]);
  }

  return (
    <div className="space-y-3 rounded-xl border border-outline/60 bg-surface-low/60 p-4 dark:border-slate-700/80 dark:bg-slate-900/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="size-4 text-primary" />
          <span className="text-xs font-semibold text-on-surface dark:text-slate-100">
            Target Enrollment Student Course
          </span>
        </div>
        <div className="flex rounded-lg border border-outline/70 bg-surface-lowest p-0.5 dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onScopeChange?.('all')}
            className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition ${
              scope === 'all'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted hover:text-on-surface dark:text-slate-400'
            }`}
          >
            All (Semua Student)
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onScopeChange?.('specific')}
            className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition ${
              scope === 'specific'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted hover:text-on-surface dark:text-slate-400'
            }`}
          >
            Specific (Student Tertentu)
          </button>
        </div>
      </div>

      <p className="text-xs text-muted dark:text-slate-400">
        {scope === 'all'
          ? 'Seluruh akun student aktif (termasuk student baru) otomatis terdaftar pada course ini setelah dipublikasikan.'
          : `Hanya student yang dipilih (${selectedNpks.length} terpilih) yang otomatis didaftarkan pada course ini.`}
      </p>

      {scope === 'specific' && (
        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari NPK atau nama student..."
                className="h-9 w-full rounded-md border border-outline bg-surface-lowest pl-8 pr-3 text-xs text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="button"
              disabled={disabled || loading}
              onClick={selectAllFiltered}
              className="cursor-pointer rounded-md border border-outline bg-surface-lowest px-2.5 py-1.5 text-xs font-semibold text-on-surface hover:border-primary/50 hover:text-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Pilih Semua
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={clearAll}
              className="cursor-pointer rounded-md border border-outline bg-surface-lowest px-2.5 py-1.5 text-xs font-semibold text-muted hover:text-red-600 dark:border-slate-700 dark:bg-slate-900"
            >
              Reset
            </button>
          </div>

          <div className="max-h-48 overflow-y-auto rounded-lg border border-outline/60 bg-surface-lowest divide-y divide-outline/40 dark:border-slate-700 dark:bg-slate-950/60 dark:divide-slate-800">
            {loading ? (
              <p className="p-3 text-center text-xs text-muted">Memuat daftar student...</p>
            ) : filtered.length === 0 ? (
              <p className="p-3 text-center text-xs text-muted">Tidak ada student yang cocok.</p>
            ) : (
              filtered.map((s) => {
                const checked = selectedSet.has(s.npk);
                return (
                  <button
                    key={s.npk}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleStudent(s.npk)}
                    className={`flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs transition ${
                      checked
                        ? 'bg-primary/5 text-on-surface dark:bg-primary/15 dark:text-white'
                        : 'text-on-surface-variant hover:bg-surface-low dark:text-slate-300 dark:hover:bg-slate-900'
                    }`}
                  >
                    <span>
                      <strong className="font-semibold">{s.fullname}</strong>{' '}
                      <span className="text-muted">({s.npk})</span>
                    </span>
                    {checked ? (
                      <CheckSquare className="size-4 shrink-0 text-primary" />
                    ) : (
                      <Square className="size-4 shrink-0 text-muted" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

