import Swal from 'sweetalert2';

/**
 * Konfigurasi helper SweetAlert2 resmi untuk DENSO Learning Management System.
 * Menyediakan tampilan modal popup profesional, detail, dan responsive.
 */
const dlsSwal = Swal.mixin({
  customClass: {
    popup:
      'rounded-[14px] border border-[#E6E8EC] bg-white dark:border-slate-700/80 dark:bg-[#0f172a] p-6 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.22),0_4px_20px_rgba(15,23,42,0.08)] font-sans max-w-[420px] w-full',
    title: 'text-[17px] sm:text-[18px] font-semibold tracking-[-0.015em] text-[#1E2329] dark:text-slate-100',
    htmlContainer: 'text-[13px] sm:text-[13.5px] text-[#6B7280] dark:text-slate-400 leading-relaxed mt-2',
    confirmButton:
      'inline-flex items-center justify-center rounded-[7px] bg-primary px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(215,25,32,0.22)] hover:bg-primary-container active:scale-[0.98] transition cursor-pointer',
    cancelButton:
      'inline-flex items-center justify-center rounded-[7px] border border-[#E6E8EC] bg-white dark:border-slate-700 dark:bg-slate-800 px-4 py-2.5 text-[13px] font-medium text-[#4B5563] dark:text-slate-200 hover:bg-[#F8F9FB] hover:text-[#111827] dark:hover:bg-slate-700 active:scale-[0.98] transition cursor-pointer',
    denyButton:
      'inline-flex items-center justify-center rounded-[7px] bg-red-600 px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(220,38,38,0.22)] hover:bg-red-700 active:scale-[0.98] transition cursor-pointer',
  },
  buttonsStyling: false,
});

export const showAlert = {
  /**
   * Dialog Sukses dengan ikon dan pesan yang jelas.
   * @param {string} title
   * @param {string} [text]
   */
  success: (title, text = '') => {
    return dlsSwal.fire({
      icon: 'success',
      title: title || 'Berhasil!',
      text,
      confirmButtonText: 'Selesai',
      iconColor: '#10b981',
    });
  },

  /**
   * Dialog Error dengan ikon dan pesan masalah yang informatif.
   * @param {string} title
   * @param {string|Error} [text]
   */
  error: (title, text = '') => {
    const message = typeof text === 'string' ? text : text?.message || 'Terjadi kesalahan sistem.';
    return dlsSwal.fire({
      icon: 'error',
      title: title || 'Gagal!',
      text: message,
      confirmButtonText: 'Mengerti',
      iconColor: '#ef4444',
    });
  },

  /**
   * Dialog Peringatan (Warning).
   * @param {string} title
   * @param {string} [text]
   */
  warning: (title, text = '') => {
    return dlsSwal.fire({
      icon: 'warning',
      title: title || 'Perhatian!',
      text,
      confirmButtonText: 'Mengerti',
      iconColor: '#f59e0b',
    });
  },

  /**
   * Dialog Info.
   * @param {string} title
   * @param {string} [text]
   */
  info: (title, text = '') => {
    return dlsSwal.fire({
      icon: 'info',
      title: title || 'Informasi',
      text,
      confirmButtonText: 'Baik',
      iconColor: '#3b82f6',
    });
  },

  /**
   * Dialog Konfirmasi dengan SweetAlert2 (misal Hapus / Kirim / Publikasi).
   * @param {{
   *   title?: string,
   *   text?: string,
   *   confirmText?: string,
   *   cancelText?: string,
   *   icon?: 'warning'|'question'|'info'|'success'|'error',
   *   danger?: boolean
   * }} options
   * @returns {Promise<boolean>}
   */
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
      title,
      text,
      showCancelButton: true,
      confirmButtonText: confirmText,
      cancelButtonText: cancelText,
      reverseButtons: true,
      iconColor: danger ? '#dc2626' : '#d71920',
      customClass: {
        popup:
          'rounded-[14px] border border-[#E6E8EC] bg-white dark:border-slate-700/80 dark:bg-[#0f172a] p-6 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.22),0_4px_20px_rgba(15,23,42,0.08)] font-sans max-w-[420px] w-full',
        title: `text-[17px] sm:text-[18px] font-semibold tracking-[-0.015em] ${
          danger ? 'text-red-700 dark:text-red-400' : 'text-[#1E2329] dark:text-slate-100'
        }`,
        htmlContainer: 'text-[13px] sm:text-[13.5px] text-[#6B7280] dark:text-slate-400 leading-relaxed mt-2',
        confirmButton: danger
          ? 'inline-flex items-center justify-center rounded-[7px] bg-red-600 px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(220,38,38,0.24)] hover:bg-red-700 active:scale-[0.98] transition cursor-pointer'
          : 'inline-flex items-center justify-center rounded-[7px] bg-primary px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(215,25,32,0.22)] hover:bg-primary-container active:scale-[0.98] transition cursor-pointer',
        cancelButton:
          'inline-flex items-center justify-center rounded-[7px] border border-[#E6E8EC] bg-white dark:border-slate-700 dark:bg-slate-800 px-4 py-2.5 text-[13px] font-medium text-[#4B5563] dark:text-slate-200 hover:bg-[#F8F9FB] hover:text-[#111827] dark:hover:bg-slate-700 active:scale-[0.98] transition cursor-pointer',
      },
    });
    return result.isConfirmed;
  },

  /**
   * Dialog Input / Prompt (misal alasan penolakan, catatan evaluasi).
   * @param {{
   *   title?: string,
   *   text?: string,
   *   inputPlaceholder?: string,
   *   inputValue?: string,
   *   confirmText?: string,
   *   cancelText?: string,
   *   danger?: boolean,
   *   inputType?: 'text'|'textarea'
   * }} options
   * @returns {Promise<string|null>} null jika dibatalkan, string jika dikonfirmasi
   */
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
      title,
      text,
      input: inputType,
      inputValue,
      inputPlaceholder,
      showCancelButton: true,
      confirmButtonText: confirmText,
      cancelButtonText: cancelText,
      reverseButtons: true,
      iconColor: danger ? '#dc2626' : '#d71920',
      inputValidator: (value) => {
        if (!value || !value.trim()) {
          return 'Kolom ini wajib diisi!';
        }
      },
      customClass: {
        popup:
          'rounded-[14px] border border-[#E6E8EC] bg-white dark:border-slate-700/80 dark:bg-[#0f172a] p-6 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.22),0_4px_20px_rgba(15,23,42,0.08)] font-sans max-w-[460px] w-full',
        title: `text-[17px] sm:text-[18px] font-semibold tracking-[-0.015em] ${
          danger ? 'text-red-700 dark:text-red-400' : 'text-[#1E2329] dark:text-slate-100'
        }`,
        htmlContainer: 'text-[13px] sm:text-[13.5px] text-[#6B7280] dark:text-slate-400 leading-relaxed mt-2',
        input:
          'rounded-[8px] border border-[#E6E8EC] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#2B2F36] dark:text-slate-100 p-3 text-[13.5px] font-sans w-full outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 mt-3',
        confirmButton: danger
          ? 'inline-flex items-center justify-center rounded-[7px] bg-red-600 px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(220,38,38,0.24)] hover:bg-red-700 active:scale-[0.98] transition cursor-pointer'
          : 'inline-flex items-center justify-center rounded-[7px] bg-primary px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(215,25,32,0.22)] hover:bg-primary-container active:scale-[0.98] transition cursor-pointer',
        cancelButton:
          'inline-flex items-center justify-center rounded-[7px] border border-[#E6E8EC] bg-white dark:border-slate-700 dark:bg-slate-800 px-4 py-2.5 text-[13px] font-medium text-[#4B5563] dark:text-slate-200 hover:bg-[#F8F9FB] hover:text-[#111827] dark:hover:bg-slate-700 active:scale-[0.98] transition cursor-pointer',
      },
    });
    if (result.isConfirmed) {
      return result.value?.trim() || '';
    }
    return null;
  },

  /**
   * Toast notification di pojok kanan atas.
   * @param {string} title
   * @param {'success'|'error'|'info'|'warning'} [icon]
   */
  toast: (title, icon = 'success') => {
    return Swal.fire({
      toast: true,
      position: 'top-end',
      icon,
      title,
      showConfirmButton: false,
      timer: 3500,
      timerProgressBar: true,
      iconColor: icon === 'success' ? '#10b981' : icon === 'error' ? '#ef4444' : '#3b82f6',
      customClass: {
        popup:
          'rounded-2xl border border-outline/50 bg-white dark:border-slate-700 dark:bg-[#171e29] shadow-xl p-3.5 text-xs sm:text-sm font-sans text-on-surface dark:text-slate-100',
        title: 'text-xs sm:text-sm font-semibold text-on-surface dark:text-slate-100',
      },
    });
  },

  /**
   * Loading popup saat proses sedang dikirim ke server.
   * @param {string} [title]
   * @param {string} [text]
   */
  loading: (title = 'Memproses...', text = 'Mohon tunggu sebentar.') => {
    dlsSwal.fire({
      title,
      text,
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
