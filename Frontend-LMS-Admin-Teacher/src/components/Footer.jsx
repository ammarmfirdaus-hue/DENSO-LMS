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
  const [mapLoaded, setMapLoaded] = useState(false);

  // Requests browser geolocation to center the embedded map; silently retains the default coords on denial.
  function detectLocation() {
    setMapLoaded(true);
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
      className="w-full dls-card-surface rounded-2xl p-5 sm:p-7 shadow-xs border border-outline/70 dark:border-[#2e2e2e] transition-colors mt-auto mb-2"
      role="contentinfo"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[1.3fr_0.9fr_0.9fr_1.5fr] gap-6 items-start">
        {/* Kolom 1: Profil Perusahaan DENSO */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <img
              src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo.png`}
              alt="Logo DENSO"
              width="32"
              height="32"
              className="size-8 object-contain shrink-0 dark:hidden"
            />
            <img
              src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo-dark.png`}
              alt="Logo DENSO"
              width="32"
              height="32"
              className="size-8 object-contain shrink-0 hidden dark:block"
            />
            <div>
              <span className="block font-bold text-[14.5px] tracking-tight text-[#181824] dark:text-white leading-tight">
                DENSO Learning Management
              </span>
              <span className="block text-[10.5px] font-semibold text-[#DC2626] uppercase tracking-wider">
                PT DENSO MANUFACTURING INDONESIA
              </span>
            </div>
          </div>

          <p className="text-[12px] leading-relaxed text-[#64748B] dark:text-[#94A3B8] max-w-sm">
            Platform pembelajaran dan pelatihan digital mandiri karyawan untuk mendukung keunggulan operasional, keselamatan kerja (K3), dan inovasi berkelanjutan.
          </p>

          <div className="pt-1 space-y-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-[11.5px] font-medium text-slate-600 dark:text-[#b8b8b8]">
              <Headphones className="size-3.5 text-[#DC2626]" />
              <span>Helpdesk: 07:30 – 16:30 WIB</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1">
                <Phone className="size-3 text-[#64748B] dark:text-[#94A3B8]" />
                <span>(021) 651-2279</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Mail className="size-3 text-[#64748B] dark:text-[#94A3B8]" />
                <span>lms-support@denso.co.id</span>
              </span>
            </div>
          </div>
        </div>

        {/* Kolom 2: Navigasi Pembelajaran */}
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#181824] dark:text-[#F1F5F9] mb-3">
            Navigasi
          </h2>
          <ul className="flex flex-col gap-2 p-0 m-0 list-none">
            <li>
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-[12.5px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#EF4444] transition-all duration-150 hover:translate-x-0.5"
              >
                <Home className="size-3.5 shrink-0" />
                <span>Dashboard</span>
              </Link>
            </li>
            <li>
              <Link
                to="/courses"
                className="inline-flex items-center gap-2 text-[12.5px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#EF4444] transition-all duration-150 hover:translate-x-0.5"
              >
                <BookOpen className="size-3.5 shrink-0" />
                <span>Katalog Course</span>
              </Link>
            </li>
            <li>
              <Link
                to="/grades"
                className="inline-flex items-center gap-2 text-[12.5px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#EF4444] transition-all duration-150 hover:translate-x-0.5"
              >
                <Award className="size-3.5 shrink-0" />
                <span>Kelola Nilai</span>
              </Link>
            </li>
          </ul>
        </div>

        {/* Kolom 3: Dukungan & Akun */}
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#181824] dark:text-[#F1F5F9] mb-3">
            Bantuan
          </h2>
          <ul className="flex flex-col gap-2 p-0 m-0 list-none">
            <li>
              <Link
                to="/help"
                className="inline-flex items-center gap-2 text-[12.5px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#EF4444] transition-all duration-150 hover:translate-x-0.5"
              >
                <HelpCircle className="size-3.5 shrink-0 text-[#DC2626]" />
                <span>Panduan Pengguna</span>
              </Link>
            </li>
            <li>
              <Link
                to="/support-chat"
                className="inline-flex items-center gap-2 text-[12.5px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#EF4444] transition-all duration-150 hover:translate-x-0.5"
              >
                <MessageSquare className="size-3.5 shrink-0" />
                <span>Live Chat Help</span>
              </Link>
            </li>
            <li>
              <Link
                to="/users"
                className="inline-flex items-center gap-2 text-[12.5px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#EF4444] transition-all duration-150 hover:translate-x-0.5"
              >
                <Users className="size-3.5 shrink-0" />
                <span>Kelola Pengguna</span>
              </Link>
            </li>
          </ul>
        </div>

        {/* Kolom 4: Peta Lokasi Pengguna (Kompak & Simpel) */}
        <div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 shadow-xs dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/40">
            <div className="flex items-center justify-between pb-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-[#181824] dark:text-[#dedede]">
                <MapPin className="size-4 text-[#DC2626]" />
                <span>{isDetected ? 'Lokasi Anda Saat Ini' : 'Peta Lokasi'}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={detectLocation}
                  disabled={locating}
                  title="Lacak ulang lokasi saya"
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer disabled:opacity-50"
                >
                  {locating ? <Loader2 className="size-3 animate-spin" /> : <LocateFixed className="size-3" />}
                  <span>{locating ? 'Melacak...' : 'Lacak Saya'}</span>
                </button>
                <a
                  href={directUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Buka di Google Maps"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-white transition p-0.5"
                >
                  <ExternalLink className="size-3.5" />
                </a>
              </div>
            </div>

            {/* Viewport Peta Kompak (Tinggi 176px / h-44) */}
            <div className="relative h-44 w-full overflow-hidden rounded-lg bg-slate-100 dark:bg-[#121212] border border-slate-200/60 dark:border-[#2e2e2e]">
              {mapLoaded ? (
                <iframe
                  key={`${userCoords.lat}-${userCoords.lng}-${zoomLevel}`}
                  src={embedUrl}
                  title="Peta Lokasi Pengguna"
                  className="h-full w-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center">
                  <MapPin className="size-5 text-[#DC2626]" aria-hidden="true" />
                  <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                    Peta Lokasi PT DENSO Manufacturing Indonesia
                  </p>
                  <button
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setMapLoaded(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#181824] shadow-xs transition hover:border-[#DC2626]/40 hover:text-[#DC2626] dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-white"
                  >
                    Muat Peta Interaktif
                  </button>
                </div>
              )}
            </div>

            <div className="mt-2 flex items-center justify-between text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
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
                  onClick={() => { setMapLoaded(true); setZoomLevel((z) => Math.min(z + 1, 19)); }}
                  className="size-5 rounded border border-slate-200 dark:border-[#3f3f3f] grid place-items-center font-mono text-[10px] hover:bg-slate-200 dark:hover:bg-[#242424] cursor-pointer text-[#181824] dark:text-[#dedede]"
                  title="Perbesar"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => { setMapLoaded(true); setZoomLevel((z) => Math.max(z - 1, 10)); }}
                  className="size-5 rounded border border-slate-200 dark:border-[#3f3f3f] grid place-items-center font-mono text-[10px] hover:bg-slate-200 dark:hover:bg-[#242424] cursor-pointer text-[#181824] dark:text-[#dedede]"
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
      <div className="mt-6 pt-4 border-t border-slate-100 dark:border-[#2e2e2e]/80 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[11.5px] text-[#475569] dark:text-[#94A3B8]">
        <p>
          &copy; {currentYear} <strong className="font-semibold text-[#181824] dark:text-slate-200">PT DENSO Manufacturing Indonesia</strong>. Hak Cipta Dilindungi.
        </p>
        <div className="flex items-center gap-3">
          <Link
            to="/help"
            className="text-[#64748B] hover:text-[#DC2626] transition dark:text-[#94A3B8] dark:hover:text-white"
          >
            Panduan Penggunaan
          </Link>
          <span>&middot;</span>
          <Link
            to="/support-chat"
            className="text-[#64748B] hover:text-[#DC2626] transition dark:text-[#94A3B8] dark:hover:text-white"
          >
            Layanan Bantuan
          </Link>
        </div>
      </div>
    </footer>
  );
}
