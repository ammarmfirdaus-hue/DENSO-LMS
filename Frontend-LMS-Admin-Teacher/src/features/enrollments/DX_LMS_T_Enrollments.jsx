import { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Check, ClipboardCheck, UserPlus, X } from 'lucide-react';
import { api } from '../../api/client';
import Button from '../../components/Button';
import Card from '../../components/Card';
import DataTable from '../../components/DataTable';
import PageHeader from '../../components/PageHeader';
import Pagination, { usePagination } from '../../components/Pagination';
import SearchableSelect from '../../components/SearchableSelect';
import StatusBadge from '../../components/StatusBadge';
import { hasPermission } from '../../utils/access-control';
import showAlert from '../../utils/alert';
import { useQueryParamState } from '../../hooks/useQueryParamState';
import { useQueueRefresh } from '../../hooks/useQueueRefresh';
import TargetStudentSelector from '../courses/components/TargetStudentSelector';
import EnrollmentDetailModal, { formatEnrollmentDate } from './components/EnrollmentDetailModal';
import RecommendationCard from './components/RecommendationCard';

const INPUT_CLASS =
  'min-h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 py-2 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

// Enrollment approval & recommendation page: bulk all/specific enrollment, student recommendations, and queued batch approvals.
export default function EnrollmentsPage() {
  const user = useOutletContext();
  const isAdmin = user?.role === 'admin';
  const canRecommend = hasPermission(user, 'enrollments.recommend') && !isAdmin;
  const canDecide = hasPermission(user, 'enrollments.decide');
  const [requests, setRequests] = useState([]);
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [courseCode, setCourseCode] = useState('');
  const [note, setNote] = useState('');
  const [filter, setFilter] = useQueryParamState('status', 'all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [bulkCourseCode, setBulkCourseCode] = useState('');
  const [bulkScope, setBulkScope] = useState('all');
  const [bulkTargetNpks, setBulkTargetNpks] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState('');
  const [viewingRequest, setViewingRequest] = useState(null);
  const searchVersion = useRef(0);

  const requestsSeqRef = useRef(0);

  const loadRequests = useCallback(
    async (silent = false) => {
      const seq = ++requestsSeqRef.current;
      if (!silent) setLoading(true);
      try {
        const result = await api(`/enrollments/requests?status=${filter}`);
        if (seq !== requestsSeqRef.current) return;
        setRequests(result.requests || []);
        setError('');
      } catch (loadError) {
        if (seq !== requestsSeqRef.current) return;
        if (!silent) {
          setError(loadError.message);
          void showAlert.error('Gagal Memuat Permintaan Course', loadError.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [filter]
  );

  useEffect(() => {
    let active = true;
    const seq = ++requestsSeqRef.current;
    api(`/enrollments/requests?status=${filter}`)
      .then((result) => {
        if (!active || seq !== requestsSeqRef.current) return;
        setRequests(result.requests || []);
        setError('');
      })
      .catch((loadError) => {
        if (!active || seq !== requestsSeqRef.current) return;
        setError(loadError.message);
        void showAlert.error('Gagal Memuat Permintaan Course', loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filter]);

  useQueueRefresh(
    () => {
      void loadRequests(true);
    },
    { includeItemSettled: true }
  );

  useEffect(() => {
    if (!canRecommend) return undefined;
    let mounted = true;
    api('/enrollments/options')
      .then((result) => {
        if (!mounted) return;
        setCourses(result.courses || []);
        setStudents(result.students || []);
        setError('');
      })
      .catch((loadError) => {
        if (mounted) {
          setError(loadError.message);
          void showAlert.error('Gagal Memuat Opsi Pendaftaran', loadError.message);
        }
      });
    return () => {
      mounted = false;
    };
  }, [canRecommend]);

  useEffect(() => {
    if (!canRecommend || !studentSearch.trim() || selectedStudent) return undefined;
    const version = ++searchVersion.current;
    const timer = setTimeout(async () => {
      try {
        const result = await api(`/enrollments/options?studentSearch=${encodeURIComponent(studentSearch.trim())}`);
        if (version === searchVersion.current) setStudents(result.students || []);
      } catch (loadError) {
        setError(loadError.message);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [canRecommend, studentSearch, selectedStudent]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) void loadRequests(true);
    }, 15000);
    const refresh = () => {
      if (!document.hidden) void loadRequests(true);
    };
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [loadRequests]);

  async function recommend(event) {
    event.preventDefault();
    if (!selectedStudent || !courseCode) {
      const msg = 'Pilih satu Student dan kursus terlebih dahulu.';
      setError(msg);
      void showAlert.warning('Data Belum Lengkap', msg);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api('/enrollments/recommendations', {
        method: 'POST',
        body: JSON.stringify({ studentNpk: selectedStudent.npk, courseCode, note }),
      });
      setSelectedStudent(null);
      setStudentSearch('');
      setCourseCode('');
      setNote('');
      await loadRequests(true);
      void showAlert.success(
        'Rekomendasi Dikirim',
        'Admin dapat meninjau rekomendasi ini pada halaman Persetujuan Kursus.'
      );
    } catch (requestError) {
      setError(requestError.message);
      void showAlert.error('Rekomendasi Gagal', requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function decide(request, action) {
    let decisionNote = '';
    if (action === 'rejected') {
      decisionNote = await showAlert.prompt({
        title: 'Alasan Penolakan',
        text: `${request.student_name} · ${request.course_title}`,
        inputPlaceholder: 'Jelaskan alasan penolakan (minimal 3 karakter)',
        confirmText: 'Tolak Permintaan',
        danger: true,
      });
      if (decisionNote === null) return;
      if (decisionNote.length < 3) {
        void showAlert.error('Alasan Belum Cukup', 'Masukkan alasan penolakan minimal 3 karakter.');
        return;
      }
    } else {
      const confirmed = await showAlert.confirm({
        title: 'Setujui Akses Kursus?',
        text: `${request.student_name} akan mendapatkan akses ke ${request.course_title}.`,
        confirmText: 'Setujui Akses',
        cancelText: 'Periksa Kembali',
        icon: 'question',
      });
      if (!confirmed) return;
    }

    setBusy(true);
    setError('');
    try {
      await api(`/enrollments/${request.request_id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ action, note: decisionNote }),
      });
      await loadRequests(true);
      void showAlert.success(
        action === 'approved' ? 'Akses Kursus Disetujui' : 'Permintaan Ditolak',
        action === 'approved'
          ? 'Course sekarang tampil dan dapat dipelajari oleh Student.'
          : 'Alasan penolakan tersimpan dan terlihat oleh Student.'
      );
    } catch (decisionError) {
      setError(decisionError.message);
      void showAlert.error('Keputusan Gagal Disimpan', decisionError.message);
    } finally {
      setBusy(false);
    }
  }

  async function queueBatchApprove() {
    const pendingRequests = requests.filter((r) => r.status === 'pending');
    if (!pendingRequests.length) {
      void showAlert.error('Tidak Ada Permintaan', 'Tidak ada permintaan menunggu untuk disetujui.');
      return;
    }
    const confirmed = await showAlert.confirm({
      title: 'Proses Antrean Persetujuan Massal?',
      text: `${pendingRequests.length} permintaan menunggu akan diproses di latar belakang secara realtime.`,
      confirmText: 'Jalankan Antrean',
      icon: 'question',
    });
    if (!confirmed) return;

    setBusy(true);
    try {
      const result = await api('/jobs/enrollments', {
        method: 'POST',
        body: JSON.stringify({
          items: pendingRequests.map((item) => ({
            requestId: item.request_id,
            action: 'approved',
            note: 'Disetujui massal melalui antrean Admin',
            label: `${item.student_name} (${item.course_code})`,
          })),
        }),
      });
      try {
        localStorage.setItem('dls_active_job_id', String(result.jobId));
        localStorage.setItem('dls_jobs_center_hidden', 'false');
      } catch {}
      void showAlert.success(
        'Antrean Dimulai',
        `Antrean #${result.jobId} untuk ${result.total} pendaftaran kursus sedang diproses secara realtime.`
      );
      await loadRequests(true);
    } catch (jobErr) {
      setError(jobErr.message);
      void showAlert.error('Gagal Memulai Antrean', jobErr.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkEnroll(event) {
    event.preventDefault();
    if (!bulkCourseCode) {
      void showAlert.warning('Pilih Kursus', 'Pilih kursus yang ingin diatur target pesertanya.');
      return;
    }
    if (bulkScope === 'specific' && !bulkTargetNpks.length) {
      void showAlert.warning('Pilih Student', 'Pilih minimal 1 student untuk target Specific.');
      return;
    }
    setBulkBusy(true);
    try {
      const result = await api('/enrollments/bulk', {
        method: 'POST',
        body: JSON.stringify({
          courseCode: bulkCourseCode,
          scope: bulkScope,
          studentNpks: bulkScope === 'specific' ? bulkTargetNpks : [],
        }),
      });
      await loadRequests(true);
      const scopeSummary = bulkScope === 'all' ? 'Semua Student' : `${bulkTargetNpks.length} student`;
      void showAlert.success(
        'Target Enrollment Diperbarui',
        result?.message || `Target enrollment course ${bulkCourseCode} berhasil diperbarui (${scopeSummary}).`
      );
    } catch (bulkErr) {
      void showAlert.error('Gagal Menyimpan Target Enrollment', bulkErr.message);
    } finally {
      setBulkBusy(false);
    }
  }

  const pendingCount = requests.filter((request) => request.status === 'pending').length;
  const page = usePagination(requests, 25);

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Manajemen Pendaftaran"
        title="Persetujuan Kursus"
        description="Kelola target peserta dan persetujuan akses kursus."
        onRefresh={() => loadRequests(false)}
        refreshing={loading}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-lg border border-outline/60 bg-surface-lowest px-3.5 py-2 text-xs font-semibold text-on-surface-variant dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#dedede]">
              <ClipboardCheck className="size-3.5 text-primary" />
              {pendingCount} permintaan menunggu keputusan
            </span>
            {canDecide && pendingCount > 0 && (
              <Button
                variant="primary"
                onClick={queueBatchApprove}
                disabled={busy}
                className="gap-1.5 row-auto"
                title="Proses seluruh permintaan menunggu lewat antrean background realtime"
              >
                <Check className="size-4" />
                <span>Setujui Semua ({pendingCount})</span>
              </Button>
            )}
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

      {(canDecide || canRecommend) && (
        <Card
          title="Target Enrollment Course (All vs Specific Student)"
          subtitle="Atur peserta course secara langsung: seluruh student aktif atau hanya student tertentu yang dipilih."
        >
          <form onSubmit={handleBulkEnroll} data-persist-form="true" className="space-y-4">
            <div>
              <label
                htmlFor="bulk-course-select"
                className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
              >
                Pilih Kursus <span className="text-red-600">*</span>
              </label>
              <select
                id="bulk-course-select"
                value={bulkCourseCode}
                onChange={(e) => {
                  const nextCode = e.target.value;
                  setBulkCourseCode(nextCode);
                  const found = courses.find((c) => c.course_code === nextCode);
                  if (found?.enrollment_scope) setBulkScope(found.enrollment_scope);
                }}
                className={INPUT_CLASS}
              >
                <option value="">-- Pilih Kursus --</option>
                {courses.map((c) => (
                  <option key={c.course_code} value={c.course_code}>
                    {c.title} ({c.course_code}) · {c.category === 'Pilihan' ? 'Opsional' : 'Mandatory'}
                  </option>
                ))}
              </select>
            </div>
            <TargetStudentSelector
              scope={bulkScope}
              onScopeChange={setBulkScope}
              selectedNpks={bulkTargetNpks}
              onSelectedNpksChange={setBulkTargetNpks}
              storageKey="dls_draft_enrollments_bulk_students"
              disabled={bulkBusy}
            />
            <div className="flex justify-end">
              <Button type="submit" variant="primary" disabled={bulkBusy || !bulkCourseCode}>
                {bulkBusy ? 'Menyimpan…' : 'Simpan & Terapkan Enrollment'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {canRecommend && (
        <RecommendationCard
          selectedStudent={selectedStudent}
          setSelectedStudent={setSelectedStudent}
          studentSearch={studentSearch}
          setStudentSearch={setStudentSearch}
          students={students}
          courses={courses}
          courseCode={courseCode}
          setCourseCode={setCourseCode}
          note={note}
          setNote={setNote}
          busy={busy}
          onSubmit={recommend}
        />
      )}

      <Card
        id="enrollments-list"
        className="scroll-mt-20"
        noPadding
        title={isAdmin ? 'Daftar Permintaan Akses Kursus' : 'Rekomendasi Saya'}
        subtitle={
          isAdmin
            ? `${pendingCount} permintaan sedang menunggu tinjauan Admin.`
            : 'Status rekomendasi diperbarui otomatis setiap 15 detik.'
        }
        action={
          <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
            <span>Status</span>
            <SearchableSelect
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              title="Filter Status Permintaan"
              placeholder="Semua"
              clearable={false}
              aria-label="Filter status permintaan"
              className="h-9 min-w-[140px] cursor-pointer rounded-md border border-outline bg-surface-lowest px-3 text-xs text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
              options={[
                { value: 'all', label: 'Semua' },
                { value: 'pending', label: 'Menunggu' },
                { value: 'approved', label: 'Disetujui' },
                { value: 'rejected', label: 'Ditolak' },
              ]}
            />
          </label>
        }
      >
        {Boolean(requests.length) && (
          <Pagination
            position="top"
            {...page}
            onPageChange={page.setPage}
            onPageSizeChange={page.setPageSize}
            pageSizes={[25, 50, 100, 200]}
          />
        )}

        <DataTable
          columns={[
            { key: 'student', label: 'Student', align: 'center', className: 'w-[280px] min-w-[260px]' },
            { key: 'course', label: 'Kursus', align: 'center' },
            { key: 'source', label: 'Sumber Permintaan', align: 'center' },
            { key: 'status', label: 'Status', align: 'center' },
            { key: 'date', label: 'Tanggal', align: 'center' },
            { key: 'action', label: 'Keputusan / Aksi', align: 'center' },
          ]}
          loading={loading || page.listLoading}
          empty={!requests.length}
          emptyMessage="Belum ada permintaan akses pada filter status ini."
          ariaLabel="Tabel permintaan akses kursus"
          className="mx-4 my-4 rounded-lg shadow-none sm:mx-6 sm:my-5"
        >
          {page.pagedItems.map((request) => (
            <tr
              key={request.request_id}
              onClick={(e) => {
                if (!e.target.closest('input, button, a, select')) setViewingRequest(request);
              }}
              className="align-middle cursor-pointer transition hover:bg-surface-low/70 dark:hover:bg-[#242424]/40"
              title="Klik untuk melihat detail permintaan"
            >
              <td className="w-[240px] min-w-[240px] text-left">
                <p className="font-semibold text-on-surface">{request.student_name}</p>
                <p className="mt-0.5 font-mono text-xs text-muted">NPK: {request.student_npk}</p>
                {request.request_note && (
                  <p className="mt-2 max-w-xs whitespace-pre-wrap text-xs leading-5 text-on-surface-variant">
                    {request.request_note}
                  </p>
                )}
                {request.status === 'rejected' && request.decision_note && (
                  <p className="mt-2 max-w-xs rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                    Alasan: {request.decision_note}
                  </p>
                )}
              </td>
              <td className="text-left">
                <p className="font-semibold text-on-surface">{request.course_title}</p>
                <p className="mt-0.5 font-mono text-xs text-muted">{request.course_code}</p>
              </td>
              <td className="text-left">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface">
                  <UserPlus className="size-3.5 text-muted" />
                  {request.request_type === 'teacher_recommendation' ? 'Rekomendasi Teacher' : 'Permintaan Student'}
                </span>
                <p className="mt-0.5 font-mono text-xs text-muted">{request.requested_by_npk}</p>
              </td>
              <td className="text-center">
                <StatusBadge status={request.status} />
              </td>
              <td className="text-center whitespace-nowrap text-xs text-muted">
                {formatEnrollmentDate(request.requested_at)}
              </td>
              <td className="text-center">
                {canDecide && request.status === 'pending' ? (
                  <div className="inline-flex items-center justify-center gap-2" data-dls-action-layout-ignore="true">
                    <Button
                      size="sm"
                      variant="success"
                      disabled={busy}
                      title="Setujui permintaan"
                      aria-label={`Setujui ${request.student_name}`}
                      icon={<Check className="size-4" />}
                      onClick={() => decide(request, 'approved')}
                      className="h-[34px] w-[34px] !p-0"
                    />
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy}
                      title="Tolak permintaan"
                      aria-label={`Tolak ${request.student_name}`}
                      icon={<X className="size-4" />}
                      onClick={() => decide(request, 'rejected')}
                      className="h-[34px] w-[34px] !p-0"
                    />
                  </div>
                ) : (
                  <span className="text-xs text-muted">
                    {request.decision_by_npk ? `Diputus ${request.decision_by_npk}` : '—'}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </DataTable>

        {Boolean(requests.length) && (
          <Pagination
            {...page}
            onPageChange={page.setPage}
            onPageSizeChange={page.setPageSize}
            pageSizes={[25, 50, 100, 200]}
          />
        )}
      </Card>

      <EnrollmentDetailModal
        viewingRequest={viewingRequest}
        canDecide={canDecide}
        busy={busy}
        onClose={() => setViewingRequest(null)}
        onDecide={decide}
      />
    </div>
  );
}
