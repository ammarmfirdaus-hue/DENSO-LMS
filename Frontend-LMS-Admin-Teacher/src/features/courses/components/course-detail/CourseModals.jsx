import PropTypes from 'prop-types';
import { CheckCircle2, ClipboardCheck, Layers, Plus, Save } from 'lucide-react';
import Button from '../../../../components/Button';
import Modal from '../../../../components/Modal';
import EditMaterialModal from '../../../materials/EditMaterialModal';
import FinalMaterialDetailModal from '../../../materials/FinalMaterialDetailModal';
import SubmitMaterialModal from '../../../materials/SubmitMaterialModal';
import PostTestEditor from '../../../quizzes/components/PostTestEditor';
import { INPUT_CLASS } from '../../utils/courseDetailUtils';

// Aggregates all Course Detail modal dialogs: add session, module quiz/pretest, material CRUD, and admin rejection.
export default function CourseModals({
  id,
  detail,
  busy,
  showAddSessionModal,
  setShowAddSessionModal,
  addSession,
  editingSession,
  setEditingSession,
  updateSession,
  hasPretestSession,
  hasPosttestSession,
  newSessionCategory,
  setNewSessionCategory,
  newSessionStatus,
  setNewSessionStatus,
  moduleQuizModalSession,
  setModuleQuizModalSession,
  moduleQuizDraft,
  setModuleQuizDraft,
  saveModuleQuiz,
  submitModalSession,
  setSubmitModalSession,
  editingSubmission,
  setEditingSubmission,
  selectedDetailMaterial,
  setSelectedDetailMaterial,
  deleteFinalMaterial,
  canDeleteAny,
  rejectingSubmission,
  setRejectingSubmission,
  rejectComment,
  setRejectComment,
  handleAdminReject,
  setNotice,
  load,
}) {
  const isPretestModal = String(moduleQuizModalSession?.session_category || '').toLowerCase() === 'pretest';
  const modalEvalLabel = isPretestModal ? 'Pretest' : 'Quiz Modul';

  return (
    <>
      {/* Add new session modal */}
      <Modal
        isOpen={showAddSessionModal}
        onClose={() => setShowAddSessionModal(false)}
        title="Tambah Sesi Baru"
        subtitle="Pilih kategori sesi (Pretest, Modul, atau Posttest) dan lengkapi judul pertemuan."
        maxWidth="2xl"
      >
        <form onSubmit={addSession} data-persist-form="true" className="space-y-5">
          <div>
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
              1. Kategori Sesi <span className="text-red-600">*</span>
            </span>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  id: 'pretest',
                  label: 'Pretest',
                  desc: 'Evaluasi awal sebelum materi modul dimulai.',
                  Icon: ClipboardCheck,
                },
                {
                  id: 'modul',
                  label: 'Modul',
                  desc: 'Sesi pembelajaran inti berisi materi & quiz modul.',
                  Icon: Layers,
                },
                {
                  id: 'posttest',
                  label: 'Posttest',
                  desc: 'Evaluasi akhir setelah seluruh modul selesai.',
                  Icon: CheckCircle2,
                },
              ].map((cat) => {
                const isLimitReached =
                  (cat.id === 'pretest' && hasPretestSession) || (cat.id === 'posttest' && hasPosttestSession);
                const active = !isLimitReached && newSessionCategory === cat.id;
                const Icon = cat.Icon;
                let cardStyleClass =
                  'cursor-pointer border-outline/70 bg-surface-lowest hover:border-primary/40 hover:bg-surface-low/60 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]';
                if (isLimitReached) {
                  cardStyleClass =
                    'cursor-not-allowed border-outline/50 bg-surface-low/60 opacity-60 dark:border-[#2e2e2e] dark:bg-[#242424]/40';
                } else if (active) {
                  cardStyleClass =
                    'cursor-pointer border-primary bg-primary/[0.06] shadow-xs ring-2 ring-primary/20 dark:bg-red-950/30';
                }
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-dls-action-ignore="true"
                    disabled={isLimitReached}
                    onClick={() => {
                      if (!isLimitReached) setNewSessionCategory(cat.id);
                    }}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${cardStyleClass}`}
                  >
                    <span
                      className={`grid size-9 shrink-0 place-items-center rounded-lg ${
                        active ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-[#242424]'
                      }`}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-on-surface">{cat.label}</span>
                        {isLimitReached && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                            Sudah ada (Maks. 1)
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted">{cat.desc}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="new-session-title"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted"
            >
              2. Judul Sesi <span className="text-red-600">*</span>
            </label>
            <input
              id="new-session-title"
              name="title"
              required
              maxLength="200"
              placeholder={
                {
                  pretest: 'Contoh: Pretest Pemahaman Awal K3',
                  posttest: 'Contoh: Posttest Evaluasi Akhir',
                }[newSessionCategory] || 'Contoh: Modul 1: Pengenalan Keselamatan Kerja'
              }
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
              3. Status Sesi <span className="text-red-600">*</span>
            </span>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  id: 'active',
                  label: 'Aktif (Siap Review)',
                  desc: 'Sesi ikut tampil di halaman Reviewer saat course diajukan.',
                },
                {
                  id: 'draft',
                  label: 'Draft',
                  desc: 'Sesi disembunyikan dari Reviewer & Student sampai diaktifkan.',
                },
              ].map((st) => {
                const active = newSessionStatus === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setNewSessionStatus(st.id)}
                    className={`flex cursor-pointer flex-col rounded-xl border p-3.5 text-left transition-all ${
                      active
                        ? 'border-primary bg-primary/[0.06] shadow-xs ring-2 ring-primary/20 dark:bg-red-950/30'
                        : 'border-outline/70 bg-surface-lowest hover:border-primary/40 hover:bg-surface-low/60 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                    }`}
                  >
                    <span className="text-sm font-bold text-on-surface">{st.label}</span>
                    <span className="mt-0.5 text-xs leading-snug text-muted">{st.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-[#2e2e2e]">
            <Button type="button" variant="ghost" onClick={() => setShowAddSessionModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" disabled={busy} loading={busy} icon={<Plus className="size-4" />}>
              Tambah Sesi
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit session modal */}
      <Modal
        isOpen={Boolean(editingSession)}
        onClose={() => setEditingSession?.(null)}
        title="Edit Sesi Pembelajaran"
        subtitle="Perbarui kategori, judul, atau status sesi."
        maxWidth="2xl"
      >
        {editingSession && (
          <form onSubmit={updateSession} data-no-persist="true" className="space-y-5">
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
                1. Kategori Sesi <span className="text-red-600">*</span>
              </span>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  {
                    id: 'pretest',
                    label: 'Pretest',
                    desc: 'Evaluasi awal sebelum materi modul dimulai.',
                    Icon: ClipboardCheck,
                  },
                  {
                    id: 'modul',
                    label: 'Modul',
                    desc: 'Sesi pembelajaran inti berisi materi & quiz modul.',
                    Icon: Layers,
                  },
                  {
                    id: 'posttest',
                    label: 'Posttest',
                    desc: 'Evaluasi akhir setelah seluruh modul selesai.',
                    Icon: CheckCircle2,
                  },
                ].map((cat) => {
                  const origCat = String(editingSession.originalCategory || 'modul').toLowerCase();
                  const isLimitReached =
                    cat.id !== origCat &&
                    ((cat.id === 'pretest' && hasPretestSession) || (cat.id === 'posttest' && hasPosttestSession));
                  const active = editingSession.sessionCategory === cat.id;
                  const Icon = cat.Icon;
                  let cardStyleClass =
                    'cursor-pointer border-outline/70 bg-surface-lowest hover:border-primary/40 hover:bg-surface-low/60 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]';
                  if (isLimitReached) {
                    cardStyleClass =
                      'cursor-not-allowed border-outline/50 bg-surface-low/60 opacity-60 dark:border-[#2e2e2e] dark:bg-[#242424]/40';
                  } else if (active) {
                    cardStyleClass =
                      'cursor-pointer border-primary bg-primary/[0.06] shadow-xs ring-2 ring-primary/20 dark:bg-red-950/30';
                  }
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      data-dls-action-ignore="true"
                      disabled={isLimitReached}
                      onClick={() => setEditingSession((prev) => ({ ...prev, sessionCategory: cat.id }))}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${cardStyleClass}`}
                    >
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-lg ${active ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-[#242424]'}`}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-on-surface">{cat.label}</span>
                          {isLimitReached && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                              Sudah ada
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-muted">{cat.desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-session-title"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted"
              >
                2. Judul Sesi <span className="text-red-600">*</span>
              </label>
              <input
                id="edit-session-title"
                type="text"
                required
                maxLength="200"
                value={editingSession.title}
                onChange={(e) => setEditingSession((prev) => ({ ...prev, title: e.target.value }))}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
                3. Status Sesi <span className="text-red-600">*</span>
              </span>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  {
                    id: 'active',
                    label: 'Aktif (Siap Review)',
                    desc: 'Sesi ikut tampil di halaman Reviewer saat course diajukan.',
                  },
                  {
                    id: 'draft',
                    label: 'Draft',
                    desc: 'Sesi disembunyikan dari Reviewer & Student sampai diaktifkan.',
                  },
                ].map((st) => {
                  const active = editingSession.status === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      data-dls-action-ignore="true"
                      onClick={() => setEditingSession((prev) => ({ ...prev, status: st.id }))}
                      className={`flex cursor-pointer flex-col rounded-xl border p-3.5 text-left transition-all ${
                        active
                          ? 'border-primary bg-primary/[0.06] shadow-xs ring-2 ring-primary/20 dark:bg-red-950/30'
                          : 'border-outline/70 bg-surface-lowest hover:border-primary/40 hover:bg-surface-low/60 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                      }`}
                    >
                      <span className="text-sm font-bold text-on-surface">{st.label}</span>
                      <span className="mt-0.5 text-xs leading-snug text-muted">{st.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-[#2e2e2e]">
              <Button type="button" variant="ghost" onClick={() => setEditingSession(null)}>
                Batal
              </Button>
              <Button type="submit" variant="primary" disabled={busy} loading={busy} icon={<Save className="size-4" />}>
                Simpan Perubahan Sesi
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Module quiz / session pretest editor modal */}
      <Modal
        isOpen={Boolean(moduleQuizModalSession)}
        onClose={() => setModuleQuizModalSession(null)}
        title={moduleQuizModalSession ? `${modalEvalLabel}: ${moduleQuizModalSession.title}` : modalEvalLabel}
        subtitle={
          isPretestModal
            ? 'Kelola soal evaluasi awal sebelum student mempelajari materi modul.'
            : 'Kelola soal latihan atau evaluasi khusus untuk modul/sesi ini.'
        }
        maxWidth="4xl"
      >
        <div
          className="space-y-4"
          data-persist-form={!moduleQuizModalSession?.quiz ? 'true' : undefined}
          data-no-persist={moduleQuizModalSession?.quiz ? 'true' : undefined}
        >
          <PostTestEditor
            value={moduleQuizDraft}
            onChange={setModuleQuizDraft}
            disabled={busy}
            modeLabel={modalEvalLabel}
          />
          <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
            <Button type="button" variant="ghost" onClick={() => setModuleQuizModalSession(null)}>
              Tutup
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={busy}
              loading={busy}
              icon={<Save className="size-4" />}
              onClick={saveModuleQuiz}
            >
              Simpan {modalEvalLabel}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Submit material to session modal */}
      {submitModalSession && (
        <SubmitMaterialModal
          initialCourseId={detail?.course?.course_id || id}
          initialSessionId={String(submitModalSession.session_id)}
          initialCourseTitle={detail?.course?.title || ''}
          initialSessionTitle={submitModalSession.title || ''}
          directCourseMode={true}
          onClose={() => setSubmitModalSession(null)}
          onSuccess={() => {
            load();
          }}
        />
      )}

      {/* Modal Edit Pengajuan */}
      {editingSubmission && (
        <EditMaterialModal
          submission={editingSubmission}
          onClose={() => setEditingSubmission(null)}
          onSuccess={(msg) => {
            setNotice(msg);
            setEditingSubmission(null);
            load();
          }}
        />
      )}

      {/* Published material detail modal */}
      {selectedDetailMaterial && (
        <FinalMaterialDetailModal
          material={selectedDetailMaterial}
          onClose={() => setSelectedDetailMaterial(null)}
          onDelete={deleteFinalMaterial}
          canDelete={canDeleteAny}
        />
      )}

      {/* Modal Penolakan Admin */}
      <Modal
        isOpen={Boolean(rejectingSubmission)}
        onClose={() => setRejectingSubmission(null)}
        title="Tolak Materi & Minta Perbaikan"
        subtitle={
          rejectingSubmission
            ? `Kembalikan "${rejectingSubmission.title}" ke pengaju dengan catatan revisi.`
            : undefined
        }
        maxWidth="lg"
      >
        <form onSubmit={handleAdminReject} data-persist-form="true" className="space-y-4">
          <div>
            <label
              htmlFor="review-reject-reason"
              className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
            >
              Alasan Penolakan / Catatan Perbaikan <span className="text-red-600">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={rejectComment}
              onChange={(e) => setRejectComment(e.target.value)}
              placeholder="Tuliskan bagian yang perlu dilengkapi atau diperbaiki trainer..."
              className="w-full rounded-md border border-outline bg-surface-lowest p-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
            <Button type="button" variant="outline" onClick={() => setRejectingSubmission(null)}>
              Batal
            </Button>
            <Button type="submit" variant="danger" loading={busy} disabled={busy || rejectComment.trim().length < 3}>
              Tolak &amp; Kembalikan
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

CourseModals.propTypes = {
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  detail: PropTypes.object,
  busy: PropTypes.bool,
  showAddSessionModal: PropTypes.bool,
  setShowAddSessionModal: PropTypes.func.isRequired,
  addSession: PropTypes.func.isRequired,
  editingSession: PropTypes.object,
  setEditingSession: PropTypes.func,
  updateSession: PropTypes.func,
  hasPretestSession: PropTypes.bool,
  hasPosttestSession: PropTypes.bool,
  newSessionCategory: PropTypes.string.isRequired,
  setNewSessionCategory: PropTypes.func.isRequired,
  newSessionStatus: PropTypes.string.isRequired,
  setNewSessionStatus: PropTypes.func.isRequired,
  moduleQuizModalSession: PropTypes.object,
  setModuleQuizModalSession: PropTypes.func.isRequired,
  moduleQuizDraft: PropTypes.object,
  setModuleQuizDraft: PropTypes.func.isRequired,
  saveModuleQuiz: PropTypes.func.isRequired,
  submitModalSession: PropTypes.object,
  setSubmitModalSession: PropTypes.func.isRequired,
  editingSubmission: PropTypes.object,
  setEditingSubmission: PropTypes.func.isRequired,
  selectedDetailMaterial: PropTypes.object,
  setSelectedDetailMaterial: PropTypes.func.isRequired,
  deleteFinalMaterial: PropTypes.func.isRequired,
  canDeleteAny: PropTypes.bool,
  rejectingSubmission: PropTypes.object,
  setRejectingSubmission: PropTypes.func.isRequired,
  rejectComment: PropTypes.string.isRequired,
  setRejectComment: PropTypes.func.isRequired,
  handleAdminReject: PropTypes.func.isRequired,
  setNotice: PropTypes.func.isRequired,
  load: PropTypes.func.isRequired,
};
