import PropTypes from 'prop-types';
import { BookOpen, ClipboardList, Download, Mail, Search, Trash2 } from 'lucide-react';
import Button from '../../../../components/Button';
import Modal from '../../../../components/Modal';
import SearchableSelect from '../../../../components/SearchableSelect';
import StatusBadge from '../../../../components/StatusBadge';
import UserAvatar from '../../../../components/UserAvatar';
import { exportGrades, formatDateTimeId } from '../../utils/gradesUtils';

function renderQuizScoreCell(courseRow, totalAttempts, kkm, totalAttemptQs, totalCorrectAns, onOpenQuizAnswers) {
  if (courseRow.quiz_score == null) {
    if (totalAttempts <= 0) return <span className="text-muted">Belum</span>;
    return (
      <button
        type="button"
        data-dls-action-ignore="true"
        onClick={() => onOpenQuizAnswers(courseRow)}
        className="inline-flex cursor-pointer flex-col items-center text-[11px] font-semibold text-amber-700 hover:underline dark:text-amber-300"
      >
        <span>Menunggu Rilis</span>
        {courseRow.avg_raw_score != null && (
          <span className="text-[10px] font-normal text-muted">
            Sementara: {Number(courseRow.avg_raw_score).toLocaleString('id-ID')}
          </span>
        )}
      </button>
    );
  }
  return (
    <button
      type="button"
      data-dls-action-ignore="true"
      onClick={() => onOpenQuizAnswers(courseRow)}
      title="Klik untuk melihat rincian jawaban & pelanggaran"
      className="inline-flex cursor-pointer flex-col items-center hover:opacity-80"
    >
      <span
        className={`font-bold tabular-nums ${courseRow.pass_status === 'passed' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}
      >
        {Number(courseRow.quiz_score).toLocaleString('id-ID')}
      </span>
      <span className="text-[10px] text-muted">KKM {kkm}</span>
      {totalAttemptQs > 0 && (
        <span className="text-[10px] text-muted">
          {totalCorrectAns}/{totalAttemptQs} benar
        </span>
      )}
    </button>
  );
}

function renderEffectiveQuizScoreCell(effectiveQuizVal, totalAttempts, avgRawScore) {
  if (effectiveQuizVal != null) {
    return (
      <span className="font-bold tabular-nums text-on-surface">{Number(effectiveQuizVal).toLocaleString('id-ID')}</span>
    );
  }
  if (totalAttempts > 0 && avgRawScore != null) {
    return (
      <div className="inline-flex flex-col items-center">
        <span className="font-semibold tabular-nums text-amber-700 dark:text-amber-300">
          {Number(avgRawScore).toLocaleString('id-ID')}
        </span>
        <span className="text-[10px] text-muted">Belum rilis</span>
      </div>
    );
  }
  return <span className="text-muted">—</span>;
}

function renderIntegrityStatusCell(courseRow, totalAttempts, autoSubmitCount, maxViolCount, onOpenQuizAnswers) {
  if (totalAttempts === 0) return <span className="text-muted">—</span>;
  if (autoSubmitCount > 0) {
    const countSuffix = autoSubmitCount > 1 ? ` (${autoSubmitCount}×)` : '';
    return (
      <button
        type="button"
        data-dls-action-ignore="true"
        onClick={() => onOpenQuizAnswers(courseRow)}
        title="Klik untuk melihat log pelanggaran & jawaban student"
        className="inline-flex cursor-pointer flex-col items-center gap-0.5 hover:opacity-85"
      >
        <StatusBadge status="rejected" label={`Auto-Submit${countSuffix}`} />
        <span className="text-[10px] font-medium text-red-600 dark:text-red-400">Pelanggaran {maxViolCount}×</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      data-dls-action-ignore="true"
      onClick={() => onOpenQuizAnswers(courseRow)}
      className="inline-flex cursor-pointer flex-col items-center hover:opacity-85"
    >
      <StatusBadge status="completed" label="Submit Normal" />
    </button>
  );
}

function StudentCourseDetailRow({
  courseRow,
  canSendNotification,
  isAdmin,
  busy,
  onOpenMaterials,
  onOpenQuizAnswers,
  onOpenNotify,
  onDeleteGrade,
}) {
  const pVal = Math.min(100, Math.max(0, Number(courseRow.progress ?? 0)));
  const kkm = Number(courseRow.passing_score ?? 75);
  const isCompleted = courseRow.enrollment_status === 'completed' || pVal >= 100;
  const openedLabel = formatDateTimeId(courseRow.course_opened_at);
  const completedLabel = formatDateTimeId(courseRow.completed_at);
  const totalAttempts = Number(courseRow.total_attempts || 0);
  const autoSubmitCount = Number(courseRow.auto_submit_count || 0);
  const maxViolCount = Number(courseRow.max_violation_count || 0);
  const totalCorrectAns = Number(courseRow.total_correct_answers || 0);
  const totalAttemptQs = Number(courseRow.total_attempt_questions || 0);
  const effectiveQuizVal = courseRow.score ?? courseRow.avg_released_score ?? null;

  return (
    <tr className="transition hover:bg-surface-low/50 dark:hover:bg-[#242424]/40">
      <td className="whitespace-nowrap !px-2 py-3 text-left font-mono font-semibold text-muted">
        {courseRow.course_code}
      </td>
      <td className="max-w-[205px] !px-2.5 py-3 text-left">
        <button
          type="button"
          data-dls-action-ignore="true"
          onClick={() => onOpenMaterials(courseRow)}
          className="cursor-pointer text-left font-semibold leading-snug text-on-surface transition hover:text-primary"
        >
          {courseRow.course_title || courseRow.course_code}
        </button>
        <span className="mt-0.5 block text-[10.5px] font-medium text-primary/80">Klik untuk detail</span>
        {courseRow.grade_feedback && (
          <p className="mt-0.5 line-clamp-1 text-[11px] text-muted" title={courseRow.grade_feedback}>
            Catatan: {courseRow.grade_feedback}
          </p>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-center">
        <StatusBadge
          status={courseRow.category || 'Wajib'}
          label={courseRow.category === 'Pilihan' ? 'Opsional' : 'Mandatory'}
        />
      </td>
      <td className="whitespace-nowrap px-3 py-3">
        {openedLabel ? (
          <div className="space-y-0.5">
            <span className="block font-medium tabular-nums text-on-surface">{openedLabel}</span>
            {completedLabel && (
              <span className="block text-[10.5px] text-emerald-600 dark:text-emerald-400">
                Selesai: {completedLabel}
              </span>
            )}
          </div>
        ) : (
          <span className="text-muted">Belum dibuka</span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-center">
        {renderQuizScoreCell(courseRow, totalAttempts, kkm, totalAttemptQs, totalCorrectAns, onOpenQuizAnswers)}
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-center">
        {renderEffectiveQuizScoreCell(effectiveQuizVal, totalAttempts, courseRow.avg_raw_score)}
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-center">
        <div className="inline-flex items-center justify-center gap-2">
          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-surface-container dark:bg-slate-700">
            <div
              className={`h-full rounded-full ${pVal >= 100 ? 'bg-emerald-500' : 'bg-primary'}`}
              style={{ width: `${pVal}%` }}
            />
          </div>
          <span className="font-semibold tabular-nums text-on-surface">{pVal}%</span>
        </div>
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-center">
        {renderIntegrityStatusCell(courseRow, totalAttempts, autoSubmitCount, maxViolCount, onOpenQuizAnswers)}
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-center">
        <StatusBadge
          status={isCompleted ? 'completed' : 'pending_review'}
          label={isCompleted ? 'Selesai' : 'Belum Selesai'}
        />
      </td>
      <td className="whitespace-nowrap !px-2.5 py-3 text-center">
        <div className="inline-flex items-center justify-center gap-2" data-dls-action-layout-ignore="true">
          <Button
            type="button"
            size="sm"
            variant="outline"
            title="Lihat detail waktu buka & selesai materi"
            aria-label="Lihat detail waktu buka & selesai materi"
            icon={<BookOpen className="size-4" />}
            onClick={() => onOpenMaterials(courseRow)}
            className="h-[34px] w-[34px] !p-0"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            title="Lihat & nilai jawaban ujian / quiz student"
            aria-label="Lihat & nilai jawaban ujian / quiz student"
            icon={<ClipboardList className="size-4" />}
            onClick={() => onOpenQuizAnswers(courseRow)}
            className="h-[34px] w-[34px] !p-0"
          />
          {canSendNotification && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              title="Kirim pesan ke student"
              aria-label="Kirim pesan ke student"
              icon={<Mail className="size-4" />}
              onClick={() => onOpenNotify(courseRow)}
              className="h-[34px] w-[34px] !p-0"
            />
          )}
          {isAdmin && (
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={busy}
              title="Hapus nilai"
              aria-label="Hapus nilai"
              icon={<Trash2 className="size-4" />}
              onClick={() => onDeleteGrade(courseRow)}
              className="h-[34px] w-[34px] !p-0"
            />
          )}
        </div>
      </td>
    </tr>
  );
}

StudentCourseDetailRow.propTypes = {
  courseRow: PropTypes.object.isRequired,
  canSendNotification: PropTypes.bool,
  isAdmin: PropTypes.bool,
  busy: PropTypes.bool,
  onOpenMaterials: PropTypes.func.isRequired,
  onOpenQuizAnswers: PropTypes.func.isRequired,
  onOpenNotify: PropTypes.func.isRequired,
  onDeleteGrade: PropTypes.func.isRequired,
};

// Modal listing per-course grades, progress, exam submission status, and actions for one student.
export default function GradesStudentDetailModal({
  viewingStudent,
  modalCourseSearch,
  setModalCourseSearch,
  modalCourseStatus,
  setModalCourseStatus,
  modalCourseCategory,
  setModalCourseCategory,
  canSendNotification,
  isAdmin,
  busy,
  onClose,
  onOpenMaterials,
  onOpenQuizAnswers,
  onOpenNotify,
  onDeleteGrade,
}) {
  const modalFilteredCourses = viewingStudent
    ? viewingStudent.courses.filter((c) => {
        const stMatch = modalCourseStatus === 'all' || c.enrollment_status === modalCourseStatus;
        const catMatch =
          modalCourseCategory === 'all' ||
          (modalCourseCategory === 'Pilihan' ? c.category === 'Pilihan' : (c.category || 'Wajib') !== 'Pilihan');
        const q = modalCourseSearch.trim().toLowerCase();
        const qMatch =
          !q || `${c.course_code || ''} ${c.course_title || ''} ${c.grade_feedback || ''}`.toLowerCase().includes(q);
        return stMatch && catMatch && qMatch;
      })
    : [];

  return (
    <Modal
      isOpen={Boolean(viewingStudent)}
      onClose={onClose}
      title="Detail Nilai & Progres Student"
      subtitle={
        viewingStudent
          ? `${viewingStudent.student_name || viewingStudent.student_npk} (${viewingStudent.student_npk})`
          : ''
      }
      maxWidth="6xl"
    >
      {viewingStudent && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-outline/60 bg-surface-low/50 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
            <div className="flex min-w-0 items-center gap-4">
              <UserAvatar
                name={viewingStudent.student_name || viewingStudent.student_npk}
                avatarPath={viewingStudent.student_avatar}
                sizeClass="size-14"
                roundedClass="rounded-xl"
                textClass="text-lg font-bold"
                fallbackClass="bg-slate-100 text-slate-700 dark:bg-[#242424] dark:text-[#dedede]"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-base font-bold text-on-surface sm:text-lg">
                    {viewingStudent.student_name || viewingStudent.student_npk}
                  </h3>
                  <StatusBadge
                    status={viewingStudent.overallStatus}
                    label={viewingStudent.overallStatus === 'completed' ? 'Selesai Semua' : 'Sedang Berjalan'}
                  />
                </div>
                <p className="mt-1 font-mono text-xs text-muted">
                  NPK: {viewingStudent.student_npk}
                  {viewingStudent.department ? ` · ${viewingStudent.department}` : ''}
                  {viewingStudent.position ? ` (${viewingStudent.position})` : ''}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              icon={<Download className="size-3.5" />}
              onClick={() => exportGrades(viewingStudent.courses)}
              className="shrink-0"
            >
              Ekspor Excel Student
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <div className="rounded-xl border border-outline/50 bg-surface-lowest p-3 sm:p-4 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="block text-[11px] font-semibold text-muted sm:text-xs">Course Diikuti</span>
              <span className="mt-1 block text-xl font-bold tabular-nums text-on-surface sm:text-2xl">
                {viewingStudent.completedCourses} / {viewingStudent.totalCourses}
              </span>
              <span className="mt-0.5 block text-[11px] text-muted">{viewingStudent.activeCourses} berjalan</span>
            </div>
            <div className="rounded-xl border border-outline/50 bg-surface-lowest p-3 sm:p-4 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="block text-[11px] font-semibold text-muted sm:text-xs">Rata-rata Post Test</span>
              <span className="mt-1 block text-xl font-bold tabular-nums text-primary sm:text-2xl">
                {viewingStudent.avgPostTest != null ? viewingStudent.avgPostTest.toLocaleString('id-ID') : '—'}
              </span>
              <span className="mt-0.5 block text-[11px] text-muted">
                Lulus {viewingStudent.postTestPassed}/{viewingStudent.postTestAttempted}
              </span>
            </div>
            <div className="rounded-xl border border-outline/50 bg-surface-lowest p-3 sm:p-4 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <span className="block text-[11px] font-semibold text-muted sm:text-xs">Rata-rata Quiz</span>
              <span className="mt-1 block text-xl font-bold tabular-nums text-on-surface sm:text-2xl">
                {viewingStudent.avgQuizScore != null ? viewingStudent.avgQuizScore.toLocaleString('id-ID') : '—'}
              </span>
              <span className="mt-0.5 block text-[11px] text-muted">{viewingStudent.quizGradedCount} dinilai</span>
            </div>
            <div className="rounded-xl border border-outline/50 bg-surface-lowest p-3 sm:p-4 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
              <div className="flex items-center justify-between text-[11px] font-semibold sm:text-xs">
                <span className="text-muted">Progres</span>
                <span className="text-sm font-bold tabular-nums text-on-surface sm:text-base">
                  {viewingStudent.avgProgress}%
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-low dark:bg-[#242424]">
                <div
                  className={`h-full rounded-full ${viewingStudent.avgProgress >= 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                  style={{ width: `${viewingStudent.avgProgress}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_180px_180px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={modalCourseSearch}
                onChange={(e) => setModalCourseSearch(e.target.value)}
                placeholder="Cari kode atau nama kursus student ini..."
                className="h-10 w-full rounded-xl border border-outline bg-surface-lowest pl-9 pr-3 text-xs text-on-surface outline-none transition focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
              />
            </div>
            <SearchableSelect
              value={modalCourseStatus}
              onChange={(e) => setModalCourseStatus(e.target.value)}
              title="Filter Status Kursus"
              placeholder="Semua Status"
              clearable={false}
              className="h-10 w-full rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
              options={[
                { value: 'all', label: 'Semua Status' },
                { value: 'active', label: 'Belum Selesai' },
                { value: 'completed', label: 'Selesai' },
              ]}
            />
            <SearchableSelect
              value={modalCourseCategory}
              onChange={(e) => setModalCourseCategory(e.target.value)}
              title="Filter Kategori Kursus"
              placeholder="Semua Kategori"
              clearable={false}
              className="h-10 w-full rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
              options={[
                { value: 'all', label: 'Semua Kategori' },
                { value: 'Wajib', label: 'Mandatory (Wajib)' },
                { value: 'Pilihan', label: 'Opsional (Catalog)' },
              ]}
            />
          </div>

          <div className="max-h-[60vh] overflow-auto rounded-xl border border-outline dark:border-[#2e2e2e]">
            <table className="w-full min-w-[1020px] border-collapse text-center text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-outline bg-[#f3f1ee] text-[10.5px] font-bold uppercase tracking-wider text-[#25292e] dark:border-[#2e2e2e] dark:bg-[#202020] dark:text-[#ededed]">
                  <th className="w-[92px] !px-2 py-2.5 text-center">Kode</th>
                  <th className="min-w-[175px] !px-2.5 py-2.5 text-center">Nama Kursus</th>
                  <th className="w-[84px] !px-2 py-2.5 text-center">Kategori</th>
                  <th className="w-[126px] !px-2 py-2.5 text-center">Waktu Dibuka</th>
                  <th className="w-[104px] !px-2 py-2.5 text-center">Post Test</th>
                  <th className="w-[74px] !px-2 py-2.5 text-center">Nilai Quiz</th>
                  <th className="w-[98px] !px-2 py-2.5 text-center">Progres</th>
                  <th className="w-[108px] !px-2 py-2.5 text-center">Pengiriman</th>
                  <th className="w-[98px] !px-2 py-2.5 text-center">Status</th>
                  <th className="w-[176px] !px-2.5 py-2.5 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline/40 bg-surface-lowest dark:divide-[#2e2e2e] dark:bg-[#1a1a1a]">
                {modalFilteredCourses.map((courseRow) => (
                  <StudentCourseDetailRow
                    key={`${courseRow.student_npk}-${courseRow.course_code}`}
                    courseRow={courseRow}
                    canSendNotification={canSendNotification}
                    isAdmin={isAdmin}
                    busy={busy}
                    onOpenMaterials={onOpenMaterials}
                    onOpenQuizAnswers={onOpenQuizAnswers}
                    onOpenNotify={onOpenNotify}
                    onDeleteGrade={onDeleteGrade}
                  />
                ))}
                {!modalFilteredCourses.length && (
                  <tr className="dls-empty-row">
                    <td colSpan={10} className="dls-empty-cell px-4 py-10 text-center text-muted">
                      <div className="dls-empty-state flex w-full flex-col items-center justify-center text-center">
                        <p className="text-sm font-medium text-muted">
                          Tidak ada kursus yang cocok dengan filter pencarian.
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-outline/40 pt-4 dark:border-[#2e2e2e]">
            <span className="text-xs text-muted">
              Menampilkan {modalFilteredCourses.length} dari {viewingStudent.totalCourses} course
            </span>
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Tutup
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

GradesStudentDetailModal.propTypes = {
  viewingStudent: PropTypes.shape({
    student_name: PropTypes.string,
    student_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    student_avatar: PropTypes.string,
    overallStatus: PropTypes.string,
    department: PropTypes.string,
    position: PropTypes.string,
    totalCourses: PropTypes.number,
    completedCourses: PropTypes.number,
    activeCourses: PropTypes.number,
    avgPostTest: PropTypes.number,
    postTestPassed: PropTypes.number,
    postTestAttempted: PropTypes.number,
    avgQuizScore: PropTypes.number,
    quizGradedCount: PropTypes.number,
    avgProgress: PropTypes.number,
    courses: PropTypes.array.isRequired,
  }),
  modalCourseSearch: PropTypes.string.isRequired,
  setModalCourseSearch: PropTypes.func.isRequired,
  modalCourseStatus: PropTypes.string.isRequired,
  setModalCourseStatus: PropTypes.func.isRequired,
  modalCourseCategory: PropTypes.string.isRequired,
  setModalCourseCategory: PropTypes.func.isRequired,
  canSendNotification: PropTypes.bool,
  isAdmin: PropTypes.bool,
  busy: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onOpenMaterials: PropTypes.func.isRequired,
  onOpenQuizAnswers: PropTypes.func.isRequired,
  onOpenNotify: PropTypes.func.isRequired,
  onDeleteGrade: PropTypes.func.isRequired,
};
