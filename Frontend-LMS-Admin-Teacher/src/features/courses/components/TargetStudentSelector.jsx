import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { AlertCircle, CheckCircle2, FileText, Sparkles, Trash2, Users, X } from 'lucide-react';
import { api } from '../../../api/client';
import { parseTargetStudentEntries, resolveTargetStudentMatches } from '../utils/targetStudentHelpers';

function getTextareaValidationBorder(analysis) {
  if (analysis.invalidEntries.length > 0) return 'border-amber-500/80 focus:border-amber-600';
  if (analysis.validStudents.length > 0) return 'border-emerald-500/70 focus:border-emerald-600';
  return 'border-outline focus:border-primary dark:border-[#3f3f3f]';
}

const CHIP_RENDER_BATCH = 50;

function SelectedStudentsChips({ validStudents, remoteSearching, disabled, onRemoveStudent }) {
  const [chipLimit, setChipLimit] = useState(CHIP_RENDER_BATCH);
  if (validStudents.length > 0) {
    const shown = validStudents.slice(0, chipLimit);
    const remaining = Math.max(0, validStudents.length - shown.length);
    return (
      <div data-dls-action-ignore-subtree="true" className="flex flex-wrap gap-1.5">
        {shown.map(({ student }) => (
          <span
            key={student.npk}
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-on-surface dark:border-primary/40 dark:bg-primary/20 dark:text-[#ededed]"
          >
            <span>
              <strong>{student.fullname}</strong>{' '}
              <span className="font-mono text-muted dark:text-[#b8b8b8]">({student.npk})</span>
            </span>
            <button
              type="button"
              data-dls-action-ignore="true"
              disabled={disabled}
              onClick={() => onRemoveStudent(student.npk)}
              aria-label={`Hapus ${student.fullname}`}
              className="grid size-4 cursor-pointer place-items-center rounded-full text-muted transition hover:bg-red-500/15 hover:text-red-600 disabled:opacity-50"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        {remaining > 0 && (
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => setChipLimit((prev) => prev + CHIP_RENDER_BATCH)}
            className="inline-flex cursor-pointer items-center rounded-full border border-dashed border-primary/40 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/10 transition"
          >
            +{Math.min(CHIP_RENDER_BATCH, remaining)} lainnya ({remaining} tersisa)
          </button>
        )}
      </div>
    );
  }
  if (remoteSearching) return null;
  return (
    <p className="text-[11px] text-amber-700 dark:text-amber-400">
      Belum ada student valid terdeteksi. Ketik minimal 1 NPK atau nama lengkap student yang aktif.
    </p>
  );
}

SelectedStudentsChips.propTypes = {
  validStudents: PropTypes.array.isRequired,
  remoteSearching: PropTypes.bool,
  disabled: PropTypes.bool,
  onRemoveStudent: PropTypes.func.isRequired,
};

// Course target selector: all active students or bulk-entered NPK/name list with live validation.
export default function TargetStudentSelector({
  scope = 'all',
  onScopeChange,
  selectedNpks = [],
  onSelectedNpksChange,
  bulkText: controlledBulkText,
  onBulkTextChange,
  storageKey = '',
  disabled = false,
}) {
  const [students, setStudents] = useState([]);
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [remoteSearching, setRemoteSearching] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [hasUserEdited, setHasUserEdited] = useState(false);
  const searchedTermsRef = useRef(new Set());
  const [internalBulkText, setInternalBulkText] = useState(() => {
    if (!storageKey || typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem(storageKey) || '';
    } catch {
      return '';
    }
  });
  const isBulkControlled = controlledBulkText !== undefined && typeof onBulkTextChange === 'function';
  const rawBulkText = isBulkControlled ? controlledBulkText : internalBulkText;
  const bulkText =
    !hasUserEdited && rawBulkText === '' && selectedNpks.length > 0 ? selectedNpks.join('\n') : rawBulkText;
  const setBulkText = useCallback(
    (nextVal) => {
      setHasUserEdited(true);
      if (isBulkControlled) {
        onBulkTextChange(nextVal);
        return;
      }
      setInternalBulkText(nextVal);
      if (storageKey && typeof window !== 'undefined') {
        try {
          if (nextVal) window.localStorage.setItem(storageKey, nextVal);
          else window.localStorage.removeItem(storageKey);
        } catch {
          /* ignore */
        }
      }
    },
    [isBulkControlled, onBulkTextChange, storageKey]
  );
  const [activeLineIndex, setActiveLineIndex] = useState(0);
  const dirtyRef = useRef(Boolean(rawBulkText));
  const textareaRef = useRef(null);
  const loading = scope === 'specific' && students.length === 0 && !studentsLoaded;

  // Lazily fetch active students only when switching to specific targeting mode.
  useEffect(() => {
    if (scope !== 'specific' || students.length > 0) return undefined;
    let active = true;
    api('/enrollments/options?studentSearch=')
      .then((res) => {
        if (active) setStudents(res.students || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setStudentsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [scope, students.length]);

  // Build case-insensitive NPK and full-name lookup maps for O(1) bulk validation.
  const studentLookup = useMemo(() => {
    const byNpk = new Map();
    const byName = new Map();
    students.forEach((s) => {
      const npkKey = String(s.npk || '')
        .trim()
        .toLowerCase();
      const nameKey = String(s.fullname || '')
        .trim()
        .toLowerCase();
      if (npkKey) byNpk.set(npkKey, s);
      if (nameKey) byName.set(nameKey, s);
    });
    return { byNpk, byName };
  }, [students]);

  // Search beyond the first page of active students for every pasted name/NPK.
  useEffect(() => {
    if (scope !== 'specific') return undefined;
    const queries = [
      ...new Set(
        parseTargetStudentEntries(bulkText)
          .map((entry) => entry.value.trim())
          .filter((term) => term && !searchedTermsRef.current.has(term.toLowerCase()))
      ),
    ].slice(0, 50);
    if (!queries.length) return undefined;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setRemoteSearching(true);
      setLookupError('');
      const params = new URLSearchParams();
      queries.forEach((term) => params.append('studentSearch', term));
      try {
        const result = await api(`/enrollments/options?${params.toString()}`);
        if (cancelled) return;
        queries.forEach((term) => searchedTermsRef.current.add(term.toLowerCase()));
        const matches = Array.isArray(result.students) ? result.students : [];
        setStudents((current) => {
          const byNpk = new Map(current.map((student) => [String(student.npk), student]));
          matches.forEach((student) => byNpk.set(String(student.npk), student));
          return [...byNpk.values()];
        });
      } catch (error) {
        if (!cancelled) setLookupError(error.message || 'Pencarian student gagal. Coba lagi.');
      } finally {
        if (!cancelled) setRemoteSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [scope, bulkText]);

  const analysis = useMemo(
    () => resolveTargetStudentMatches(bulkText, students, studentLookup),
    [bulkText, students, studentLookup]
  );

  // Reconcile dirty bulk text with parent selection once student options finish loading.
  useEffect(() => {
    if (scope !== 'specific' || loading || remoteSearching || students.length === 0 || !dirtyRef.current) return;
    const sameLength = analysis.validNpks.length === selectedNpks.length;
    const sameOrder = sameLength && analysis.validNpks.every((npk, idx) => npk === selectedNpks[idx]);
    if (!sameOrder) {
      onSelectedNpksChange?.(analysis.validNpks);
    }
  }, [scope, loading, remoteSearching, students.length, analysis.validNpks, selectedNpks, onSelectedNpksChange]);

  // Suggest matches only for a single partial token on the cursor line.
  const activeLineQuery = useMemo(() => {
    const lines = bulkText.split(/\r?\n/);
    const current = (lines[activeLineIndex] ?? '').trim();
    if (!current || current.includes(',') || current.includes(';')) return '';
    const key = current.toLowerCase();
    if (studentLookup.byNpk.has(key) || studentLookup.byName.has(key)) return '';
    return current;
  }, [bulkText, activeLineIndex, studentLookup]);

  const lineSuggestions = useMemo(() => {
    if (!activeLineQuery || students.length === 0) return [];
    const q = activeLineQuery.toLowerCase();
    const selectedSet = new Set(analysis.validNpks);
    return students
      .filter((s) => {
        if (selectedSet.has(s.npk)) return false;
        const npk = String(s.npk || '').toLowerCase();
        const name = String(s.fullname || '').toLowerCase();
        return npk.includes(q) || name.includes(q);
      })
      .slice(0, 5);
  }, [activeLineQuery, students, analysis.validNpks]);

  // Updates bulk text and emits deduplicated valid NPKs when lookup data is ready.
  function syncTextAndSelection(nextText) {
    dirtyRef.current = true;
    setBulkText(nextText);
    if (students.length === 0) return;

    const { validNpks } = resolveTargetStudentMatches(nextText, students, studentLookup);
    onSelectedNpksChange?.(validNpks);
  }

  function updateCursorLine(target) {
    if (!target) return;
    const pos = target.selectionStart ?? 0;
    const lineIdx = target.value.slice(0, pos).split(/\r?\n/).length - 1;
    setActiveLineIndex(lineIdx);
  }

  function handleSuggestionPick(student) {
    if (disabled) return;
    const lines = bulkText.split(/\r?\n/);
    lines[activeLineIndex] = student.npk;
    if (activeLineIndex === lines.length - 1) {
      lines.push('');
    }
    const nextText = lines.join('\n');
    syncTextAndSelection(nextText);
    setActiveLineIndex(activeLineIndex + 1);
    textareaRef.current?.focus();
  }

  // Strips matching NPK or full-name entries across inline comma/semicolon lists.
  function removeStudentByNpk(npk) {
    if (disabled) return;
    const targetStudent = studentLookup.byNpk.get(String(npk).toLowerCase());
    const targetName = String(targetStudent?.fullname || '')
      .trim()
      .toLowerCase();
    const targetNpk = String(npk).trim().toLowerCase();

    const filteredLines = bulkText
      .split(/\r?\n/)
      .map((line) => {
        const parts = line
          .split(/[,;]+/)
          .map((p) => p.trim())
          .filter((p) => {
            if (!p) return false;
            const low = p.toLowerCase();
            return low !== targetNpk && (!targetName || low !== targetName);
          });
        return parts.join(', ');
      })
      .filter((line) => line.length > 0);

    syncTextAndSelection(filteredLines.join('\n'));
  }

  function cleanInvalidAndDuplicates() {
    if (disabled) return;
    syncTextAndSelection(analysis.validNpks.join('\n'));
  }

  function clearAll() {
    if (disabled) return;
    dirtyRef.current = true;
    setBulkText('');
    onSelectedNpksChange?.([]);
    textareaRef.current?.focus();
  }

  return (
    <div className="space-y-3 rounded-xl border border-outline/60 bg-surface-low/60 p-4 dark:border-[#3f3f3f]/80 dark:bg-[#1a1a1a]/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="size-4 text-primary" />
          <span className="text-xs font-semibold text-on-surface dark:text-[#ededed]">
            Target Enrollment Student Course
          </span>
        </div>
        <div className="flex rounded-lg border border-outline/70 bg-surface-lowest p-0.5 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
          <button
            type="button"
            data-dls-action-ignore="true"
            disabled={disabled}
            onClick={() => onScopeChange?.('all')}
            className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition ${
              scope === 'all'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted hover:text-on-surface dark:text-[#8f8f8f]'
            }`}
          >
            All (Semua Student)
          </button>
          <button
            type="button"
            data-dls-action-ignore="true"
            disabled={disabled}
            onClick={() => onScopeChange?.('specific')}
            className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition ${
              scope === 'specific'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted hover:text-on-surface dark:text-[#8f8f8f]'
            }`}
          >
            Specific (Student Tertentu)
          </button>
        </div>
      </div>

      <p className="text-xs text-muted dark:text-[#8f8f8f]">
        {scope === 'all'
          ? 'Seluruh akun student aktif (termasuk student baru) otomatis terdaftar pada kursus ini setelah dipublikasikan.'
          : `Masukkan NPK atau nama student per baris. Nama lengkap atau potongan nama akan mencari semua student yang cocok (${selectedNpks.length} student terdeteksi).`}
      </p>

      {scope === 'specific' && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-variant dark:text-[#b8b8b8]">
              <FileText className="size-3.5 text-primary" />
              Daftar NPK / Nama Student (NPK, nama lengkap, atau potongan nama per baris)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {!remoteSearching && (analysis.invalidEntries.length > 0 || analysis.duplicateEntries.length > 0) && (
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={disabled}
                  onClick={cleanInvalidAndDuplicates}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-500/20 dark:text-amber-300"
                >
                  <Sparkles className="size-3" />
                  <span>Rapikan Baris Valid</span>
                </button>
              )}
              {bulkText.trim().length > 0 && (
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={disabled}
                  onClick={clearAll}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-outline bg-surface-lowest px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-red-400 hover:text-red-600 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
                >
                  <Trash2 className="size-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          <textarea
            ref={textareaRef}
            rows={5}
            disabled={disabled}
            value={bulkText}
            onChange={(e) => {
              updateCursorLine(e.target);
              syncTextAndSelection(e.target.value);
            }}
            onClick={(e) => updateCursorLine(e.target)}
            onKeyUp={(e) => updateCursorLine(e.target)}
            placeholder={'Contoh, satu data per baris:\n400001\nDina Rahmawati\nRahmawati'}
            className={`w-full rounded-lg border bg-surface-lowest px-3 py-2.5 font-mono text-xs leading-relaxed text-on-surface outline-none transition dark:bg-[#1a1a1a] dark:text-[#ededed] ${getTextareaValidationBorder(analysis)}`}
          />

          {lineSuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-outline/60 bg-surface-lowest px-2.5 py-2 dark:border-[#3f3f3f] dark:bg-[#121212]/60">
              <span className="text-[11px] font-medium text-muted">Saran untuk &ldquo;{activeLineQuery}&rdquo;:</span>
              {lineSuggestions.map((s) => (
                <button
                  key={s.npk}
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={disabled}
                  onClick={() => handleSuggestionPick(s)}
                  className="cursor-pointer rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary transition hover:bg-primary hover:text-white"
                >
                  {s.fullname} ({s.npk})
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <p className="text-xs text-muted">Memuat daftar student aktif untuk validasi otomatis...</p>
          ) : (
            <div className="space-y-2">
              {remoteSearching && (
                <output className="block text-xs text-muted">Mencari NPK atau nama di seluruh student aktif...</output>
              )}
              {lookupError && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {lookupError}
                </p>
              )}
              {analysis.totalEntries > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="size-3" />
                    {analysis.validStudents.length} Valid
                  </span>
                  {!remoteSearching && analysis.invalidEntries.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-0.5 text-red-700 dark:text-red-300">
                      <AlertCircle className="size-3" />
                      {analysis.invalidEntries.length} Tidak Ditemukan
                    </span>
                  )}
                  {analysis.duplicateEntries.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-700 dark:text-amber-300">
                      <AlertCircle className="size-3" />
                      {analysis.duplicateEntries.length} Duplikat
                    </span>
                  )}
                </div>
              )}

              {!remoteSearching && analysis.invalidEntries.length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
                >
                  <p className="font-semibold">NPK atau nama tidak ditemukan pada daftar student aktif:</p>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5">
                    {analysis.invalidEntries.slice(0, 6).map((item, idx) => (
                      <li key={`${item.lineNumber}-${item.value}-${idx}`}>
                        Baris {item.lineNumber}: <span className="font-mono font-semibold">{item.value}</span>
                      </li>
                    ))}
                    {analysis.invalidEntries.length > 6 && (
                      <li>...dan {analysis.invalidEntries.length - 6} baris lainnya.</li>
                    )}
                  </ul>
                </div>
              )}

              {analysis.duplicateEntries.length > 0 && (
                <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>
                    Duplikat terdeteksi (otomatis digabung):{' '}
                    {analysis.duplicateEntries.map((d) => `Baris ${d.lineNumber} (${d.student.npk})`).join(', ')}
                  </span>
                </p>
              )}

              <SelectedStudentsChips
                validStudents={analysis.validStudents}
                remoteSearching={remoteSearching}
                disabled={disabled}
                onRemoveStudent={removeStudentByNpk}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

TargetStudentSelector.propTypes = {
  scope: PropTypes.string,
  onScopeChange: PropTypes.func.isRequired,
  selectedNpks: PropTypes.array,
  onSelectedNpksChange: PropTypes.func.isRequired,
  bulkText: PropTypes.string,
  onBulkTextChange: PropTypes.func,
  storageKey: PropTypes.string,
  disabled: PropTypes.bool,
};
