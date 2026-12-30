import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Cloud, Download, HardDrive, ShieldCheck } from 'lucide-react';
import { api, fetchApi } from '../../../api/client';
import Card from '../../../components/Card';
import Button from '../../../components/Button';
import StatusBadge from '../../../components/StatusBadge';
import showAlert from '../../../utils/alert';

function formatArchiveBytes(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

// Displays scheduled automated database backup health, latest restore drill result, and encrypted server vault archives.
export default function AutoBackupStatusCard({ refreshKey = 0, onLoadingChange }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloadingName, setDownloadingName] = useState('');

  useEffect(() => {
    let active = true;
    onLoadingChange?.(true);
    api('/settings/backup/status')
      .then((data) => {
        if (active) setStatus(data || null);
      })
      .catch(() => {
        if (active) setStatus(null);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          onLoadingChange?.(false);
        }
      });
    return () => {
      active = false;
    };
  }, [refreshKey, onLoadingChange]);

  async function downloadArchive(archive) {
    setDownloadingName(archive.filename);
    try {
      const res = await fetchApi(
        `/settings/backup/vault/${encodeURIComponent(archive.dbType)}/${encodeURIComponent(archive.filename)}`,
        { method: 'GET', credentials: 'include' }
      );
      if (!res.ok) throw new Error(`Gagal mengunduh arsip (HTTP ${res.status}).`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = archive.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      void showAlert.error('Gagal Mengunduh Arsip', error?.message || 'Arsip tidak dapat diunduh.');
    } finally {
      setDownloadingName('');
    }
  }

  const lastDrill = status?.lastDrill;
  const drillPassed = lastDrill?.status === 'passed';
  const drillTotalTables = lastDrill
    ? (Number(lastDrill.sqlserverTables) || 0) + (Number(lastDrill.mysqlTables) || 0)
    : 0;
  const archives = Array.isArray(status?.archives) ? status.archives : [];

  return (
    <Card
      title="Status Backup Otomatis & Vault Server"
      subtitle="Jadwal pencadangan otomatis terenkripsi AES-256-GCM beserta hasil uji pemulihan."
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-outline/60 bg-surface-low/40 p-3.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Jadwal Harian</p>
          <p className="mt-1 text-sm font-bold text-on-surface">
            {status?.schedule?.dailyBackup || '02:00 UTC (Harian)'}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">Retensi: {status?.schedule?.retentionDays ?? 30} hari</p>
        </div>

        <div className="rounded-xl border border-outline/60 bg-surface-low/40 p-3.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Uji Restore Terakhir</p>
            <StatusBadge status={drillPassed ? 'completed' : 'warning'} label={drillPassed ? 'Lulus' : 'Belum'} />
          </div>
          {lastDrill?.verifiedAt ? (
            <>
              <p className="mt-1 text-xs font-semibold text-on-surface">
                {new Date(lastDrill.verifiedAt).toLocaleString('id-ID')}
              </p>
              {drillTotalTables > 0 && (
                <p className="mt-0.5 text-[11px] text-muted">{drillTotalTables} tabel terverifikasi</p>
              )}
            </>
          ) : (
            <p className="mt-1 text-xs text-muted">Belum ada catatan uji restore.</p>
          )}
        </div>

        <div className="rounded-xl border border-outline/60 bg-surface-low/40 p-3.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Enkripsi AES-256</p>
            <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-1 text-sm font-bold text-on-surface">
            {status?.encryptionKeyConfigured ? 'Kunci Khusus Aktif' : 'Fallback JWT'}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">Checksum SHA-256 per arsip</p>
        </div>

        <div className="rounded-xl border border-outline/60 bg-surface-low/40 p-3.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Storage Offsite</p>
            {status?.offsite?.enabled ? (
              <Cloud className="size-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            ) : (
              <HardDrive className="size-4 text-muted" aria-hidden="true" />
            )}
          </div>
          <p className="mt-1 text-sm font-bold text-on-surface">
            {status?.offsite?.enabled ? 'S3 / MinIO Aktif' : 'Vault Lokal'}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted">
            {status?.offsite?.bucket ? `Bucket: ${status.offsite.bucket}` : 'deploy/backup/vault'}
          </p>
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-muted">
            Arsip Terenkripsi di Vault ({archives.length})
          </h4>
          <span className="text-[11px] text-muted">{status?.schedule?.weeklyDrill || 'Minggu 03:30 UTC'}</span>
        </div>

        {(() => {
          if (loading && !status) {
            return <p className="py-4 text-xs text-muted">Memuat status backup otomatis...</p>;
          }
          if (archives.length === 0) {
            return (
              <p className="rounded-lg border border-dashed border-outline px-4 py-5 text-center text-xs text-muted">
                Belum ada arsip terenkripsi di vault server.
              </p>
            );
          }
          return (
            <div className="space-y-2">
              {archives.map((archive) => (
                <div
                  key={`${archive.dbType}:${archive.filename}`}
                  className="flex flex-col gap-2 rounded-xl border border-outline/60 bg-surface-low/50 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#2e2e2e] dark:bg-[#242424]/40"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-mono text-xs font-semibold text-on-surface">
                        {archive.filename}
                      </span>
                      {archive.hasSha256 && (
                        <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                          SHA-256
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-muted">
                      {formatArchiveBytes(archive.sizeBytes)} · {new Date(archive.modifiedAt).toLocaleString('id-ID')}
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    loading={downloadingName === archive.filename}
                    disabled={downloadingName === archive.filename}
                    onClick={() => {
                      void downloadArchive(archive);
                    }}
                    icon={<Download className="size-3.5" />}
                  >
                    Unduh .enc
                  </Button>
                </div>
              ))}
            </div>
          );
        })()}
      </div>
    </Card>
  );
}

AutoBackupStatusCard.propTypes = {
  refreshKey: PropTypes.number,
  onLoadingChange: PropTypes.func,
};
