import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronsUpDown, Download, FileSpreadsheet, Plus, RotateCcw, Upload, X } from 'lucide-react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../../api/client';
import Button from '../../components/Button';
import PageHeader from '../../components/PageHeader';
import showAlert from '../../utils/alert';
import { hasPermission } from '../../utils/access-control';
import usePersistentDraft from '../../hooks/usePersistentDraft';
import { CREATE_COURSE_DRAFT_KEY, createInitialCourseDraft } from './constants/createCourseConstants';
import CourseDraftFormCard from './components/create-course/CourseDraftFormCard';
import { executeCreateCourseSequence, prepareCourseSessionsForSubmit } from './services/submitCreateCourse';
import { downloadCourseTemplateXlsx, parseCourseWorkbook } from './utils/course-excel';
import { readXlsxWorkbookMatrices } from '../quizzes/utils/quiz-excel';

function createCourseKey() {
  return `course-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeCourseDraftItem(overrides = {}) {
  return {
    ...createInitialCourseDraft(),
    ...overrides,
    _key: overrides._key || createCourseKey(),
  };
}

function createInitialBatchDraft() {
  try {
    const raw = window.localStorage.getItem(CREATE_COURSE_DRAFT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        !Array.isArray(parsed.courses) &&
        ('courseCode' in parsed || 'title' in parsed || 'sessions' in parsed)
      ) {
        return { courses: [] };
      }
    }
  } catch {
    /* ignore */
  }
  return { courses: [makeCourseDraftItem()] };
}

// Normalizes legacy single-course localStorage drafts into the multi-course batch shape.
function extractCourseDraftList(rawDraft) {
  if (Array.isArray(rawDraft?.courses) && rawDraft.courses.length) {
    return rawDraft.courses.map((item) =>
      item?._key ? item : { ...createInitialCourseDraft(), ...item, _key: createCourseKey() }
    );
  }
  if (
    rawDraft &&
    typeof rawDraft === 'object' &&
    ('courseCode' in rawDraft || 'title' in rawDraft || 'sessions' in rawDraft)
  ) {
    return [{ ...createInitialCourseDraft(), ...rawDraft, _key: rawDraft._key || createCourseKey() }];
  }
  return [makeCourseDraftItem()];
}

// Increments a course code suffix (e.g. DX-CRS-021 -> DX-CRS-022) while avoiding existing draft codes.
function incrementCodeAvoidDuplicates(baseCode, existingCodesSet) {
  const clean = String(baseCode || '')
    .trim()
    .toUpperCase();
  let digitStart = clean.length;
  while (digitStart > 0 && clean[digitStart - 1] >= '0' && clean[digitStart - 1] <= '9') {
    digitStart -= 1;
  }
  if (digitStart === clean.length) return '';
  const prefix = clean.slice(0, digitStart);
  const digits = clean.slice(digitStart);
  const width = digits.length;
  let num = Number(digits) + 1;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const candidate = `${prefix}${String(num).padStart(width, '0')}`;
    if (!existingCodesSet.has(candidate)) return candidate;
    num += 1;
  }
  return '';
}

async function submitCoursesSequentially(validatedEntries, succeededKeys) {
  let lastCreated = null;
  await validatedEntries.reduce(async (chain, entry) => {
    await chain;
    const result = await executeCreateCourseSequence(entry.payload);
    succeededKeys.add(entry.key);
    lastCreated = { ...entry.payload, ...result };
  }, Promise.resolve());
  return lastCreated;
}

function formatCreateCourseSuccessMsg({ effectivePublishMode, cleanTitle, totalPreparedMaterials, reviewerEmail }) {
  if (effectivePublishMode === 'publish_now') {
    return `Course "${cleanTitle}" beserta ${totalPreparedMaterials} materi berhasil dibuat dan langsung dipublikasikan ke portal Student.`;
  }
  if (effectivePublishMode === 'submit_review') {
    return `Course "${cleanTitle}" beserta ${totalPreparedMaterials} materi berhasil dibuat dan undangan email telah diterima server SMTP untuk ${reviewerEmail}.`;
  }
  const materialsNote = totalPreparedMaterials ? ` (${totalPreparedMaterials} materi tersimpan)` : '';
  return `Course "${cleanTitle}" tersimpan sebagai Draft${materialsNote}.`;
}

function getPublishFooterInfo({ courseCount, effectivePublishMode, isComplete }) {
  if (courseCount > 1) {
    return {
      footerHint: `${courseCount} form kursus siap disimpan berurutan. Setiap kursus divalidasi sebelum dikirim.`,
      buttonLabel: `Simpan Semua (${courseCount} Kursus)`,
    };
  }
  let footerHint = 'Lengkapi seluruh syarat wajib sebelum mengirim ke Reviewer atau Publish.';
  if (effectivePublishMode === 'draft') {
    footerHint = 'Draft course tersimpan otomatis di browser dan dapat dilanjutkan kapan saja.';
  } else if (isComplete) {
    footerHint = 'Semua syarat kelengkapan sudah terpenuhi. Course siap dikirim.';
  }

  let buttonLabel = 'Simpan sebagai Draft & Tambah Konten';
  if (effectivePublishMode === 'publish_now') buttonLabel = 'Buat & Langsung Terbitkan ke Student';
  else if (effectivePublishMode === 'submit_review') buttonLabel = 'Buat Kursus & Ajukan ke Reviewer';
  return { footerHint, buttonLabel };
}

// Multi-course builder page supporting dynamic "+ Tambah Kursus Lagi?", batch Excel import, and sequential submission.
export default function CreateCoursePage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';
  const canCreateCourse = hasPermission(user, 'courses.create');
  const canAssignTrainer = hasPermission(user, 'courses.assign_trainer');
  const [trainers, setTrainers] = useState([]);
  const [reviewers, setReviewers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [collapsedKeys, setCollapsedKeys] = useState(() => new Set());
  const [firstCourseComplete, setFirstCourseComplete] = useState(false);
  const courseImportRef = useRef(null);
  const runtimesRef = useRef(new Map());
  const [rawDraft, setRawDraft, clearDraft, hasSavedDraft] = usePersistentDraft(
    CREATE_COURSE_DRAFT_KEY,
    createInitialBatchDraft
  );

  const courseList = useMemo(() => extractCourseDraftList(rawDraft), [rawDraft]);
  const firstCourseKeyRef = useRef(courseList[0]?._key);
  useEffect(() => {
    firstCourseKeyRef.current = courseList[0]?._key;
  }, [courseList]);
  const firstCourseCode = courseList[0]?.courseCode || '';
  const initialHasCodeRef = useRef(Boolean(firstCourseCode));

  const registerRuntime = useCallback((key, runtime) => {
    runtimesRef.current.set(key, runtime);
    if (key === firstCourseKeyRef.current) {
      setFirstCourseComplete(Boolean(runtime?.contentCompleteness?.isComplete));
    }
  }, []);

  const updateCourseDraft = useCallback(
    (courseKey, updater) => {
      setRawDraft((prev) => {
        const list = extractCourseDraftList(prev);
        const nextList = list.map((item) => {
          if (item._key !== courseKey) return item;
          const patch = typeof updater === 'function' ? updater(item) : updater;
          return { ...item, ...patch, _key: item._key };
        });
        return { courses: nextList };
      });
    },
    [setRawDraft]
  );

  const toggleExpandCourse = useCallback((courseKey) => {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(courseKey)) next.delete(courseKey);
      else next.add(courseKey);
      return next;
    });
  }, []);

  async function addAnotherCourseForm() {
    const existingCodes = new Set(
      courseList
        .map((c) =>
          String(c.courseCode || '')
            .trim()
            .toUpperCase()
        )
        .filter(Boolean)
    );
    let nextCode = '';
    try {
      const res = await api('/courses/next-code');
      if (res?.code) {
        const candidate = String(res.code).trim().toUpperCase();
        nextCode = existingCodes.has(candidate) ? incrementCodeAvoidDuplicates(candidate, existingCodes) : candidate;
      }
    } catch {
      const lastCode = courseList.at(-1)?.courseCode;
      nextCode = incrementCodeAvoidDuplicates(lastCode, existingCodes);
    }

    const newItem = makeCourseDraftItem({ courseCode: nextCode });
    // Collapse existing course cards into compact minimalist cards, keeping only the newly added form open.
    setCollapsedKeys(new Set(courseList.map((c) => c._key)));
    setRawDraft((prev) => ({ courses: [...extractCourseDraftList(prev), newItem] }));
    setTimeout(() => {
      document
        .getElementById(`course-draft-card-${newItem._key}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  function duplicateCourseForm(courseKey) {
    const source = courseList.find((c) => c._key === courseKey);
    if (!source) return;
    const existingCodes = new Set(
      courseList
        .map((c) =>
          String(c.courseCode || '')
            .trim()
            .toUpperCase()
        )
        .filter(Boolean)
    );
    const clonedCode = incrementCodeAvoidDuplicates(source.courseCode, existingCodes);
    const clonedSessions = (source.sessions || []).map((s) => ({
      ...s,
      key: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      materials: (s.materials || []).map((m) => ({
        ...m,
        key: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      })),
    }));
    const cloned = makeCourseDraftItem({
      ...source,
      _key: createCourseKey(),
      courseCode: clonedCode,
      title: source.title ? `${source.title} (Salinan)` : '',
      sessions: clonedSessions,
    });
    // Collapse existing cards so the duplicated course opens cleanly in focus.
    setCollapsedKeys(new Set(courseList.map((c) => c._key)));
    setRawDraft((prev) => ({ courses: [...extractCourseDraftList(prev), cloned] }));
    setTimeout(() => {
      document
        .getElementById(`course-draft-card-${cloned._key}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  function removeCourseForm(courseKey) {
    if (courseList.length <= 1) return;
    runtimesRef.current.delete(courseKey);
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      next.delete(courseKey);
      return next;
    });
    setRawDraft((prev) => ({ courses: extractCourseDraftList(prev).filter((c) => c._key !== courseKey) }));
  }

  useEffect(() => {
    if (!canCreateCourse) return undefined;
    let active = true;
    void (async () => {
      if (!initialHasCodeRef.current) {
        try {
          const res = await api('/courses/next-code');
          if (active && res?.code) {
            setRawDraft((prev) => {
              const list = extractCourseDraftList(prev);
              if (list[0]?.courseCode) return { courses: list };
              list[0] = { ...list[0], courseCode: res.code };
              return { courses: list };
            });
          }
        } catch {
          /* keep current input if offline */
        }
      }
      api('/material-workflow/reviewers')
        .then((result) => {
          if (active) setReviewers(result.reviewers || []);
        })
        .catch(() => {});
      api('/org-units')
        .then((result) => {
          if (active) setDepartments((result.departments || []).filter((d) => d.is_active !== false));
        })
        .catch(() => {});
      if (!canAssignTrainer) {
        if (active) setLoading(false);
        return;
      }
      api('/material-workflow/trainers')
        .then((result) => {
          if (active) setTrainers(result.trainers || []);
        })
        .catch((e) => {
          if (active) setError(e.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    })();
    return () => {
      active = false;
    };
  }, [canCreateCourse, canAssignTrainer, setRawDraft]);

  async function handleImportCourse(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImportBusy(true);
    setImportResult(null);
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error('Gunakan file template Excel .xlsx untuk impor kursus.');
      const matrices = await readXlsxWorkbookMatrices(file);
      if (matrices.length < 4)
        throw new Error(
          'Workbook tidak lengkap. Gunakan template course DENSO LMS dengan sheet Course, Sesi, Materi, dan Soal.'
        );
      const parsed = parseCourseWorkbook(matrices);
      if (parsed.errors.length) {
        setImportResult({ errors: parsed.errors });
        return;
      }
      let importedCourses = [];
      if (Array.isArray(parsed.courses) && parsed.courses.length) {
        importedCourses = parsed.courses;
      } else if (parsed.draft) {
        importedCourses = [parsed.draft];
      }
      const totalSessions = importedCourses.reduce((n, c) => n + (c.sessions || []).length, 0);
      const totalMaterials = importedCourses.reduce(
        (n, c) => n + (c.sessions || []).reduce((sn, s) => sn + (s.materials || []).length, 0),
        0
      );
      const totalQuestions = importedCourses.reduce(
        (n, c) => n + (c.sessions || []).reduce((sn, s) => sn + (s.quiz?.questions || []).length, 0),
        0
      );
      setImportResult({
        courses: importedCourses,
        summary: `${importedCourses.length} course · ${totalSessions} sesi · ${totalMaterials} materi · ${totalQuestions} soal`,
      });
    } catch (e) {
      setImportResult({ errors: [e.message || 'File Excel tidak dapat dibaca.'] });
    } finally {
      setImportBusy(false);
    }
  }

  function applyImportedCourses(mode = 'replace') {
    if (!importResult?.courses?.length) return;
    const incoming = importResult.courses.map((item) => makeCourseDraftItem(item));
    if (mode === 'append') {
      const existing = extractCourseDraftList(rawDraft);
      const merged = [...existing, ...incoming];
      // Collapse existing + extra imported cards so the first newly imported card opens cleanly.
      setCollapsedKeys(new Set([...existing.map((c) => c._key), ...incoming.slice(1).map((c) => c._key)]));
      setRawDraft({ courses: merged });
    } else {
      runtimesRef.current.clear();
      // When multiple courses are imported, collapse cards 2..N so the page stays compact and scannable.
      setCollapsedKeys(new Set(incoming.slice(1).map((c) => c._key)));
      setRawDraft({ courses: incoming });
    }
    setImportResult(null);
  }

  function validateCourseEntry(item, idx) {
    const labelPrefix = courseList.length > 1 ? `Kursus #${idx + 1}: ` : '';
    const runtime = runtimesRef.current.get(item._key) || {};
    const effectivePublishMode = !isAdmin && item.publishMode === 'publish_now' ? 'draft' : item.publishMode || 'draft';
    const cleanCourseCode = String(item.courseCode || '')
      .trim()
      .toUpperCase();
    const cleanTitle = String(item.title || '').trim();

    if (cleanCourseCode.length < 2) {
      return {
        warning: {
          title: `${labelPrefix}Kode Kursus Wajib Diisi`,
          text: 'Masukkan kode kursus minimal 2 karakter (atau klik tombol Generate).',
        },
      };
    }
    if (cleanTitle.length < 2) {
      return {
        warning: { title: `${labelPrefix}Judul Kursus Wajib Diisi`, text: 'Masukkan judul kursus minimal 2 karakter.' },
      };
    }
    if (item.enrollmentScope === 'specific' && !(item.targetStudentNpks || []).length) {
      return {
        warning: {
          title: `${labelPrefix}Pilih Student`,
          text: 'Pilih minimal satu student untuk enrollment Specific.',
        },
      };
    }

    const materialFiles = runtime.materialFiles || {};
    const prep = prepareCourseSessionsForSubmit(item.sessions || [], materialFiles);
    if (prep.warning) {
      return { warning: { title: `${labelPrefix}${prep.warning.title}`, text: prep.warning.text } };
    }

    const completeness = runtime.contentCompleteness;
    if (effectivePublishMode !== 'draft' && completeness && !completeness.isComplete) {
      return {
        warning: {
          title: `${labelPrefix}Konten Wajib Course Belum Lengkap`,
          text: `Wajib melengkapi komponen berikut sebelum mengirim ke Reviewer atau mempublikasikan course:\n• ${completeness.missing.join('\n• ')}\n\nAtau pilih "Simpan sebagai Draft" terlebih dahulu.`,
        },
      };
    }
    if (effectivePublishMode === 'submit_review' && !item.reviewerEmail) {
      return {
        warning: {
          title: `${labelPrefix}Pilih Reviewer`,
          text: 'Pilih akun Reviewer tujuan sebelum mengajukan review kursus.',
        },
      };
    }

    return {
      payload: {
        courseCode: cleanCourseCode,
        title: cleanTitle,
        category: item.category || 'Wajib',
        targetDivision: item.targetDivision,
        trainerNpk: String(item.trainerNpk || '').trim(),
        description: String(item.description || '').trim(),
        enrollmentScope: item.enrollmentScope,
        targetStudentNpks: item.targetStudentNpks || [],
        coverFile: runtime.coverFile || null,
        preparedSessions: prep.preparedSessions,
        materialFiles,
        effectivePublishMode,
        reviewerEmail: item.reviewerEmail,
        reviewComment: item.reviewComment,
        totalPreparedMaterials: prep.preparedSessions.reduce((sum, s) => sum + s.materials.length, 0),
      },
    };
  }

  function collectValidatedCourseEntries() {
    const seenCodes = new Set();
    const validatedEntries = [];
    for (let i = 0; i < courseList.length; i += 1) {
      const check = validateCourseEntry(courseList[i], i);
      if (check.warning) {
        setCollapsedKeys((prev) => {
          const next = new Set(prev);
          next.delete(courseList[i]._key);
          return next;
        });
        void showAlert.warning(check.warning.title, check.warning.text);
        return null;
      }
      if (seenCodes.has(check.payload.courseCode)) {
        void showAlert.warning(
          'Kode Kursus Duplikat',
          `Kode "${check.payload.courseCode}" dipakai lebih dari satu form. Gunakan kode unik untuk setiap kursus.`
        );
        return null;
      }
      seenCodes.add(check.payload.courseCode);
      validatedEntries.push({ key: courseList[i]._key, payload: check.payload });
    }
    return validatedEntries;
  }

  async function createAllCourses(event) {
    event.preventDefault();
    const validatedEntries = collectValidatedCourseEntries();
    if (!validatedEntries) return;

    setBusy(true);
    setError('');
    const succeededKeys = new Set();
    try {
      const lastCreated = await submitCoursesSequentially(validatedEntries, succeededKeys);

      clearDraft();
      runtimesRef.current.forEach((rt) => rt?.resetFiles?.());
      runtimesRef.current.clear();

      if (validatedEntries.length === 1 && lastCreated) {
        if (
          lastCreated.effectivePublishMode === 'submit_review' &&
          lastCreated.reviewSendResult &&
          !lastCreated.reviewSendResult.emailSent
        ) {
          void showAlert.warning(
            'Course Dibuat, Email Reviewer Gagal Terkirim',
            `Course "${lastCreated.title}" sudah masuk antrean portal Reviewer, namun email ke ${lastCreated.reviewerEmail} GAGAL dikirim: ${lastCreated.reviewSendResult.emailDelivery?.error || 'Periksa alamat email reviewer & konfigurasi SMTP.'}`
          );
        } else {
          const successMsg = formatCreateCourseSuccessMsg({
            effectivePublishMode: lastCreated.effectivePublishMode,
            cleanTitle: lastCreated.title,
            totalPreparedMaterials: lastCreated.totalPreparedMaterials,
            reviewerEmail: lastCreated.reviewerEmail,
          });
          void showAlert.success('Course Berhasil Dibuat', successMsg);
        }
        void navigate(`/courses/view/${lastCreated.publicId}`);
      } else {
        void showAlert.success(
          'Semua Kursus Berhasil Dibuat',
          `${succeededKeys.size} kursus beserta seluruh sesi, materi, dan evaluasinya berhasil disimpan.`
        );
        void navigate('/courses');
      }
    } catch (err) {
      if (succeededKeys.size > 0) {
        setRawDraft((prev) => ({ courses: extractCourseDraftList(prev).filter((c) => !succeededKeys.has(c._key)) }));
        succeededKeys.forEach((k) => runtimesRef.current.delete(k));
        setError(`${succeededKeys.size} kursus berhasil disimpan, namun gagal pada kursus berikutnya: ${err.message}`);
        void showAlert.error(
          'Sebagian Kursus Gagal Disimpan',
          `${succeededKeys.size} kursus sudah tersimpan. Perbaiki kursus yang tersisa lalu coba lagi.\n\nError: ${err.message}`
        );
      } else {
        setError(err.message);
        void showAlert.error('Gagal Membuat Course', err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function resetAllDrafts() {
    clearDraft();
    runtimesRef.current.forEach((rt) => rt?.resetFiles?.());
    runtimesRef.current.clear();
    setCollapsedKeys(new Set());
    try {
      const res = await api('/courses/next-code');
      if (res?.code) {
        setRawDraft({ courses: [makeCourseDraftItem({ courseCode: res.code })] });
        return;
      }
    } catch {
      /* keep empty draft if offline */
    }
    setRawDraft(createInitialBatchDraft());
  }

  if (!canCreateCourse) return null;

  const firstEffectiveMode =
    !isAdmin && courseList[0]?.publishMode === 'publish_now' ? 'draft' : courseList[0]?.publishMode || 'draft';
  const { footerHint, buttonLabel } = getPublishFooterInfo({
    courseCount: courseList.length,
    effectivePublishMode: firstEffectiveMode,
    isComplete: firstCourseComplete,
  });

  return (
    <div className="w-full max-w-none min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Manajemen Pembelajaran"
        title="Buat Kursus Baru"
        description="Lengkapi satu atau beberapa kursus sekaligus, atau impor banyak kursus dari template Excel."
        actionsAlign="end"
        actions={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              icon={<Download className="size-3.5" />}
              onClick={() =>
                downloadCourseTemplateXlsx({
                  departments,
                  trainers,
                  nextCourseCode: firstCourseCode,
                })
              }
            >
              Unduh Template Excel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={importBusy}
              icon={<Upload className="size-3.5" />}
              onClick={() => courseImportRef.current?.click()}
            >
              {importBusy ? 'Memproses…' : 'Import Excel'}
            </Button>
            <input
              ref={courseImportRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleImportCourse}
              className="sr-only"
            />
            {hasSavedDraft && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-dls-action-ignore="true"
                icon={<RotateCcw className="size-3.5" />}
                onClick={() => void resetAllDrafts()}
                title="Hapus draft tersimpan dan reset form"
              >
                Reset Draft
              </Button>
            )}
          </>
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

      {importResult && (
        <section
          className={`rounded-xl border px-4 py-3 ${importResult.errors ? 'border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40' : 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/30'}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <FileSpreadsheet
                className={`mt-0.5 size-4 shrink-0 ${importResult.errors ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'}`}
              />
              <div className="min-w-0 text-sm">
                {importResult.errors ? (
                  <>
                    <p className="font-bold text-red-800 dark:text-red-200">Periksa template Excel</p>
                    <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-red-800 dark:text-red-200">
                      {importResult.errors.slice(0, 12).map((item, i) => (
                        <li key={`${i}-${item}`}>{item}</li>
                      ))}
                    </ul>
                    {importResult.errors.length > 12 && (
                      <p className="mt-1 text-xs">dan {importResult.errors.length - 12} kesalahan lainnya.</p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="font-bold text-emerald-800 dark:text-emerald-200">
                      Data siap dimuat: {importResult.summary}
                    </p>
                    <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-200">
                      Setiap kursus akan tampil sebagai card minimalis yang bisa langsung dibuka &amp; diedit.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {importResult.courses.slice(0, 6).map((c, idx) => (
                        <span
                          key={`${c.courseCode || idx}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-300/70 bg-white/80 px-2 py-0.5 text-[11px] font-medium text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-100"
                        >
                          <span className="font-mono font-bold">{c.courseCode || `#${idx + 1}`}</span>
                          <span className="max-w-44 truncate">{c.title || 'Tanpa judul'}</span>
                        </span>
                      ))}
                      {importResult.courses.length > 6 && (
                        <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                          +{importResult.courses.length - 6} lainnya
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(courseList.length > 1 || Boolean(courseList[0]?.title?.trim())) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          icon={<Plus className="size-3.5" />}
                          onClick={() => applyImportedCourses('append')}
                        >
                          Tambahkan (+{importResult.courses.length} Card)
                        </Button>
                      )}
                      <Button type="button" size="sm" onClick={() => applyImportedCourses('replace')}>
                        Muat ke Form
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setImportResult(null)}
              aria-label="Tutup ringkasan impor"
              className="rounded p-1 text-muted hover:bg-black/5"
            >
              <X className="size-4" />
            </button>
          </div>
        </section>
      )}

      <form data-persist-managed="true" onSubmit={createAllCourses} className="space-y-4">
        {courseList.length > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline/60 bg-surface-lowest px-4 py-2.5 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
            <p className="text-xs font-semibold text-on-surface-variant">
              Daftar Kursus (<span className="font-mono font-bold tabular-nums text-primary">{courseList.length}</span>{' '}
              form)
            </p>
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={() => {
                const allCollapsed = courseList.every((c) => collapsedKeys.has(c._key));
                setCollapsedKeys(allCollapsed ? new Set() : new Set(courseList.map((c) => c._key)));
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#242424]"
            >
              <ChevronsUpDown className="size-3.5" />
              <span>
                {courseList.every((c) => collapsedKeys.has(c._key)) ? 'Buka Semua Card' : 'Ringkas Semua Card'}
              </span>
            </button>
          </div>
        )}

        <div className={courseList.length > 1 ? 'space-y-3' : 'space-y-6'}>
          {courseList.map((courseItem, idx) => (
            <CourseDraftFormCard
              key={courseItem._key}
              index={idx}
              totalCourses={courseList.length}
              courseDraft={courseItem}
              isExpanded={!collapsedKeys.has(courseItem._key)}
              onToggleExpand={toggleExpandCourse}
              onChangeDraft={updateCourseDraft}
              onDuplicate={duplicateCourseForm}
              onRemove={removeCourseForm}
              onRegisterRuntime={registerRuntime}
              departments={departments}
              trainers={trainers}
              reviewers={reviewers}
              loading={loading}
              isAdmin={isAdmin}
              canAssignTrainer={canAssignTrainer}
              showBatchHeader={courseList.length > 1}
            />
          ))}
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-outline/75 bg-surface-lowest px-4 py-4 shadow-2xs lg:flex-row lg:items-center lg:justify-between sm:px-6 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
          <p className="text-xs text-muted">{footerHint}</p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              to="/courses"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-outline bg-surface-lowest px-4 text-sm font-semibold text-on-surface transition hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:hover:bg-[#242424]"
            >
              Batal
            </Link>
            <button
              type="button"
              data-dls-action-ignore="true"
              disabled={busy}
              onClick={() => void addAnotherCourseForm()}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-primary/60 bg-primary/[0.04] px-4 text-sm font-semibold text-primary transition hover:border-primary hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-500/60 dark:bg-red-950/20 dark:text-red-300 dark:hover:bg-red-950/40"
            >
              <Plus className="size-4" />
              <span>Tambah Kursus Lagi?</span>
            </button>
            <Button
              type="submit"
              disabled={busy}
              loading={busy}
              icon={<Plus className="size-4" />}
              className="w-full sm:w-auto sm:min-w-56"
            >
              {buttonLabel}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
