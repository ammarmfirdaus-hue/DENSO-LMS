import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/**
 * Tombol floating overlay "Kembali ke Atas" (Scroll-to-Top) di pojok kanan bawah.
 * Muncul otomatis saat halaman di-scroll > 200px dan responsif di desktop maupun mobile.
 */
export default function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    function handleScroll() {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      setVisible(y > 200);
    }
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <button
      type="button"
      data-dls-action-ignore="true"
      onClick={scrollToTop}
      aria-label="Kembali ke atas"
      title="Kembali ke atas"
      className={`fixed bottom-4 right-4 z-[55] grid size-11 cursor-pointer place-items-center rounded-full bg-primary text-white shadow-[0_8px_24px_rgba(220,38,38,0.35)] ring-2 ring-white/90 transition-all duration-200 hover:-translate-y-0.5 hover:bg-red-700 active:scale-95 sm:bottom-6 sm:right-6 sm:size-12 dark:ring-slate-900 ${
        visible
          ? 'pointer-events-auto translate-y-0 opacity-100'
          : 'pointer-events-none translate-y-3 opacity-0'
      }`}
    >
      <ArrowUp className="size-5 sm:size-5" aria-hidden="true" />
    </button>
  );
}

