import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ImagePlus, MessagesSquare, Send, X } from 'lucide-react';
import Modal from '../../components/Modal';
import Button from '../../components/Button';
import showAlert from '../../utils/alert';
import { FIELD_CLASS, TEXTAREA_CLASS, sessionKey } from './forum-utils';

// Upper bound for forum thread attachment images before upload.
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// Modal composer for publishing a new discussion thread inside the active course session.
export default function ForumThreadModal({ isOpen, onClose, session, busy, onSubmit }) {
  const [previewUrl, setPreviewUrl] = useState('');
  const formRef = useRef(null);
  const fileInputRef = useRef(null);
  const key = sessionKey(session);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const clearPreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    clearPreview();
    onClose();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const ok = await onSubmit(event);
    if (ok) {
      clearPreview();
      onClose();
    }
  };

  const formId = `forum-new-thread-form-${key}`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      maxWidth="lg"
      eyebrow={session ? `${session.course_code} · ${session.session_title}` : 'Forum Diskusi'}
      title="Tambah Topik Diskusi"
      subtitle="Bagikan pengumuman, arahan belajar, atau buka sesi tanya jawab baru untuk peserta."
      icon={<MessagesSquare className="size-4" />}
      footer={
        <div className="flex w-full items-center justify-end gap-2.5">
          <Button type="button" variant="outline" disabled={busy} onClick={handleClose}>
            Batal
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            disabled={busy}
            loading={busy}
            icon={<Send className="size-4" />}
          >
            Publikasikan Topik
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        ref={formRef}
        onSubmit={handleSubmit}
        data-persist-form="true"
        className="space-y-4"
      >
        <div>
          <label
            htmlFor={`${formId}-title`}
            className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
          >
            Judul Topik <span className="text-red-600">*</span>
          </label>
          <input
            id={`${formId}-title`}
            name="title"
            data-persist-key={`forum-new-title-${key}`}
            required
            minLength="3"
            maxLength="200"
            placeholder="Contoh: Panduan pengerjaan studi kasus sesi ini"
            className={FIELD_CLASS}
          />
        </div>

        <div>
          <label
            htmlFor={`${formId}-body`}
            className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
          >
            Isi Diskusi <span className="text-red-600">*</span>
          </label>
          <textarea
            id={`${formId}-body`}
            name="body"
            data-persist-key={`forum-new-body-${key}`}
            required
            maxLength="2000"
            rows="5"
            placeholder="Tulis penjelasan atau pertanyaan yang jelas agar peserta mudah menanggapi..."
            className={TEXTAREA_CLASS}
          />
        </div>

        <div className="rounded-xl border border-dashed border-outline bg-surface-low/50 p-3.5 dark:border-[#3f3f3f] dark:bg-[#242424]/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-on-surface hover:text-primary">
              <ImagePlus className="size-4 text-primary" />
              <span>{previewUrl ? 'Ganti gambar lampiran' : 'Lampirkan gambar (opsional)'}</span>
              <input
                ref={fileInputRef}
                name="image"
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  if (file && file.size > MAX_IMAGE_BYTES) {
                    void showAlert.warning('Gambar Terlalu Besar', 'Ukuran maksimal gambar lampiran forum adalah 5 MB.');
                    e.target.value = '';
                    setPreviewUrl('');
                    return;
                  }
                  setPreviewUrl(file ? URL.createObjectURL(file) : '');
                }}
                className="sr-only"
              />
            </label>

            {previewUrl && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={clearPreview}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <X className="size-3.5" />
                <span>Hapus</span>
              </button>
            )}
          </div>
          <p className="mt-1.5 text-[11px] text-muted">
            JPG, PNG, GIF, atau WebP · Maks. 1920 px · Maks. 5 MB
          </p>

          {previewUrl && (
            <div className="mt-3 overflow-hidden rounded-lg border border-outline/60 bg-surface-lowest p-1.5 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
              <img
                src={previewUrl}
                alt="Pratinjau lampiran"
                className="mx-auto max-h-56 rounded-md object-contain"
              />
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}

ForumThreadModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  session: PropTypes.shape({
    course_code: PropTypes.string,
    session_code: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    session_title: PropTypes.string,
  }),
  busy: PropTypes.bool,
  onSubmit: PropTypes.func.isRequired,
};

