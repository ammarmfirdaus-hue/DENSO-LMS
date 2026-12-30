import PropTypes from 'prop-types';
import { Award, Download, ExternalLink, FileText, QrCode, Trash2 } from 'lucide-react';
import { API_BASE } from '../../../api/client';
import Button from '../../../components/Button';
import ListSkeleton from '../../../components/ListSkeleton';
import Pagination from '../../../components/Pagination';
import StatusBadge from '../../../components/StatusBadge';
import { AWARD_TYPE_META, formatDateTime, formatFileSize } from '../utils/certificate-utils';

// Table view of all issued certificates, awards, and official documents with preview, download, and delete controls.
export default function IssuedCertificatesTable({ items, certPage, loading, canDeleteCert, onViewCert, onDeleteCert }) {
  if (loading) return <ListSkeleton variant="rows" count={4} />;

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-outline p-10 text-center dark:border-[#3f3f3f]">
        <Award className="mx-auto mb-3 size-10 text-muted/60" />
        <p className="text-sm font-semibold text-on-surface">Belum ada sertifikat atau penghargaan terkirim</p>
        <p className="mt-1 text-xs text-muted">
          Pilih student yang telah menyelesaikan course 100% untuk mulai mengirim.
        </p>
      </div>
    );
  }

  return (
    <>
      <Pagination
        position="top"
        {...certPage}
        onPageChange={certPage.setPage}
        onPageSizeChange={certPage.setPageSize}
      />
      <div className="overflow-x-auto rounded-xl border border-outline dark:border-[#2e2e2e]">
        <table className="w-full min-w-[780px] border-collapse text-center">
          <thead>
            <tr className="border-b border-outline bg-[#f3f1ee] text-xs uppercase tracking-wider text-[#25292e] dark:border-[#2e2e2e] dark:bg-[#202020] dark:text-[#ededed]">
              <th className="px-4 py-3 text-center font-semibold">Judul &amp; Nomor</th>
              <th className="px-4 py-3 text-center font-semibold">Jenis</th>
              <th className="px-4 py-3 text-center font-semibold">Penerima</th>
              <th className="px-4 py-3 text-center font-semibold">Lampiran</th>
              <th className="px-4 py-3 text-center font-semibold">Tanggal Kirim</th>
              <th className="px-4 py-3 text-center font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline/50 text-sm dark:divide-[#2e2e2e]">
            {certPage.pagedItems.map((item) => {
              const meta = AWARD_TYPE_META[item.award_type] || AWARD_TYPE_META.certificate;
              const viewUrl = `${API_BASE}/certificates/${item.certificate_id}/file`;
              const downloadUrl = `${API_BASE}/certificates/${item.certificate_id}/file?download=1`;
              return (
                <tr
                  key={item.certificate_id}
                  onClick={(e) => {
                    if (e.target.closest('a, button')) return;
                    onViewCert(item);
                  }}
                  className="cursor-pointer transition hover:bg-surface-low/60 dark:hover:bg-[#242424]/40"
                >
                  <td className="px-4 py-3.5 text-left align-middle">
                    <div className="font-semibold text-on-surface">{item.title}</div>
                    {item.course_title && <div className="mt-0.5 text-xs text-muted">{item.course_title}</div>}
                    {item.certificate_no && (
                      <div className="mt-0.5 font-mono text-[11px] text-muted">No: {item.certificate_no}</div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-center align-middle">
                    <StatusBadge status={meta.status} label={meta.label} />
                  </td>
                  <td className="px-4 py-3.5 text-left align-middle">
                    <div className="font-semibold text-on-surface">{item.student_name}</div>
                    <div className="font-mono text-xs text-muted">{item.student_npk}</div>
                  </td>
                  <td className="px-4 py-3.5 text-left align-middle">
                    <div className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant">
                      <FileText className="size-3.5 shrink-0 text-muted" />
                      <span className="max-w-[150px] truncate" title={item.original_filename}>
                        {item.original_filename}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted">{formatFileSize(item.file_size)}</div>
                  </td>
                  <td className="px-4 py-3.5 text-center align-middle text-xs text-on-surface-variant whitespace-nowrap">
                    <div>{item.issued_by_name}</div>
                    <div className="mt-0.5 text-[11px] text-muted">{formatDateTime(item.issued_at)}</div>
                  </td>
                  <td className="px-4 py-3.5 text-center align-middle">
                    <div className="inline-flex items-center justify-center gap-2" data-dls-action-layout-ignore="true">
                      {item.verification_code && (
                        <a
                          href={`/verify/${encodeURIComponent(item.verification_code)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Verifikasi QR Publik"
                          aria-label={`Verifikasi ${item.title}`}
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<QrCode className="size-4" />}
                            className="h-[34px] w-[34px] !p-0"
                          />
                        </a>
                      )}
                      <a
                        href={viewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Buka file"
                        aria-label={`Buka ${item.title}`}
                      >
                        <Button
                          variant="info"
                          size="sm"
                          icon={<ExternalLink className="size-4" />}
                          className="h-[34px] w-[34px] !p-0"
                        />
                      </a>
                      <a
                        href={downloadUrl}
                        download={item.original_filename || true}
                        title="Unduh file"
                        aria-label={`Unduh ${item.title}`}
                      >
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Download className="size-4" />}
                          className="h-[34px] w-[34px] !p-0"
                        />
                      </a>
                      {canDeleteCert(item) && (
                        <Button
                          variant="danger"
                          size="sm"
                          title="Hapus"
                          aria-label={`Hapus ${item.title}`}
                          icon={<Trash2 className="size-4" />}
                          onClick={() => onDeleteCert(item)}
                          className="h-[34px] w-[34px] !p-0"
                        />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination {...certPage} onPageChange={certPage.setPage} onPageSizeChange={certPage.setPageSize} />
    </>
  );
}

IssuedCertificatesTable.propTypes = {
  items: PropTypes.array,
  certPage: PropTypes.object.isRequired,
  loading: PropTypes.bool,
  canDeleteCert: PropTypes.func.isRequired,
  onViewCert: PropTypes.func.isRequired,
  onDeleteCert: PropTypes.func.isRequired,
};
