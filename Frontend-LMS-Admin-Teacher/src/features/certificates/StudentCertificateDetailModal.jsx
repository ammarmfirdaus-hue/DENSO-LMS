import PropTypes from 'prop-types';
import { Award, Download, Eye, FileText, Plus, Trash2 } from 'lucide-react';
import { API_BASE } from '../../api/client';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import StatusBadge from '../../components/StatusBadge';
import UserAvatar from '../../components/UserAvatar';
import {
  AWARD_TYPE_META,
  formatDateShort,
  formatFileSize,
  isImageFile
} from './certificate-utils';

// Student detail modal listing 100%-completed courses and all issued certificates/awards.
export default function StudentCertificateDetailModal({
  student,
  onClose,
  onSendForCourse,
  onPreviewCert,
  onDeleteCert,
  canDeleteCert
}) {
  if (!student) return null;

  const courses = student.completed_courses || [];
  const issued = student.issued_certificates || [];

  return (
    <Modal
      isOpen={Boolean(student)}
      onClose={onClose}
      title="Detail Pencapaian & Sertifikat Student"
      subtitle={`${student.fullname} (${student.employee_npk})`}
      maxWidth="5xl"
      footer={
        <>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            icon={<Plus className="size-4" />}
            onClick={() => onSendForCourse(student, null)}
          >
            Kirim Sertifikat / Penghargaan
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Student Header Summary */}
        <div className="flex flex-col gap-3 rounded-xl border border-outline bg-surface-low/60 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <div className="flex min-w-0 items-center gap-3.5">
            <UserAvatar
              name={student.fullname}
              avatarPath={student.avatar_path}
              sizeClass="size-12"
            />
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-on-surface">{student.fullname}</p>
              <p className="truncate text-xs text-muted">
                NPK: <span className="font-mono font-semibold text-on-surface-variant">{student.employee_npk}</span>
                {student.department ? ` · ${student.department}` : ''}
                {student.position_name ? ` (${student.position_name})` : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status="completed"
              label={`${student.completed_courses_count} Course 100%`}
            />
            <StatusBadge
              status={issued.length > 0 ? 'award' : 'pending'}
              label={`${issued.length} Dokumen Terbit`}
            />
          </div>
        </div>

        {/* Section 1: Completed Courses (100%) */}
        <section className="space-y-2.5">
          <h3 className="text-sm font-bold text-on-surface">
            Course Selesai 100% ({courses.length})
          </h3>
          <div className="overflow-x-auto rounded-xl border border-outline dark:border-[#2e2e2e]">
            <table className="w-full min-w-[640px] border-collapse text-center text-xs">
              <thead>
                <tr className="border-b border-outline bg-[#f3f1ee] text-[11px] font-bold uppercase tracking-wider text-[#25292e] dark:border-[#2e2e2e] dark:bg-[#202020] dark:text-[#ededed]">
                  <th className="px-3 py-2.5 text-center">Kode</th>
                  <th className="px-3 py-2.5 text-center">Nama Course</th>
                  <th className="px-3 py-2.5 text-center">Tanggal Selesai</th>
                  <th className="px-3 py-2.5 text-center">Status Penghargaan</th>
                  <th className="px-3 py-2.5 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline/50 bg-white dark:divide-[#2e2e2e] dark:bg-[#1a1a1a]">
                {courses.map((c) => (
                  <tr key={c.course_code} className="transition hover:bg-surface-low/50 dark:hover:bg-[#242424]/40">
                    <td className="px-3 py-3 text-left font-mono font-semibold text-muted whitespace-nowrap">
                      {c.course_code}
                    </td>
                    <td className="px-3 py-3 text-left">
                      <p className="font-semibold text-on-surface">{c.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted">{c.category || 'Wajib'} · Progres 100%</p>
                    </td>
                    <td className="px-3 py-3 text-center text-on-surface-variant whitespace-nowrap">
                      {formatDateShort(c.completed_at)}
                    </td>
                    <td className="px-3 py-3 text-center whitespace-nowrap">
                      {c.has_certificate ? (
                        <StatusBadge status="completed" label={`Terbit (${c.certificate_count})`} />
                      ) : (
                        <StatusBadge status="pending" label="Belum Diberi" />
                      )}
                    </td>
                    <td className="px-3 py-3 text-center whitespace-nowrap">
                      <Button
                        type="button"
                        size="sm"
                        data-dls-keep-label="true"
                        variant={c.has_certificate ? 'outline' : 'primary'}
                        disabled={c.course_id == null}
                        icon={<Award className="size-3.5" />}
                        onClick={() => onSendForCourse(student, c)}
                      >
                        {c.has_certificate ? 'Kirim Lagi' : 'Kirim'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 2: Issued Certificate/Award Cards */}
        <section className="space-y-2.5">
          <h3 className="text-sm font-bold text-on-surface">
            Sertifikat &amp; Penghargaan Terkirim ({issued.length})
          </h3>
          {issued.length === 0 ? (
            <div className="rounded-xl border border-dashed border-outline bg-surface-low/40 p-6 text-center text-xs text-muted dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
              Belum ada sertifikat atau penghargaan yang dikirim untuk student ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {issued.map((cert) => {
                const meta = AWARD_TYPE_META[cert.award_type] || AWARD_TYPE_META.certificate;
                const viewUrl = `${API_BASE}/certificates/${cert.certificate_id}/file`;
                const downloadUrl = `${API_BASE}/certificates/${cert.certificate_id}/file?download=1`;
                const imgThumb = isImageFile(cert);
                return (
                  <article
                    key={cert.certificate_id}
                    className="flex flex-col overflow-hidden rounded-xl border border-outline bg-white dark:border-[#2e2e2e] dark:bg-[#1a1a1a]"
                  >
                    <button
                      type="button"
                      data-dls-action-ignore="true"
                      onClick={() => onPreviewCert(cert)}
                      className="relative flex h-32 w-full cursor-pointer items-center justify-center overflow-hidden border-b border-outline bg-surface-low/70 dark:border-[#2e2e2e] dark:bg-[#121212]"
                    >
                      {imgThumb ? (
                        <img
                          src={viewUrl}
                          alt={cert.title}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-muted">
                          <FileText className="size-8 text-primary/80" />
                          <span className="max-w-[180px] truncate text-[11px] font-medium">
                            {cert.original_filename}
                          </span>
                        </div>
                      )}
                    </button>
                    <div className="flex flex-1 flex-col gap-2 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <StatusBadge status={meta.status} label={meta.label} />
                        <span className="text-[11px] text-muted">{formatDateShort(cert.issued_at)}</span>
                      </div>
                      <h4 className="line-clamp-2 text-sm font-bold leading-snug text-on-surface">
                        {cert.title}
                      </h4>
                      <p className="truncate text-[11px] text-muted">
                        {cert.course_title || 'Penghargaan Umum'} · {formatFileSize(cert.file_size)}
                      </p>
                      <div className="mt-auto flex items-center gap-2 pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          icon={<Eye className="size-3.5" />}
                          onClick={() => onPreviewCert(cert)}
                          className="flex-1"
                        >
                          Lihat
                        </Button>
                        <a
                          href={downloadUrl}
                          download={cert.original_filename || true}
                          className="flex-1"
                        >
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            icon={<Download className="size-3.5" />}
                            className="w-full"
                          >
                            Unduh
                          </Button>
                        </a>
                        {canDeleteCert(cert) && (
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            title="Hapus"
                            aria-label={`Hapus ${cert.title}`}
                            icon={<Trash2 className="size-4" />}
                            onClick={() => onDeleteCert(cert)}
                            className="h-[34px] w-[34px] !p-0 shrink-0"
                          />
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}

StudentCertificateDetailModal.propTypes = {
  student: PropTypes.object,
  onClose: PropTypes.func,
  onSendForCourse: PropTypes.func.isRequired,
  onPreviewCert: PropTypes.func.isRequired,
  onDeleteCert: PropTypes.func.isRequired,
  canDeleteCert: PropTypes.func.isRequired,
};

