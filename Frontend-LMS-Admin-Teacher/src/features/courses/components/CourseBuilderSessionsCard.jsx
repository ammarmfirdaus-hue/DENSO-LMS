import { useState } from 'react';
import PropTypes from 'prop-types';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import SessionTreeBranch from './course-detail/SessionTreeBranch';
import { TYPE_ICON } from '../utils/courseDetailUtils';

// Strips HTML tags linearly (avoids regex backtracking alerts) for compact material preview snippets.
function stripHtmlPreview(raw = '') {
  const input = String(raw || '');
  let out = '';
  let insideTag = false;
  for (const ch of input) {
    if (ch === '<') {
      insideTag = true;
      out += ' ';
    } else if (ch === '>') {
      insideTag = false;
    } else if (!insideTag) {
      out += ch;
    }
  }
  return out.replaceAll(/\s+/g, ' ').trim().slice(0, 140);
}

function resolveBuilderCatBadgeClass(isPretest, isPosttest) {
  if (isPretest) {
    return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200';
  }
  if (isPosttest) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200';
  }
  return 'border-[#cfd8e3] bg-[#e8eef5] text-[#173e67] dark:border-[#2c5282]/50 dark:bg-[#2c5282]/20 dark:text-[#93c5fd]';
}

function resolveBuilderPreviewText(mat, attachedFile) {
  if (mat.type === 'text') return stripHtmlPreview(mat.content);
  if (mat.type === 'link') return mat.content;
  if (attachedFile) return `File terlampir: ${attachedFile.name}`;
  return mat.content || '';
}

function BuilderSessionHeaderControls({
  sess,
  isPretest,
  isPosttest,
  isDraftSess,
  qCount,
  canDelete,
  onOpenEditSession,
  onToggleSessionStatus,
  onOpenQuizModal,
  onOpenMaterialModal,
  onRemoveSession,
}) {
  if (isPretest) {
    return (
      <>
        <Button
          type="button"
          size="sm"
          variant="outline"
          icon={<Pencil className="size-3.5" />}
          title="Edit judul atau kategori sesi"
          aria-label={`Edit sesi ${sess.title}`}
          onClick={() => onOpenEditSession(sess)}
          className="!w-8 !px-0"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onToggleSessionStatus(sess.key, isDraftSess ? 'active' : 'draft')}
        >
          {isDraftSess ? 'Aktifkan' : 'Jadikan Draft'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="primary"
          icon={<HelpCircle className="size-3.5" />}
          onClick={() => onOpenQuizModal(sess.key)}
        >
          Kelola Soal Pretest ({qCount})
        </Button>
        {canDelete && (
          <Button
            type="button"
            size="sm"
            variant="danger"
            icon={<Trash2 className="size-3.5" />}
            title="Hapus sesi"
            aria-label={`Hapus sesi ${sess.title}`}
            onClick={() => onRemoveSession(sess.key)}
            className="!w-8 !px-0"
          />
        )}
      </>
    );
  }
  if (isPosttest) {
    return (
      <>
        <Button
          type="button"
          size="sm"
          variant="outline"
          icon={<Pencil className="size-3.5" />}
          title="Edit judul atau kategori sesi"
          aria-label={`Edit sesi ${sess.title}`}
          onClick={() => onOpenEditSession(sess)}
          className="!w-8 !px-0"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onToggleSessionStatus(sess.key, isDraftSess ? 'active' : 'draft')}
        >
          {isDraftSess ? 'Aktifkan' : 'Jadikan Draft'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="primary"
          icon={<ClipboardCheck className="size-3.5" />}
          onClick={() => onOpenQuizModal(sess.key)}
        >
          Kelola Soal Post Test ({qCount})
        </Button>
        {canDelete && (
          <Button
            type="button"
            size="sm"
            variant="danger"
            icon={<Trash2 className="size-3.5" />}
            title="Hapus sesi"
            aria-label={`Hapus sesi ${sess.title}`}
            onClick={() => onRemoveSession(sess.key)}
            className="!w-8 !px-0"
          />
        )}
      </>
    );
  }
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        icon={<Pencil className="size-3.5" />}
        title="Edit judul atau kategori sesi"
        aria-label={`Edit sesi ${sess.title}`}
        onClick={() => onOpenEditSession(sess)}
        className="!w-8 !px-0"
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => onToggleSessionStatus(sess.key, isDraftSess ? 'active' : 'draft')}
      >
        {isDraftSess ? 'Aktifkan' : 'Jadikan Draft'}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        icon={<ClipboardCheck className="size-3.5" />}
        onClick={() => onOpenQuizModal(sess.key)}
      >
        {qCount > 0 ? `Quiz Modul (${qCount})` : '+ Quiz Modul'}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="primary"
        icon={<Plus className="size-3.5" />}
        onClick={() => onOpenMaterialModal(sess.key, null)}
      >
        Tambah Konten
      </Button>
      {canDelete && (
        <Button
          type="button"
          size="sm"
          variant="danger"
          icon={<Trash2 className="size-3.5" />}
          title="Hapus sesi"
          aria-label={`Hapus sesi ${sess.title}`}
          onClick={() => onRemoveSession(sess.key)}
          className="!w-8 !px-0"
        />
      )}
    </>
  );
}

BuilderSessionHeaderControls.propTypes = {
  sess: PropTypes.object.isRequired,
  isPretest: PropTypes.bool,
  isPosttest: PropTypes.bool,
  isDraftSess: PropTypes.bool,
  qCount: PropTypes.number.isRequired,
  canDelete: PropTypes.bool,
  onOpenEditSession: PropTypes.func.isRequired,
  onToggleSessionStatus: PropTypes.func.isRequired,
  onOpenQuizModal: PropTypes.func.isRequired,
  onOpenMaterialModal: PropTypes.func.isRequired,
  onRemoveSession: PropTypes.func.isRequired,
};

function BuilderSessionBody({
  sess,
  sIdx,
  courseTitle,
  isEvalSession,
  isPosttest,
  catMeta,
  isDraftSess,
  qCount,
  kkm,
  mats,
  materialFiles,
  onOpenQuizModal,
  onOpenMaterialModal,
  onRemoveMaterial,
  onMoveMaterial,
}) {
  if (isEvalSession) {
    const draftStateText = isDraftSess ? 'draft' : 'aktif';
    const kkmSuffix = isPosttest ? ` (KKM ${kkm})` : '';
    const evalSummaryText =
      qCount > 0
        ? `${catMeta.label} ${draftStateText} dengan ${qCount} soal${kkmSuffix}.`
        : `Belum ada soal ${catMeta.label}. Klik "Kelola Soal ${catMeta.label}" di atas untuk menambahkan soal atau import Excel.`;
    return (
      <SessionTreeBranch centered>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline/55 bg-surface-lowest px-4 py-3.5 text-sm shadow-2xs dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
          <p className="text-xs text-muted">{evalSummaryText}</p>
          <Button type="button" size="xs" variant="outline" onClick={() => onOpenQuizModal(sess.key)}>
            {qCount > 0 ? 'Lihat / Edit Soal' : 'Atur Soal'}
          </Button>
        </div>
      </SessionTreeBranch>
    );
  }
  if (!mats.length) {
    return (
      <SessionTreeBranch centered>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-outline/60 bg-surface-lowest px-4 py-3.5 text-xs text-muted dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
          <p>
            Belum ada konten materi pada sesi ini. Klik <strong>Tambah Konten</strong> untuk menambahkan teks, video,
            atau dokumen.
          </p>
          <Button
            type="button"
            size="xs"
            variant="outline"
            icon={<Plus className="size-3.5" />}
            onClick={() => onOpenMaterialModal(sess.key, null)}
          >
            Tambah Konten
          </Button>
        </div>
      </SessionTreeBranch>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {mats.map((mat, mIdx) => {
        const attachedFile = materialFiles[mat.key] || null;
        const previewText = resolveBuilderPreviewText(mat, attachedFile);
        const IconComp = TYPE_ICON[mat.type] || FileText;
        const minRead = Number(mat.minReadMinutes ?? 1);
        const timerText = minRead > 0 ? `${minRead} menit baca` : 'Tanpa timer';

        return (
          <SessionTreeBranch key={mat.key} hasNext={mIdx < mats.length - 1}>
            <div className="flex flex-col gap-3 rounded-xl border border-outline/55 bg-surface-lowest px-4 py-3.5 shadow-2xs transition hover:border-primary/35 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e2e2e] dark:bg-[#1a1a1a] dark:hover:border-red-900/60">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                {mats.length > 1 && (
                  <div className="flex flex-col items-center gap-0.5 pt-0.5 text-muted">
                    <button
                      type="button"
                      disabled={mIdx <= 0}
                      onClick={() => onMoveMaterial(sess.key, mIdx, -1)}
                      title="Naikkan urutan materi"
                      aria-label={`Naikkan urutan ${mat.title}`}
                      className="grid size-6 cursor-pointer place-items-center rounded hover:bg-surface-container disabled:opacity-30"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={mIdx >= mats.length - 1}
                      onClick={() => onMoveMaterial(sess.key, mIdx, 1)}
                      title="Turunkan urutan materi"
                      aria-label={`Turunkan urutan ${mat.title}`}
                      className="grid size-6 cursor-pointer place-items-center rounded hover:bg-surface-container disabled:opacity-30"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                  </div>
                )}
                <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-outline/40 bg-surface-low text-secondary dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#dedede]">
                  <IconComp className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-muted">
                    {courseTitle || 'Course Baru'} &rsaquo; Sesi {sIdx + 1}: {sess.title} &rsaquo; Materi {mIdx + 1}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-on-surface">{mat.title}</h4>
                    <span className="rounded-md bg-surface-low px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase text-on-surface-variant ring-1 ring-outline/50 dark:bg-[#242424] dark:text-[#b8b8b8]">
                      {mat.type}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                      <Clock className="size-3" />
                      {timerText}
                    </span>
                  </div>
                  {previewText && <p className="mt-1 truncate text-xs text-muted">{previewText}</p>}
                </div>
              </div>
              <div className="flex shrink-0 items-center justify-end gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="info"
                  icon={<Eye className="size-3.5" />}
                  title="Lihat / Edit detail materi"
                  onClick={() => onOpenMaterialModal(sess.key, mat)}
                >
                  Detail
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  icon={<Trash2 className="size-3.5" />}
                  title="Hapus materi"
                  aria-label={`Hapus materi ${mat.title}`}
                  onClick={() => onRemoveMaterial(sess.key, mat.key)}
                  className="!w-8 !px-0"
                />
              </div>
            </div>
          </SessionTreeBranch>
        );
      })}
    </div>
  );
}

BuilderSessionBody.propTypes = {
  sess: PropTypes.object.isRequired,
  sIdx: PropTypes.number.isRequired,
  courseTitle: PropTypes.string,
  isEvalSession: PropTypes.bool,
  isPosttest: PropTypes.bool,
  catMeta: PropTypes.object.isRequired,
  isDraftSess: PropTypes.bool,
  qCount: PropTypes.number.isRequired,
  kkm: PropTypes.number.isRequired,
  mats: PropTypes.array.isRequired,
  materialFiles: PropTypes.object.isRequired,
  onOpenQuizModal: PropTypes.func.isRequired,
  onOpenMaterialModal: PropTypes.func.isRequired,
  onRemoveMaterial: PropTypes.func.isRequired,
  onMoveMaterial: PropTypes.func.isRequired,
};

// Collapsible course-builder session list with |__> tree connectors matching Course Detail UI.
export default function CourseBuilderSessionsCard({
  courseTitle,
  sessions,
  filledMaterialCount,
  contentCompleteness,
  sessionCategories,
  materialFiles,
  normalizeQuizQuestions,
  onOpenAddSession,
  onOpenEditSession,
  onToggleSessionStatus,
  onRemoveSession,
  onOpenQuizModal,
  onOpenMaterialModal,
  onRemoveMaterial,
  onMoveMaterial,
}) {
  const [collapsedKeys, setCollapsedKeys] = useState(() => new Set());

  const allExpanded = sessions.length > 0 && sessions.every((s) => !collapsedKeys.has(s.key));
  const checkItems = [
    { label: 'Teacher Pengampu', ok: contentCompleteness.hasTeacher },
    { label: 'Pretest (Sesi + Soal)', ok: contentCompleteness.hasPretest },
    { label: 'Modul / Materi', ok: contentCompleteness.hasModuleMaterial },
    { label: 'Post Test (Sesi + Soal)', ok: contentCompleteness.hasPostTest },
    { label: 'Total Skor Soal = 100', ok: contentCompleteness.scoresExact100 },
  ];
  const passedChecks = checkItems.filter((item) => item.ok).length;

  function toggleSessionExpanded(sessionKey) {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(sessionKey)) next.delete(sessionKey);
      else next.add(sessionKey);
      return next;
    });
  }

  function toggleAllSessions() {
    if (allExpanded) {
      setCollapsedKeys(new Set(sessions.map((s) => s.key)));
    } else {
      setCollapsedKeys(new Set());
    }
  }

  return (
    <Card
      title="Sesi & Materi Course"
      subtitle="Kelola daftar sesi, klik header sesi untuk buka/tutup hierarki materi |__>, dan atur Pretest, Quiz Modul, serta Post Test."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-outline/70 bg-surface-low px-3 py-1 text-[11px] font-semibold text-muted dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8]">
            {sessions.length} Sesi · {filledMaterialCount} Materi
          </span>
          {sessions.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-dls-action-ignore="true"
              icon={allExpanded ? <ChevronsDownUp className="size-4" /> : <ChevronsUpDown className="size-4" />}
              onClick={toggleAllSessions}
            >
              {allExpanded ? 'Tutup Semua' : 'Buka Semua'}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="primary"
            icon={<Plus className="size-3.5" />}
            onClick={() => onOpenAddSession('modul')}
          >
            Tambah Sesi Baru
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Completeness readiness banner */}
        <div
          className={`rounded-xl border px-4 py-3.5 text-xs ${
            contentCompleteness.isComplete
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-200'
              : 'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 font-bold">
              {contentCompleteness.isComplete ? (
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertCircle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              )}
              <span>
                {contentCompleteness.isComplete
                  ? 'Kelengkapan Konten Wajib Terpenuhi (Siap Review / Publikasi)'
                  : 'Syarat Wajib Sebelum Kirim ke Reviewer / Publikasi:'}
              </span>
            </p>
            <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-bold tabular-nums dark:bg-[#1a1a1a]/80">
              {passedChecks} / {checkItems.length} syarat
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {checkItems.map((item) => (
              <span
                key={item.label}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  item.ok
                    ? 'border-emerald-300 bg-white text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-amber-300 bg-white text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                }`}
              >
                {item.ok ? (
                  <CheckCircle2 className="size-3 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                )}
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Session accordion list with |__> tree connectors */}
        <div className="space-y-4">
          {sessions.map((sess, sIdx) => {
            const sCat = sess.sessionCategory || 'modul';
            const catMeta = sessionCategories.find((c) => c.id === sCat) || sessionCategories[1];
            const isPretest = sCat === 'pretest';
            const isPosttest = sCat === 'posttest';
            const isEvalSession = isPretest || isPosttest;
            const isDraftSess = sess.status === 'draft';
            const qCount = normalizeQuizQuestions(sess.quiz?.questions).length;
            const kkm = Number(sess.quiz?.passingScore ?? 75);
            const mats = sess.materials || [];
            const isExpanded = !collapsedKeys.has(sess.key);
            const panelId = `create-session-panel-${sess.key}`;
            const catBadgeClass = resolveBuilderCatBadgeClass(isPretest, isPosttest);
            const quizSuffix = qCount > 0 ? ` · ${qCount} soal Quiz Modul` : '';
            const sessionSubLabel =
              sCat === 'modul' ? `${mats.length} konten materi${quizSuffix}` : `${qCount} soal ${catMeta.label}`;

            return (
              <article
                key={sess.key}
                className="overflow-hidden rounded-xl border border-outline bg-white shadow-xs transition-colors hover:border-outline/90 dark:border-[#2e2e2e] dark:bg-[#1a1a1a] dark:hover:border-[#3f3f3f]"
              >
                <div
                  className={`flex flex-col gap-3 px-4 py-3.5 transition-colors sm:px-5 sm:py-4 lg:flex-row lg:items-center lg:justify-between ${
                    isExpanded
                      ? 'border-b border-outline/60 bg-[#f8f7f5] dark:border-[#2e2e2e] dark:bg-[#242424]/60'
                      : 'bg-white hover:bg-[#f8f7f5]/70 dark:bg-[#1a1a1a] dark:hover:bg-[#242424]/40'
                  }`}
                >
                  <button
                    type="button"
                    data-dls-action-ignore="true"
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    onClick={() => toggleSessionExpanded(sess.key)}
                    className="group flex min-w-0 flex-1 cursor-pointer appearance-none items-center gap-3 border-0 bg-transparent p-0 text-left focus:outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-sm font-extrabold text-[#b9141b] ring-1 ring-primary/15 dark:bg-red-950/50 dark:text-red-300">
                      {String(sIdx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-on-surface transition-colors group-hover:text-primary sm:text-base dark:group-hover:text-red-400">
                          {sess.title}
                        </h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${catBadgeClass}`}
                        >
                          {catMeta.label}
                        </span>
                        <span
                          title={
                            isDraftSess
                              ? 'Status: Draft (disembunyikan dari Reviewer & Student)'
                              : 'Status: Aktif (Siap Review)'
                          }
                          aria-label={isDraftSess ? 'Draft' : 'Aktif (Siap Review)'}
                          className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full border ${
                            isDraftSess
                              ? 'border-outline bg-surface-low text-muted dark:border-[#3f3f3f] dark:bg-[#2a2a2a] dark:text-[#b8b8b8]'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200'
                          }`}
                        >
                          {isDraftSess ? (
                            <EyeOff className="size-3.5" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          )}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">{sessionSubLabel}</p>
                    </div>
                    <span
                      aria-hidden="true"
                      className="grid size-8 shrink-0 place-items-center rounded-lg border border-outline/70 bg-white text-muted transition-colors group-hover:border-primary/40 group-hover:text-primary lg:hidden dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8]"
                    >
                      <ChevronDown
                        className={`size-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </span>
                  </button>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 lg:pl-2">
                    <BuilderSessionHeaderControls
                      sess={sess}
                      isPretest={isPretest}
                      isPosttest={isPosttest}
                      isDraftSess={isDraftSess}
                      qCount={qCount}
                      canDelete={sessions.length > 1}
                      onOpenEditSession={onOpenEditSession}
                      onToggleSessionStatus={onToggleSessionStatus}
                      onOpenQuizModal={onOpenQuizModal}
                      onOpenMaterialModal={onOpenMaterialModal}
                      onRemoveSession={onRemoveSession}
                    />
                    <button
                      type="button"
                      data-dls-action-ignore="true"
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      aria-label={isExpanded ? `Sembunyikan konten ${sess.title}` : `Tampilkan konten ${sess.title}`}
                      title={isExpanded ? 'Sembunyikan konten sesi' : 'Tampilkan konten sesi'}
                      onClick={() => toggleSessionExpanded(sess.key)}
                      className="hidden size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-outline/70 bg-white text-muted transition-colors hover:border-primary/40 hover:text-primary lg:ml-0.5 lg:grid dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8] dark:hover:border-red-500/40 dark:hover:text-red-400"
                    >
                      <ChevronDown
                        className={`size-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div
                    id={panelId}
                    className="bg-surface-low/30 px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4 dark:bg-[#141414]/40"
                  >
                    <BuilderSessionBody
                      sess={sess}
                      sIdx={sIdx}
                      courseTitle={courseTitle}
                      isEvalSession={isEvalSession}
                      isPosttest={isPosttest}
                      catMeta={catMeta}
                      isDraftSess={isDraftSess}
                      qCount={qCount}
                      kkm={kkm}
                      mats={mats}
                      materialFiles={materialFiles}
                      onOpenQuizModal={onOpenQuizModal}
                      onOpenMaterialModal={onOpenMaterialModal}
                      onRemoveMaterial={onRemoveMaterial}
                      onMoveMaterial={onMoveMaterial}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

CourseBuilderSessionsCard.propTypes = {
  courseTitle: PropTypes.string,
  sessions: PropTypes.array.isRequired,
  filledMaterialCount: PropTypes.number.isRequired,
  contentCompleteness: PropTypes.object.isRequired,
  sessionCategories: PropTypes.array.isRequired,
  materialFiles: PropTypes.object.isRequired,
  normalizeQuizQuestions: PropTypes.func.isRequired,
  onOpenAddSession: PropTypes.func.isRequired,
  onOpenEditSession: PropTypes.func.isRequired,
  onToggleSessionStatus: PropTypes.func.isRequired,
  onRemoveSession: PropTypes.func.isRequired,
  onOpenQuizModal: PropTypes.func.isRequired,
  onOpenMaterialModal: PropTypes.func.isRequired,
  onRemoveMaterial: PropTypes.func.isRequired,
  onMoveMaterial: PropTypes.func.isRequired,
};
