import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Award, CheckCircle2, FileText, Trash2, Upload } from 'lucide-react';
import Button from '../../../components/Button';
import Modal from '../../../components/Modal';
import SearchableSelect from '../../../components/SearchableSelect';
import { ACCEPTED_CERT_FILES, AWARD_TYPE_OPTIONS, formatFileSize, isImageFile } from '../utils/certificate-utils';

// Upload modal restricted to students with at least one 100%-completed course; supports PDF, image, and Office files.
export default function CertificateSendModal({
  isOpen,
  onClose,
  eligibleStudents,
  certDraft,
  setCertDraft,
  file,
  setFile,
  submitting,
  onSubmit,
}) {
  const [previewState, setPreviewState] = useState({ file: null, url: '' });

  const studentId = certDraft.studentId || '';
  const courseId = certDraft.courseId || '';
  const awardType = certDraft.awardType || 'certificate';
  const title = certDraft.title || '';
  const certificateNo = certDraft.certificateNo || '';
  const validityDays = certDraft.validityDays ?? '';
  const description = certDraft.description || '';

  // Generates a temporary object URL for selected image files and revokes it on change/unmount.
  useEffect(() => {
    if (!file || !isImageFile(file)) return undefined;
    const url = URL.createObjectURL(file);
    queueMicrotask(() => setPreviewState({ file, url }));
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const previewUrl = previewState.file === file ? previewState.url : '';

  const selectedStudent = useMemo(
    () => eligibleStudents.find((s) => String(s.student_id) === String(studentId)) || null,
    [eligibleStudents, studentId]
  );

  const studentOptions = useMemo(
    () =>
      eligibleStudents.map((s) => ({
        value: String(s.student_id),
        label: `${s.fullname} (${s.employee_npk}) — ${s.completed_courses_count} kursus selesai`,
      })),
    [eligibleStudents]
  );

  const courseOptions = useMemo(() => {
    if (!selectedStudent) return [];
    const list = (selectedStudent.completed_courses || [])
      .filter((c) => c.course_id != null)
      .map((c) => ({
        value: String(c.course_id),
        label: `${c.title} (${c.course_code})${c.has_certificate ? ' — sudah ada' : ''}`,
      }));
    return [{ value: '', label: 'Penghargaan Umum (Semua Kursus Selesai)' }, ...list];
  }, [selectedStudent]);

  const fieldClass =
    'h-10 w-full rounded-lg border border-outline bg-white px-3 text-sm text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#ededed]';
  const textareaClass =
    'w-full rounded-lg border border-outline bg-white px-3 py-2 text-sm text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#ededed]';

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose()}
      title="Kirim Sertifikat / Penghargaan"
      subtitle="Hanya student yang sudah menyelesaikan course 100% yang dapat dipilih."
      maxWidth="2xl"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button
            type="submit"
            form="cert-send-form"
            variant="primary"
            icon={<Award className="size-4" />}
            loading={submitting}
            disabled={submitting || !eligibleStudents.length}
          >
            Kirim Sekarang
          </Button>
        </>
      }
    >
      <form id="cert-send-form" onSubmit={onSubmit} className="space-y-4">
        {!eligibleStudents.length ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
            Belum ada student yang menyelesaikan course 100%. Penghargaan hanya dapat diberikan setelah progres kursus
            mencapai 100%.
          </div>
        ) : null}

        <div>
          <span className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
            Student Penerima (Selesai 100%) <span className="text-red-600">*</span>
          </span>
          <SearchableSelect
            options={studentOptions}
            value={studentId}
            onChange={(e) => {
              const nextId = e.target.value;
              setCertDraft((prev) => ({
                ...prev,
                studentId: nextId,
                courseId: '',
              }));
            }}
            placeholder="Cari nama atau NPK student yang lulus 100%..."
            title="Pilih Student Penerima"
            className={`${fieldClass} cursor-pointer`}
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="certificatesendmodal-f134"
              className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
            >
              Jenis Kiriman <span className="text-red-600">*</span>
            </label>
            <select
              id="certificatesendmodal-f134"
              value={awardType}
              onChange={(e) => setCertDraft((prev) => ({ ...prev, awardType: e.target.value }))}
              className={fieldClass}
            >
              {AWARD_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-on-surface-variant">Kursus Selesai (100%)</span>
            <SearchableSelect
              options={courseOptions}
              value={courseId}
              disabled={!selectedStudent}
              onChange={(e) => setCertDraft((prev) => ({ ...prev, courseId: e.target.value }))}
              placeholder={selectedStudent ? 'Pilih kursus yang telah selesai...' : 'Pilih student terlebih dahulu'}
              title="Pilih Kursus Selesai"
              className={`${fieldClass} cursor-pointer`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="certificatesendmodal-f168"
              className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
            >
              Judul Sertifikat / Penghargaan <span className="text-red-600">*</span>
            </label>
            <input
              id="certificatesendmodal-f168"
              type="text"
              value={title}
              onChange={(e) => setCertDraft((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Contoh: Sertifikat Kelulusan ISO 9001"
              maxLength={200}
              required
              className={fieldClass}
            />
          </div>

          <div>
            <label
              htmlFor="certificatesendmodal-f183"
              className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
            >
              Nomor Dokumen / Sertifikat (Opsional)
            </label>
            <input
              id="certificatesendmodal-f183"
              type="text"
              value={certificateNo}
              onChange={(e) => setCertDraft((prev) => ({ ...prev, certificateNo: e.target.value }))}
              placeholder="Contoh: CERT-2026-001"
              maxLength={80}
              className={fieldClass}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="certificatesendmodal-validity"
            className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
          >
            Durasi / Masa Berlaku Sertifikat (Hari, Opsional)
          </label>
          <input
            id="certificatesendmodal-validity"
            name="validityDays"
            type="number"
            min={1}
            max={3650}
            value={validityDays}
            onChange={(e) => setCertDraft((prev) => ({ ...prev, validityDays: e.target.value }))}
            placeholder="Contoh: 365 (kosong = berlaku seumur hidup)"
            className={fieldClass}
          />
        </div>

        <div>
          <label
            htmlFor="certificatesendmodal-f198"
            className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
          >
            Catatan / Apresiasi (Opsional)
          </label>
          <textarea
            id="certificatesendmodal-f198"
            rows={2}
            value={description}
            onChange={(e) => setCertDraft((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Pesan apresiasi atau keterangan dokumen untuk student..."
            maxLength={1000}
            className={textareaClass}
          />
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
            File Lampiran (PDF, Foto/Gambar, atau Dokumen Office) <span className="text-red-600">*</span>
          </span>
          {file ? (
            <div className="rounded-xl border border-outline bg-surface-low/60 p-3 dark:border-[#3f3f3f] dark:bg-[#242424]/50">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Pratinjau lampiran"
                    className="h-24 w-36 shrink-0 rounded-lg border border-outline object-cover dark:border-[#3f3f3f]"
                  />
                ) : (
                  <span className="grid size-14 shrink-0 place-items-center rounded-lg border border-outline bg-white text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
                    <FileText className="size-6" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-on-surface">{file.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="size-3.5 shrink-0" />
                    <span>{formatFileSize(file.size)} siap diunggah</span>
                  </p>
                  <p className="mt-1 text-[11px] text-muted">
                    PDF, PNG, JPG, WEBP, DOC/DOCX, PPT/PPTX, XLS/XLSX · Gambar maks. 1920 px · Maks. 250 MB
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer rounded-md border border-outline bg-white px-2.5 py-1 text-xs font-semibold text-on-surface transition hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:hover:bg-[#2e2e2e]">
                      <span>Ganti File</span>
                      <input
                        type="file"
                        accept={ACCEPTED_CERT_FILES}
                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setFile(null)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="size-3.5" />
                      Hapus
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <label className="flex w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-outline bg-surface-low/50 p-5 text-center transition hover:border-primary dark:border-[#3f3f3f] dark:bg-[#242424]/40 dark:hover:border-red-500">
              <Upload className="mb-2 size-6 text-muted" />
              <span className="text-xs font-semibold text-on-surface">Klik untuk memilih dokumen, foto, atau file</span>
              <span className="mt-1 text-[11px] text-muted">
                PDF, PNG, JPG, WEBP, DOC/DOCX, PPT/PPTX, XLS/XLSX · Gambar maks. 1920 px · Maks. 250 MB
              </span>
              <input
                type="file"
                accept={ACCEPTED_CERT_FILES}
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          )}
        </div>
      </form>
    </Modal>
  );
}

CertificateSendModal.propTypes = {
  isOpen: PropTypes.bool,
  onClose: PropTypes.func,
  eligibleStudents: PropTypes.array,
  certDraft: PropTypes.object,
  setCertDraft: PropTypes.func,
  file: PropTypes.any,
  setFile: PropTypes.func,
  submitting: PropTypes.bool,
  onSubmit: PropTypes.func,
};
