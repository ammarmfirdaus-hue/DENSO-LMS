import Swal from 'sweetalert2';
import { translateRaw } from './i18n/translator';

function isEnLocale() {
  return typeof document !== 'undefined' && document.documentElement?.getAttribute('lang') === 'en';
}

function trAlert(value) {
  if (!value || typeof value !== 'string' || !isEnLocale()) return value;
  const direct = translateRaw(value);
  if (direct !== null) return direct;
  if (value.includes('\n')) {
    return value
      .split('\n')
      .map((line) => translateRaw(line) || line)
      .join('\n');
  }
  return value;
}

// Branded SweetAlert2 wrapper providing consistent dialogs, prompts, and loading states.
const dlsSwal = Swal.mixin({
  customClass: {
    popup:
      'rounded-[14px] border border-[#E6E8EC] bg-white dark:border-[#3f3f3f]/80 dark:bg-[#1a1a1a] p-6 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.22),0_4px_20px_rgba(15,23,42,0.08)] font-sans max-w-[420px] w-full',
    title: 'text-[17px] sm:text-[18px] font-semibold tracking-[-0.015em] text-[#1E2329] dark:text-[#ededed]',
    htmlContainer: 'text-[13px] sm:text-[13.5px] text-[#6B7280] dark:text-[#8f8f8f] leading-relaxed mt-2',
    confirmButton:
      'inline-flex items-center justify-center rounded-[7px] bg-primary px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(215,25,32,0.22)] hover:bg-primary-container active:scale-[0.98] transition cursor-pointer',
    cancelButton:
      'inline-flex items-center justify-center rounded-[7px] border border-[#E6E8EC] bg-white dark:border-[#3f3f3f] dark:bg-[#242424] px-4 py-2.5 text-[13px] font-medium text-[#4B5563] dark:text-[#dedede] hover:bg-[#F8F9FB] hover:text-[#111827] dark:hover:bg-[#2e2e2e] active:scale-[0.98] transition cursor-pointer',
    denyButton:
      'inline-flex items-center justify-center rounded-[7px] bg-red-600 px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(220,38,38,0.22)] hover:bg-red-700 active:scale-[0.98] transition cursor-pointer',
  },
  buttonsStyling: false,
});

export const showAlert = {
  // Success feedback modal.
  success: (title, text = '') => {
    return dlsSwal.fire({
      icon: 'success',
      title: trAlert(title || 'Berhasil!'),
      text: trAlert(text),
      confirmButtonText: trAlert('Selesai'),
      iconColor: '#10b981',
    });
  },

  // Error feedback modal; accepts either a string or an Error object.
  error: (title, text = '') => {
    const message = typeof text === 'string' ? text : text?.message || 'Terjadi kesalahan sistem.';
    return dlsSwal.fire({
      icon: 'error',
      title: trAlert(title || 'Gagal!'),
      text: trAlert(message),
      confirmButtonText: trAlert('Mengerti'),
      iconColor: '#ef4444',
    });
  },

  // Warning feedback modal.
  warning: (title, text = '') => {
    return dlsSwal.fire({
      icon: 'warning',
      title: trAlert(title || 'Perhatian!'),
      text: trAlert(text),
      confirmButtonText: trAlert('Mengerti'),
      iconColor: '#f59e0b',
    });
  },

  // Informational feedback modal.
  info: (title, text = '') => {
    return dlsSwal.fire({
      icon: 'info',
      title: trAlert(title || 'Informasi'),
      text: trAlert(text),
      confirmButtonText: trAlert('Baik'),
      iconColor: '#3b82f6',
    });
  },

    // Shows a confirmation dialog and resolves to true when accepted.
  confirm: async ({
    title = 'Konfirmasi Tindakan',
    text = 'Apakah Anda yakin ingin melanjutkan?',
    confirmText = 'Ya, Lanjutkan',
    cancelText = 'Batal',
    icon = 'warning',
    danger = false,
  } = {}) => {
    const result = await dlsSwal.fire({
      icon,
      title: trAlert(title),
      text: trAlert(text),
      showCancelButton: true,
      confirmButtonText: trAlert(confirmText),
      cancelButtonText: trAlert(cancelText),
      reverseButtons: true,
      iconColor: danger ? '#dc2626' : '#d71920',
      customClass: {
        popup:
          'rounded-[14px] border border-[#E6E8EC] bg-white dark:border-[#3f3f3f]/80 dark:bg-[#1a1a1a] p-6 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.22),0_4px_20px_rgba(15,23,42,0.08)] font-sans max-w-[420px] w-full',
        title: `text-[17px] sm:text-[18px] font-semibold tracking-[-0.015em] ${
          danger ? 'text-red-700 dark:text-red-400' : 'text-[#1E2329] dark:text-[#ededed]'
        }`,
        htmlContainer: 'text-[13px] sm:text-[13.5px] text-[#6B7280] dark:text-[#8f8f8f] leading-relaxed mt-2',
        confirmButton: danger
          ? 'inline-flex items-center justify-center rounded-[7px] bg-red-600 px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(220,38,38,0.24)] hover:bg-red-700 active:scale-[0.98] transition cursor-pointer'
          : 'inline-flex items-center justify-center rounded-[7px] bg-primary px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(215,25,32,0.22)] hover:bg-primary-container active:scale-[0.98] transition cursor-pointer',
        cancelButton:
          'inline-flex items-center justify-center rounded-[7px] border border-[#E6E8EC] bg-white dark:border-[#3f3f3f] dark:bg-[#242424] px-4 py-2.5 text-[13px] font-medium text-[#4B5563] dark:text-[#dedede] hover:bg-[#F8F9FB] hover:text-[#111827] dark:hover:bg-[#2e2e2e] active:scale-[0.98] transition cursor-pointer',
      },
    });
    return result.isConfirmed;
  },

    // Prompts the user for text input and returns the value or null if canceled.
  prompt: async ({
    title = 'Masukkan Keterangan',
    text = '',
    inputPlaceholder = 'Ketik di sini...',
    inputValue = '',
    confirmText = 'Kirim',
    cancelText = 'Batal',
    danger = false,
    inputType = 'textarea',
  } = {}) => {
    const result = await dlsSwal.fire({
      icon: danger ? 'warning' : 'info',
      title: trAlert(title),
      text: trAlert(text),
      input: inputType,
      inputValue,
      inputPlaceholder: trAlert(inputPlaceholder),
      showCancelButton: true,
      confirmButtonText: trAlert(confirmText),
      cancelButtonText: trAlert(cancelText),
      reverseButtons: true,
      iconColor: danger ? '#dc2626' : '#d71920',
      inputValidator: (value) => {
        if (!value || !value.trim()) {
          return trAlert('Kolom ini wajib diisi!');
        }
      },
      customClass: {
        popup:
          'rounded-[14px] border border-[#E6E8EC] bg-white dark:border-[#3f3f3f]/80 dark:bg-[#1a1a1a] p-6 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.22),0_4px_20px_rgba(15,23,42,0.08)] font-sans max-w-[460px] w-full',
        title: `text-[17px] sm:text-[18px] font-semibold tracking-[-0.015em] ${
          danger ? 'text-red-700 dark:text-red-400' : 'text-[#1E2329] dark:text-[#ededed]'
        }`,
        htmlContainer: 'text-[13px] sm:text-[13.5px] text-[#6B7280] dark:text-[#8f8f8f] leading-relaxed mt-2',
        input:
          'rounded-[8px] border border-[#E6E8EC] dark:border-[#3f3f3f] bg-white dark:bg-[#1a1a1a] text-[#2B2F36] dark:text-[#ededed] p-3 text-[13.5px] font-sans w-full outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 mt-3',
        confirmButton: danger
          ? 'inline-flex items-center justify-center rounded-[7px] bg-red-600 px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(220,38,38,0.24)] hover:bg-red-700 active:scale-[0.98] transition cursor-pointer'
          : 'inline-flex items-center justify-center rounded-[7px] bg-primary px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(215,25,32,0.22)] hover:bg-primary-container active:scale-[0.98] transition cursor-pointer',
        cancelButton:
          'inline-flex items-center justify-center rounded-[7px] border border-[#E6E8EC] bg-white dark:border-[#3f3f3f] dark:bg-[#242424] px-4 py-2.5 text-[13px] font-medium text-[#4B5563] dark:text-[#dedede] hover:bg-[#F8F9FB] hover:text-[#111827] dark:hover:bg-[#2e2e2e] active:scale-[0.98] transition cursor-pointer',
      },
    });
    if (result.isConfirmed) {
      return result.value?.trim() || '';
    }
    return null;
  },

  // Blocking loading modal shown while requests are in flight; close with showAlert.close().
  loading: (title = 'Memproses...', text = 'Mohon tunggu sebentar.') => {
    void dlsSwal.fire({
      title: trAlert(title),
      text: trAlert(text),
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });
  },

  close: () => {
    Swal.close();
  },
};

export default showAlert;
