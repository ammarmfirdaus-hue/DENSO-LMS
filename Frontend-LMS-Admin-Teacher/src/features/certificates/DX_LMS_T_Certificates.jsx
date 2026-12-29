import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Award,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  Plus,
  Users
} from 'lucide-react';
import { api } from '../../api/client';
import Button from '../../components/Button';
import DataTable from '../../components/DataTable';
import PageHeader from '../../components/PageHeader';
import Pagination, { usePagination } from '../../components/Pagination';
import SearchInput from '../../components/SearchInput';
import SearchableSelect from '../../components/SearchableSelect';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import UserAvatar from '../../components/UserAvatar';
import usePersistentDraft from '../../hooks/usePersistentDraft';
import showAlert from '../../utils/alert';
import CertificatePreviewModal from './CertificatePreviewModal';
import CertificateSendModal from './CertificateSendModal';
import IssuedCertificatesTable from './IssuedCertificatesTable';
import StudentCertificateDetailModal from './StudentCertificateDetailModal';
import { AWARD_TYPE_OPTIONS, formatDateShort } from './certificate-utils';

// Certificates & awards management page: deduplicated 100%-completed students table + all issued documents.
export default function DX_LMS_T_Certificates({ session }) {
  const [activeTab, setActiveTab] = useState('students');
  const [eligibleStudents, setEligibleStudents] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [studentStatusFilter, setStudentStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('');

  const [certDraft, setCertDraft, clearCertDraft] = usePersistentDraft('dls_draft_certificates_modal_v2', () => ({
    studentId: '',
    courseId: '',
    awardType: 'certificate',
    title: '',
    certificateNo: '',
    validityDays: '',
    description: ''
  }));
  const [isSendModalOpen, setIsSendModalOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [viewingStudentId, setViewingStudentId] = useState(null);
  const [viewingCert, setViewingCert] = useState(null);

  const currentRole = String(session?.role || '').toLowerCase();
  const currentNpk = String(session?.employee_npk || '').trim();

  const canDeleteCert = useCallback(
    (cert) =>
      currentRole === 'admin' ||
      (currentRole === 'teacher' && currentNpk && String(cert?.issued_by_npk || '') === currentNpk),
    [currentRole, currentNpk]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const certParams = new URLSearchParams();
      if (typeFilter) certParams.set('award_type', typeFilter);
      if (searchQuery.trim()) certParams.set('search', searchQuery.trim());
      const eligibleParams = new URLSearchParams();
      if (searchQuery.trim()) eligibleParams.set('search', searchQuery.trim());
      if (studentStatusFilter !== 'all') eligibleParams.set('status', studentStatusFilter);

      const eligibleSuffix = eligibleParams.toString() ? `?${eligibleParams}` : '';
      const certSuffix = certParams.toString() ? `?${certParams}` : '';
      const [eligibleRes, certsRes] = await Promise.all([
        api(`/certificates/eligible-students${eligibleSuffix}`),
        api(`/certificates${certSuffix}`)
      ]);
      setEligibleStudents(Array.isArray(eligibleRes?.items) ? eligibleRes.items : []);
      setItems(Array.isArray(certsRes?.items) ? certsRes.items : []);
    } catch (err) {
      void showAlert.error('Gagal Memuat Data', err.message || 'Tidak dapat memuat data sertifikat.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, studentStatusFilter, typeFilter]);

  useEffect(() => {
    const timer = setTimeout(loadAll, 200);
    return () => clearTimeout(timer);
  }, [loadAll]);

  // Keep full eligible list cached for modal lookup when filters narrow the table.
  const [allEligible, setAllEligible] = useState([]);
  const loadEligibleLookup = useCallback(async () => {
    try {
      const res = await api('/certificates/eligible-students');
      setAllEligible(Array.isArray(res?.items) ? res.items : []);
    } catch {
      // Keep fallback empty.
    }
  }, []);

  useEffect(() => {
    let active = true;
    api('/certificates/eligible-students')
      .then((res) => {
        if (active) setAllEligible(Array.isArray(res?.items) ? res.items : []);
      })
      .catch(() => {
        // Keep fallback empty.
      });
    return () => { active = false; };
  }, []);

  const viewingStudent = useMemo(
    () => allEligible.find((s) => Number(s.student_id) === Number(viewingStudentId)) || null,
    [allEligible, viewingStudentId]
  );

  const stats = useMemo(() => {
    const totalEligible = allEligible.length;
    const awardedStudents = allEligible.filter((s) => s.certificates_count > 0).length;
    const pendingStudents = allEligible.filter((s) => s.pending_courses_count > 0).length;
    return {
      totalEligible,
      totalIssued: items.length,
      awardedStudents,
      pendingStudents
    };
  }, [allEligible, items]);

  const studentPage = usePagination(eligibleStudents, 25);
  const certPage = usePagination(items, 25);

  function openSendModal(student = null, course = null) {
    if (student) {
      setCertDraft({
        studentId: String(student.student_id),
        courseId: course?.course_id != null ? String(course.course_id) : '',
        awardType: 'certificate',
        title: course ? `Sertifikat Kelulusan ${course.title}` : '',
        certificateNo: '',
        validityDays: '',
        description: ''
      });
    }
    setFile(null);
    setIsSendModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!certDraft.studentId) {
      void showAlert.warning('Pilih Student', 'Silakan pilih student yang telah selesai 100%.');
      return;
    }
    if ((certDraft.title || '').trim().length < 3) {
      void showAlert.warning('Judul Terlalu Pendek', 'Judul sertifikat/penghargaan minimal 3 karakter.');
      return;
    }
    if (!file) {
      void showAlert.warning('Lampiran Wajib', 'Silakan unggah dokumen, foto, atau file.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('student_id', String(certDraft.studentId));
      if (certDraft.courseId) formData.append('course_id', String(certDraft.courseId));
      formData.append('award_type', certDraft.awardType || 'certificate');
      formData.append('title', certDraft.title.trim());
      if (certDraft.certificateNo?.trim()) formData.append('certificate_no', certDraft.certificateNo.trim());
      if (String(certDraft.validityDays || '').trim()) formData.append('validity_days', String(certDraft.validityDays).trim());
      if (certDraft.description?.trim()) formData.append('description', certDraft.description.trim());
      formData.append('file', file);

      await api('/certificates', { method: 'POST', body: formData });
      setIsSendModalOpen(false);
      clearCertDraft();
      setFile(null);
      void showAlert.success('Berhasil Dikirim', 'Sertifikat/penghargaan dikirim ke student dan notifikasi telah diterbitkan.');
      await Promise.all([loadAll(), loadEligibleLookup()]);
    } catch (err) {
      void showAlert.error('Gagal Mengirim', err.message || 'Terjadi kesalahan saat mengirim dokumen.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(item) {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Sertifikat / Penghargaan?',
      text: `Data "${item.title}" untuk ${item.student_name} (${item.student_npk}) akan dihapus permanen beserta file lampirannya.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      danger: true,
      icon: 'warning'
    });
    if (!confirmed) return;

    try {
      await api(`/certificates/${item.certificate_id}`, { method: 'DELETE' });
      if (viewingCert?.certificate_id === item.certificate_id) setViewingCert(null);
      void showAlert.success('Terhapus', 'Sertifikat/penghargaan berhasil dihapus.');
      await Promise.all([loadAll(), loadEligibleLookup()]);
    } catch (err) {
      void showAlert.error('Gagal Menghapus', err.message || 'Tidak dapat menghapus data.');
    }
  }

  const studentColumns = [
    { key: 'student', label: 'Student', align: 'center', className: 'min-w-[190px]' },
    { key: 'department', label: 'Departemen & Jabatan', align: 'center', className: 'min-w-[160px]' },
    { key: 'completed', label: 'Course Selesai 100%', align: 'center', className: 'whitespace-nowrap' },
    { key: 'certs', label: 'Sertifikat / Penghargaan', align: 'center', className: 'whitespace-nowrap' },
    { key: 'latest', label: 'Selesai Terbaru', align: 'center', className: 'whitespace-nowrap' },
    { key: 'actions', label: 'Aksi', align: 'center', className: 'w-[140px] whitespace-nowrap' }
  ];

  return (
    <div className="min-w-0 max-w-full space-y-5 overflow-x-clip">
      <PageHeader
        eyebrow="Penilaian & Dokumen"
        title="Sertifikat & Penghargaan"
        description="Daftar student lulus 100% (tanpa duplikat) untuk pengiriman sertifikat, penghargaan, atau dokumen resmi."
        onRefresh={loadAll}
        refreshing={loading}
        actions={
          <Button
            variant="primary"
            icon={<Plus className="size-4" />}
            onClick={() => openSendModal()}
            disabled={!allEligible.length}
          >
            Kirim Sertifikat / Penghargaan
          </Button>
        }
      />

      {/* KPI Summary */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Student Selesai 100%"
          value={stats.totalEligible}
          icon={<Users className="size-5" />}
          tone="secondary"
          subtext="Memenuhi syarat penghargaan"
          loading={loading}
        />
        <StatCard
          label="Total Terkirim"
          value={stats.totalIssued}
          icon={<Award className="size-5" />}
          tone="primary"
          subtext="Sertifikat, piagam & dokumen"
          loading={loading}
        />
        <StatCard
          label="Sudah Menerima"
          value={stats.awardedStudents}
          icon={<CheckCircle2 className="size-5" />}
          tone="tertiary"
          subtext="Student dengan dokumen aktif"
          loading={loading}
        />
        <StatCard
          label="Menunggu Penghargaan"
          value={stats.pendingStudents}
          icon={<Clock className="size-5" />}
          tone={stats.pendingStudents > 0 ? 'warning' : 'neutral'}
          subtext="Course 100% belum diterbitkan"
          loading={loading}
        />
      </section>

      {/* Tabs + Search/Filter Toolbar */}
      <div className="space-y-4 rounded-xl border border-outline bg-white p-4 shadow-xs dark:border-[#2e2e2e] dark:bg-[#1a1a1a] sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid w-full grid-cols-2 gap-1 rounded-lg border border-outline bg-surface-low/60 p-1 sm:inline-flex sm:w-auto dark:border-[#2e2e2e] dark:bg-[#121212]">
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={() => setActiveTab('students')}
              className={`min-h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-md px-2.5 text-[11.5px] font-semibold transition sm:px-3.5 sm:text-xs ${
                activeTab === 'students'
                  ? 'bg-primary text-white'
                  : 'text-on-surface-variant hover:bg-white dark:text-[#b8b8b8] dark:hover:bg-[#242424]'
              }`}
            >
              <span className="sm:hidden">Lulus 100% ({eligibleStudents.length})</span>
              <span className="hidden sm:inline">Student Selesai 100% ({eligibleStudents.length})</span>
            </button>
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={() => setActiveTab('issued')}
              className={`min-h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-md px-2.5 text-[11.5px] font-semibold transition sm:px-3.5 sm:text-xs ${
                activeTab === 'issued'
                  ? 'bg-primary text-white'
                  : 'text-on-surface-variant hover:bg-white dark:text-[#b8b8b8] dark:hover:bg-[#242424]'
              }`}
            >
              <span className="sm:hidden">Terkirim ({items.length})</span>
              <span className="hidden sm:inline">Semua Dokumen Terkirim ({items.length})</span>
            </button>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <SearchInput
              wrapperClassName="w-full sm:w-72"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery('')}
              id="cert-search-input"
              name="cert_search"
              aria-label="Cari sertifikat berdasarkan nama, NPK, course, atau judul"
              placeholder="Cari nama, NPK, course, atau judul..."
              className="h-10 w-full rounded-lg border border-outline bg-surface-lowest pl-9 text-xs text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#ededed]"
            />
            {activeTab === 'students' ? (
              <SearchableSelect
                value={studentStatusFilter}
                onChange={(e) => setStudentStatusFilter(e.target.value)}
                title="Filter Status Penghargaan"
                placeholder="Semua Status"
                clearable={false}
                className="h-10 w-full cursor-pointer rounded-lg border border-outline bg-white px-3 text-xs font-medium text-on-surface sm:w-52 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#ededed]"
                options={[
                  { value: 'all', label: 'Semua Student 100%' },
                  { value: 'pending', label: 'Belum Lengkap Diberi' },
                  { value: 'awarded', label: 'Sudah Menerima Dokumen' }
                ]}
              />
            ) : (
              <div className="relative w-full sm:w-52">
                <Filter className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted" />
                <SearchableSelect
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  title="Filter Jenis"
                  placeholder="Semua Jenis"
                  clearable={false}
                  className="h-10 w-full cursor-pointer rounded-lg border border-outline bg-white pl-9 pr-3 text-xs font-medium text-on-surface dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#ededed]"
                  options={[{ value: '', label: 'Semua Jenis' }, ...AWARD_TYPE_OPTIONS]}
                />
              </div>
            )}
          </div>
        </div>

        {/* Tab 1: Deduplicated Eligible Students Table */}
        {activeTab === 'students' ? (
          <>
            <Pagination
              position="top"
              {...studentPage}
              onPageChange={studentPage.setPage}
              onPageSizeChange={studentPage.setPageSize}
            />
            <DataTable
              columns={studentColumns}
              loading={loading}
              empty={!studentPage.pagedItems.length}
              emptyMessage="Belum ada student yang menyelesaikan course 100% pada filter ini."
              ariaLabel="Tabel student lulus 100%"
            >
              {studentPage.pagedItems.map((student) => (
                <tr
                  key={student.student_id}
                  onClick={(e) => {
                    if (e.target.closest('button, a')) return;
                    setViewingStudentId(student.student_id);
                  }}
                  className="cursor-pointer transition hover:bg-surface-low/60 dark:hover:bg-[#242424]/40"
                >
                  <td className="px-3 py-3 text-left align-middle">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar name={student.fullname} avatarPath={student.avatar_path} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-on-surface">{student.fullname}</p>
                        <p className="font-mono text-[11px] text-muted">{student.employee_npk}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-left align-middle text-xs">
                    <p className="font-semibold text-on-surface">{student.department || '—'}</p>
                    {student.position_name && (
                      <p className="mt-0.5 text-[11px] text-muted">{student.position_name}</p>
                    )}
                  </td>
                  <td className="px-3 py-3 text-center align-middle whitespace-nowrap">
                    <StatusBadge
                      status="completed"
                      label={`${student.completed_courses_count} Course`}
                    />
                  </td>
                  <td className="px-3 py-3 text-center align-middle whitespace-nowrap">
                    {student.certificates_count > 0 ? (
                      <StatusBadge
                        status={student.pending_courses_count > 0 ? 'award' : 'completed'}
                        label={`${student.certificates_count} Terbit`}
                      />
                    ) : (
                      <StatusBadge status="pending" label="Belum Diberi" />
                    )}
                  </td>
                  <td className="px-3 py-3 text-center align-middle text-xs text-on-surface-variant whitespace-nowrap">
                    {formatDateShort(student.latest_completed_at)}
                  </td>
                  <td className="px-3 py-3 text-center align-middle whitespace-nowrap">
                    <div className="inline-flex items-center justify-center gap-2" data-dls-action-layout-ignore="true">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        title="Lihat detail course selesai & sertifikat"
                        aria-label={`Detail ${student.fullname}`}
                        icon={<Eye className="size-4" />}
                        onClick={() => setViewingStudentId(student.student_id)}
                        className="h-[34px] w-[34px] !p-0"
                      />
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        title="Kirim sertifikat / penghargaan"
                        aria-label={`Kirim sertifikat untuk ${student.fullname}`}
                        icon={<Award className="size-4" />}
                        onClick={() => openSendModal(student, student.completed_courses?.[0] || null)}
                        className="h-[34px] w-[34px] !p-0"
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </DataTable>
            <Pagination
              {...studentPage}
              onPageChange={studentPage.setPage}
              onPageSizeChange={studentPage.setPageSize}
            />
          </>
        ) : (
          <IssuedCertificatesTable
            items={items}
            certPage={certPage}
            loading={loading}
            canDeleteCert={canDeleteCert}
            onViewCert={setViewingCert}
            onDeleteCert={handleDelete}
          />
        )}
      </div>

      <CertificateSendModal
        isOpen={isSendModalOpen}
        onClose={() => setIsSendModalOpen(false)}
        eligibleStudents={allEligible}
        certDraft={certDraft}
        setCertDraft={setCertDraft}
        file={file}
        setFile={setFile}
        submitting={submitting}
        onSubmit={handleSubmit}
      />

      <StudentCertificateDetailModal
        student={viewingStudent}
        onClose={() => setViewingStudentId(null)}
        onSendForCourse={(student, course) => openSendModal(student, course)}
        onPreviewCert={(cert) => setViewingCert(cert)}
        onDeleteCert={handleDelete}
        canDeleteCert={canDeleteCert}
      />

      <CertificatePreviewModal
        cert={viewingCert}
        onClose={() => setViewingCert(null)}
        canDelete={viewingCert ? canDeleteCert(viewingCert) : false}
        onDelete={handleDelete}
      />
    </div>
  );
}

DX_LMS_T_Certificates.propTypes = {
  session: PropTypes.object,
};
