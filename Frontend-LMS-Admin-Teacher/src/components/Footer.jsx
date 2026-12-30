import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useLang } from '../utils/i18n';
import {
  MapPin,
  ExternalLink,
  LocateFixed,
  Loader2,
  Headphones,
  Phone,
  Mail,
  Home,
  BookOpen,
  Award,
  HelpCircle,
  MessageSquare,
  Users
} from 'lucide-react';

const DEFAULT_COORDS = {
  lat: -6.2088,
  lng: 106.8456,
  label: 'Indonesia'
};

// Portal footer with quick links and an embedded Google Map centered on geolocation (or Indonesia default).
export default function Footer() {
  const { locale } = useLang();
  const [userCoords, setUserCoords] = useState(DEFAULT_COORDS);
  const [isDetected, setIsDetected] = useState(false);
  const [locating, setLocating] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(14);

  // Requests browser geolocation to center the embedded map; silently retains the default coords on denial.
  function detectLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          label: 'Lokasi Anda'
        });
        setIsDetected(true);
        setLocating(false);
      },
      (err) => {
        console.warn('Geolocation:', err.message);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  }

  // Geolocation is only requested on explicit "Lacak Saya" click to avoid console errors and permission prompts on load.

  const embedUrl = useMemo(() => {
    const hl = locale === 'en' ? 'en' : 'id';
    return `https://maps.google.com/maps?q=${userCoords.lat},${userCoords.lng}&hl=${hl}&z=${zoomLevel}&ie=UTF8&iwloc=&output=embed`;
  }, [userCoords.lat, userCoords.lng, zoomLevel, locale]);

  const directUrl = useMemo(() => {
    return `https://www.google.com/maps/search/?api=1&query=${userCoords.lat},${userCoords.lng}`;
  }, [userCoords.lat, userCoords.lng]);

  const currentYear = new Date().getFullYear();

  return (
    <footer
      id="dlsAdminTeacherFooter"
      className="mt-auto w-full rounded-none border-x-0 border-b-0 border-t border-[#24262D] bg-black px-3 py-6 text-white transition-colors sm:px-6 sm:py-8 lg:px-8 2xl:px-10"
      role="contentinfo"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[1.3fr_0.9fr_0.9fr_1.5fr] gap-6 items-start">
        {/* Kolom 1: Profil Perusahaan DENSO */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <img
              src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo-dark.png`}
              alt="Logo DENSO"
              width="32"
              height="32"
              className="size-8 object-contain shrink-0"
            />
            <div>
              <span className="block font-bold text-[14.5px] tracking-tight text-white leading-tight">
                DENSO Learning Management
              </span>
              <span className="block text-[10.5px] font-semibold text-[#F87171] uppercase tracking-wider">
                PT DENSO MANUFACTURING INDONESIA
              </span>
            </div>
          </div>

          <p className="text-[12px] leading-relaxed text-slate-300 max-w-sm">
            Platform pembelajaran dan pelatihan digital mandiri karyawan untuk mendukung keunggulan operasional, keselamatan kerja (K3), dan inovasi berkelanjutan.
          </p>

          <div className="pt-1 space-y-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/15 text-[11.5px] font-medium text-slate-200">
              <Headphones className="size-3.5 text-[#F87171]" />
              <span>Helpdesk: 07:30 – 16:30 WIB</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Phone className="size-3 text-slate-400" />
                <span>(021) 651-2279</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Mail className="size-3 text-slate-400" />
                <span>lms-support@denso.co.id</span>
              </span>
            </div>
          </div>
        </div>

        {/* Kolom 2: Navigasi Pembelajaran */}
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-white mb-3">
            Navigasi
          </h2>
          <ul className="flex flex-col gap-2 p-0 m-0 list-none">
            <li>
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-[12.5px] text-slate-300 hover:text-[#F87171] transition-all duration-150 hover:translate-x-0.5"
              >
                <Home className="size-3.5 shrink-0" />
                <span>Dashboard</span>
              </Link>
            </li>
            <li>
              <Link
                to="/courses"
                className="inline-flex items-center gap-2 text-[12.5px] text-slate-300 hover:text-[#F87171] transition-all duration-150 hover:translate-x-0.5"
              >
                <BookOpen className="size-3.5 shrink-0" />
                <span>Katalog Course</span>
              </Link>
            </li>
            <li>
              <Link
                to="/grades"
                className="inline-flex items-center gap-2 text-[12.5px] text-slate-300 hover:text-[#F87171] transition-all duration-150 hover:translate-x-0.5"
              >
                <Award className="size-3.5 shrink-0" />
                <span>Kelola Nilai</span>
              </Link>
            </li>
          </ul>
        </div>

        {/* Kolom 3: Dukungan & Akun */}
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-white mb-3">
            Bantuan
          </h2>
          <ul className="flex flex-col gap-2 p-0 m-0 list-none">
            <li>
              <Link
                to="/help"
                className="inline-flex items-center gap-2 text-[12.5px] text-slate-300 hover:text-[#F87171] transition-all duration-150 hover:translate-x-0.5"
              >
                <HelpCircle className="size-3.5 shrink-0 text-[#F87171]" />
                <span>Panduan Pengguna</span>
              </Link>
            </li>
            <li>
              <Link
                to="/support-chat"
                className="inline-flex items-center gap-2 text-[12.5px] text-slate-300 hover:text-[#F87171] transition-all duration-150 hover:translate-x-0.5"
              >
                <MessageSquare className="size-3.5 shrink-0" />
                <span>Live Chat Help</span>
              </Link>
            </li>
            <li>
              <Link
                to="/users"
                className="inline-flex items-center gap-2 text-[12.5px] text-slate-300 hover:text-[#F87171] transition-all duration-150 hover:translate-x-0.5"
              >
                <Users className="size-3.5 shrink-0" />
                <span>Kelola Pengguna</span>
              </Link>
            </li>
          </ul>
        </div>

        {/* Column 4: Compact user location map */}
        <div>
          <div className="rounded-xl border border-[#24262D] bg-[#0D0F14] p-3 shadow-xs">
            <div className="flex items-center justify-between pb-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-white">
                <MapPin className="size-4 text-[#F87171]" />
                <span>{isDetected ? 'Lokasi Anda Saat Ini' : 'Peta Lokasi'}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  data-dls-spin-managed="true"
                  onClick={detectLocation}
                  disabled={locating}
                  aria-busy={locating || undefined}
                  title="Lacak ulang lokasi saya"
                  className="relative inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[#F87171] hover:bg-white/10 transition cursor-pointer disabled:opacity-60"
                >
                  <span className={`inline-flex items-center gap-1 ${locating ? 'opacity-0 invisible' : ''}`}>
                    <LocateFixed className="size-3" />
                    <span>Lacak Saya</span>
                  </span>
                  {locating && (
                    <span className="dls-btn-spinner-wrap" aria-hidden="true">
                      <Loader2 className="size-3 animate-spin" />
                    </span>
                  )}
                </button>
                <a
                  href={directUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Buka di Google Maps"
                  className="text-slate-400 hover:text-white transition p-0.5"
                >
                  <ExternalLink className="size-3.5" />
                </a>
              </div>
            </div>

            {/* Viewport Peta Kompak (Tinggi 176px / h-44) */}
            <div className="relative h-44 w-full overflow-hidden rounded-lg bg-[#14171F] border border-[#262933]">
              <iframe
                key={`${userCoords.lat}-${userCoords.lng}-${zoomLevel}`}
                src={embedUrl}
                title="Peta Lokasi Pengguna"
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-[10.5px] text-slate-400">
              <span className="truncate mr-2">
                {(() => {
                  if (locating) return 'Mendeteksi titik koordinat...';
                  if (isDetected) return 'Koordinat terdeteksi dari browser Anda.';
                  return 'Klik "Lacak Saya" untuk mengaktifkan titik presisi.';
                })()}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.min(z + 1, 19))}
                  className="size-5 rounded border border-[#2E323D] bg-[#14171F] grid place-items-center font-mono text-[10px] hover:bg-white/15 cursor-pointer text-slate-200"
                  title="Perbesar"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.max(z - 1, 10))}
                  className="size-5 rounded border border-[#2E323D] bg-[#14171F] grid place-items-center font-mono text-[10px] hover:bg-white/15 cursor-pointer text-slate-200"
                  title="Perkecil"
                >
                  −
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bar Bagian Bawah: Hak Cipta */}
      <div className="mt-6 pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[11.5px] text-slate-400">
        <p>
          &copy; {currentYear} <strong className="font-semibold text-white">PT DENSO Manufacturing Indonesia</strong>. Hak Cipta Dilindungi.
        </p>
        <div className="flex items-center gap-3">
          <Link
            to="/help"
            className="text-slate-300 hover:text-white transition"
          >
            Panduan Penggunaan
          </Link>
          <span>&middot;</span>
          <Link
            to="/support-chat"
            className="text-slate-300 hover:text-white transition"
          >
            Layanan Bantuan
          </Link>
        </div>
      </div>
    </footer>
  );
}
