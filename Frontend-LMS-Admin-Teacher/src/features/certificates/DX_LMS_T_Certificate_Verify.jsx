import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useNavigate, useParams } from 'react-router-dom';
import { Award, Calendar, CheckCircle2, Search, ShieldAlert, XCircle } from 'lucide-react';
import { API_BASE } from '../../api/client';
import Button from '../../components/Button';

function StatusBanner({ result }) {
  if (!result) return null;
  if (!result.valid && result.status !== 'expired') {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
        <XCircle className="mt-0.5 size-5 shrink-0" />
        <div>
          <p className="text-sm font-bold">Sertifikat Tidak Ditemukan</p>
          <p className="mt-0.5 text-xs opacity-90">
            Kode verifikasi tidak terdaftar atau sudah dicabut oleh penyelenggara.
          </p>
        </div>
      </div>
    );
  }
  if (result.expired || result.status === 'expired') {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
        <ShieldAlert className="mt-0.5 size-5 shrink-0" />
        <div>
          <p className="text-sm font-bold">Sertifikat Kedaluwarsa</p>
          <p className="mt-0.5 text-xs opacity-90">
            Sertifikat asli namun masa berlakunya telah habis dan memerlukan re-sertifikasi.
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
      <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
      <div>
        <p className="text-sm font-bold">Sertifikat Asli &amp; Terverifikasi</p>
        <p className="mt-0.5 text-xs opacity-90">Dokumen tercatat resmi di sistem DENSO LMS dan masih berlaku aktif.</p>
      </div>
    </div>
  );
}

StatusBanner.propTypes = {
  result: PropTypes.shape({
    valid: PropTypes.bool,
    expired: PropTypes.bool,
    status: PropTypes.string,
  }),
};

// Public certificate verification page reachable without login via /verify/:code.
export default function CertificateVerifyPage() {
  const { code: paramCode } = useParams();
  const navigate = useNavigate();
  const [queryCode, setQueryCode] = useState(paramCode || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const verifyCode = useCallback(async (rawCode) => {
    const clean = String(rawCode || '').trim();
    if (!clean) {
      setResult(null);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/public/certificates/verify/${encodeURIComponent(clean)}`);
      const data = await response.json().catch(() => ({}));
      if (response.status === 404) {
        setResult({ valid: false });
      } else if (!response.ok) {
        setError(data?.error?.message || 'Gagal memeriksa kode verifikasi.');
        setResult(null);
      } else {
        setResult(data);
      }
    } catch {
      setError('Tidak dapat terhubung ke server verifikasi.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const clean = String(paramCode || '').trim();
    if (!clean) return undefined;
    let active = true;
    fetch(`${API_BASE}/public/certificates/verify/${encodeURIComponent(clean)}`)
      .then(async (response) => ({
        status: response.status,
        ok: response.ok,
        data: await response.json().catch(() => ({})),
      }))
      .then(({ status, ok, data }) => {
        if (!active) return;
        if (status === 404) setResult({ valid: false });
        else if (!ok) {
          setError(data?.error?.message || 'Gagal memeriksa kode verifikasi.');
          setResult(null);
        } else {
          setResult(data);
        }
      })
      .catch(() => {
        if (active) {
          setError('Tidak dapat terhubung ke server verifikasi.');
          setResult(null);
        }
      });
    return () => {
      active = false;
    };
  }, [paramCode]);

  function handleSubmit(e) {
    e.preventDefault();
    const clean = queryCode.trim();
    if (!clean) return;
    if (clean === String(paramCode || '').trim()) {
      void verifyCode(clean);
    } else {
      void navigate(`/verify/${encodeURIComponent(clean)}`);
    }
  }

  const cert = result?.certificate;

  return (
    <div className="min-h-screen bg-[#f6f5f3] px-4 py-10 text-[#25292e] dark:bg-[#121212] dark:text-[#ededed]">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-2xl border border-[#e2dfda] bg-white p-6 shadow-sm dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-[#d71920]/10 text-[#d71920]">
              <Award className="size-6" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#666d75] dark:text-[#8f8f8f]">
                DENSO LMS · Portal Verifikasi Publik
              </p>
              <h1 className="text-xl font-bold">Verifikasi Keaslian Sertifikat</h1>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-2 sm:flex-row">
            <input
              id="verify-cert-code"
              name="code"
              type="text"
              value={queryCode}
              onChange={(e) => setQueryCode(e.target.value)}
              placeholder="Masukkan kode verifikasi QR / nomor kode"
              aria-label="Kode Verifikasi Sertifikat"
              className="h-11 flex-1 rounded-xl border border-[#e2dfda] bg-white px-3.5 text-sm font-mono text-[#25292e] outline-none focus:border-[#d71920] dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#ededed]"
            />
            <Button
              type="submit"
              variant="primary"
              loading={loading}
              icon={<Search className="size-4" />}
              className="h-11"
            >
              Verifikasi
            </Button>
          </form>

          {error && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          )}
        </div>

        <StatusBanner result={result} />

        {cert && (
          <div className="rounded-2xl border border-[#e2dfda] bg-white p-6 shadow-sm dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
            <h2 className="text-lg font-bold">{cert.title}</h2>
            {(cert.certificate_no || cert.certificateNo) && (
              <p className="mt-1 font-mono text-xs text-[#666d75] dark:text-[#8f8f8f]">
                No. Sertifikat: {cert.certificate_no || cert.certificateNo}
              </p>
            )}
            <dl className="mt-4 grid grid-cols-1 gap-4 border-t border-[#e2dfda] pt-4 text-sm sm:grid-cols-2 dark:border-[#2e2e2e]">
              <div>
                <dt className="text-[11px] font-semibold uppercase text-[#666d75] dark:text-[#8f8f8f]">
                  Nama Penerima
                </dt>
                <dd className="mt-0.5 font-semibold">{cert.recipient_name || cert.recipientName}</dd>
                {(cert.recipient_npk_masked || cert.recipientNpkMasked) && (
                  <dd className="font-mono text-xs text-[#666d75] dark:text-[#8f8f8f]">
                    {cert.recipient_npk_masked || cert.recipientNpkMasked}
                  </dd>
                )}
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase text-[#666d75] dark:text-[#8f8f8f]">
                  Program / Course
                </dt>
                <dd className="mt-0.5 font-semibold">
                  {cert.course_title || cert.courseTitle || 'Pelatihan DENSO LMS'}
                </dd>
                {(cert.course_code || cert.courseCode) && (
                  <dd className="font-mono text-xs text-[#666d75] dark:text-[#8f8f8f]">
                    {cert.course_code || cert.courseCode}
                  </dd>
                )}
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase text-[#666d75] dark:text-[#8f8f8f]">
                  Tanggal Terbit
                </dt>
                <dd className="mt-0.5 inline-flex items-center gap-1.5 font-medium">
                  <Calendar className="size-3.5 text-[#666d75]" />
                  <span>
                    {cert.issued_at || cert.issuedAt
                      ? new Date(cert.issued_at || cert.issuedAt).toLocaleDateString('id-ID')
                      : '—'}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase text-[#666d75] dark:text-[#8f8f8f]">
                  Berlaku Hingga
                </dt>
                <dd className="mt-0.5 font-medium">
                  {cert.expires_at || cert.expiresAt
                    ? new Date(cert.expires_at || cert.expiresAt).toLocaleDateString('id-ID')
                    : 'Berlaku Seumur Hidup'}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
