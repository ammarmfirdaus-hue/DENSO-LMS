import React from 'react';
import PropTypes from 'prop-types';
import { ArrowLeft, Home } from 'lucide-react';

const ERROR_CATALOG = {
  400: {
    title: 'Permintaan Tidak Valid',
    message: 'Format permintaan tidak valid atau tidak dapat dibaca. Periksa kembali input Anda.',
  },
  401: {
    title: 'Tidak Terautentikasi',
    message: 'Sesi Anda belum aktif atau telah berakhir. Silakan masuk kembali untuk melanjutkan.',
  },
  403: {
    title: 'Akses Ditolak',
    message: 'Anda tidak memiliki izin untuk mengakses halaman atau melakukan tindakan ini.',
  },
  404: {
    title: 'Halaman Tidak Ditemukan',
    message: 'Halaman yang Anda cari tidak tersedia, telah dipindahkan, atau alamat URL tidak valid.',
  },
  413: {
    title: 'Request Terlalu Besar',
    message: 'Ukuran data yang dikirim melebihi batas server. Kurangi ukuran lalu coba lagi.',
  },
  419: {
    title: 'Sesi Halaman Kedaluwarsa',
    message: 'Token keamanan halaman telah kedaluwarsa. Muat ulang halaman lalu coba kembali.',
  },
  429: {
    title: 'Terlalu Banyak Permintaan',
    message: 'Anda mengirim terlalu banyak permintaan dalam waktu singkat. Silakan tunggu beberapa saat.',
  },
  500: {
    title: 'Kesalahan Aplikasi',
    message: 'Terjadi gangguan tak terduga saat memuat halaman ini. Muat ulang halaman atau kembali ke Dashboard.',
  },
  503: {
    title: 'Layanan Sedang Tidak Tersedia',
    message: 'Server sedang dalam pemeliharaan atau tidak dapat dihubungi saat ini.',
  },
};

// Branded HTTP status error screen with history-back fallback to homeHref.
export function ErrorPage({ status = 404, title, message, homeHref = '/', homeLabel = 'Ke Dashboard' }) {
  const code = Number(status) || 404;
  const meta = ERROR_CATALOG[code] || ERROR_CATALOG[500];
  const displayTitle = title || meta.title;
  const displayMessage = message || meta.message;

  return (
    <main className="min-h-[75dvh] flex items-center justify-center p-6">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-8 sm:p-10 shadow-sm text-center">
        <div className="mb-6 flex justify-center">
          <img
            src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo.png`}
            alt="Logo DENSO"
            className="h-10 w-auto object-contain dark:hidden"
          />
          <img
            src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo-dark.png`}
            alt="Logo DENSO"
            className="hidden h-10 w-auto object-contain dark:block"
          />
        </div>

        <div className="mx-auto mb-4 inline-flex items-center rounded-full border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-1.5 text-[#DC2626] dark:text-red-400">
          <span className="font-mono text-sm font-bold tracking-widest">ERROR {code}</span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{displayTitle}</h1>

        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-[#8f8f8f]">{displayMessage}</p>

        <div className="mt-8 flex flex-col-reverse sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => {
              if (window.history.length > 1) window.history.back();
              else window.location.assign(homeHref);
            }}
            className="w-full sm:w-auto inline-flex h-10 items-center justify-center gap-2 rounded-full border border-slate-300 dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-5 text-sm font-semibold text-slate-700 dark:text-[#dedede] transition hover:bg-slate-50 dark:hover:bg-[#2e2e2e] cursor-pointer"
          >
            <ArrowLeft className="size-4" />
            <span>Kembali</span>
          </button>
          <a
            href={homeHref}
            className="w-full sm:w-auto inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] px-6 text-sm font-semibold text-white transition"
          >
            <Home className="size-4" />
            <span>{homeLabel}</span>
          </a>
        </div>
      </section>
    </main>
  );
}

ErrorPage.propTypes = {
  status: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  title: PropTypes.string,
  message: PropTypes.string,
  homeHref: PropTypes.string,
  homeLabel: PropTypes.string,
};

// Top-level React error boundary rendering the branded 500 error screen on uncaught render failures.
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#F8FAFC] dark:bg-[#121212] flex items-center justify-center">
          <ErrorPage status={500} />
        </div>
      );
    }
    return this.props.children;
  }
}

ErrorBoundary.propTypes = {
  children: PropTypes.node,
};

// Feature- or widget-scoped error boundary that isolates crashes without tearing down the app shell.
export class SectionErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
    this.handleRetry = this.handleRetry.bind(this);
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  handleRetry() {
    this.setState({ hasError: false });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-200 bg-red-50/70 p-6 text-center dark:border-red-900/50 dark:bg-red-950/20"
        >
          <p className="text-sm font-semibold text-red-700 dark:text-red-300">
            {this.props.title || 'Bagian ini gagal dimuat.'}
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="cursor-pointer rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 dark:border-red-800 dark:bg-neutral-900 dark:text-red-300 dark:hover:bg-neutral-800"
          >
            Coba Lagi
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

SectionErrorBoundary.propTypes = {
  children: PropTypes.node,
  title: PropTypes.string,
  resetKey: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};

export default ErrorPage;
