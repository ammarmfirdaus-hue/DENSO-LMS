// SweetAlert2 wrapper exposing window.DLS dialog helpers styled for light/dark themes.
(function() {
    'use strict';

    // Wait for deferred SweetAlert2 to load before initializing window.DLS.
    function isDarkMode() {
        return document.documentElement.classList.contains('dark') ||
               document.documentElement.dataset.theme === 'dark';
    }

    function initDLS() {
        if (typeof Swal === 'undefined') {
            setTimeout(initDLS, 50);
            return;
        }

        var POPUP_CLASS = 'dls-swal-popup';

        // Initialize DLS modal helpers once SweetAlert2 is available.
        window.DLS = {
            // Opens a confirmation dialog and resolves to true when confirmed.
            confirm: function(options) {
                options = options || {};
                var danger = Boolean(options.danger || options.isDestructive);
                var dark = isDarkMode();
                return Swal.fire({
                    icon: options.icon || (danger ? 'warning' : 'question'),
                    title: options.title || 'Konfirmasi Tindakan',
                    text: options.text || '',
                    html: options.html,
                    showCancelButton: true,
                    confirmButtonText: options.confirmText || 'Ya, Lanjutkan',
                    cancelButtonText: options.cancelText || 'Batal',
                    reverseButtons: true,
                    iconColor: danger ? '#ef4444' : '#d71920',
                    confirmButtonColor: danger ? '#dc2626' : '#d71920',
                    cancelButtonColor: dark ? '#334155' : '#64748b',
                    background: dark ? '#0f172a' : '#ffffff',
                    color: dark ? '#f8fafc' : '#1e2329',
                    customClass: {
                        popup: POPUP_CLASS
                    }
                }).then(function(result) {
                    return result.isConfirmed;
                });
            },

            // Opens a success alert dialog.
            success: function(title, text, opts) {
                opts = opts || {};
                var dark = isDarkMode();
                return Swal.fire({
                    icon: 'success',
                    title: title || 'Berhasil!',
                    text: text || '',
                    footer: opts.footer || undefined,
                    showCloseButton: true,
                    confirmButtonText: opts.confirmText || 'Selesai',
                    confirmButtonColor: '#10b981',
                    iconColor: '#10b981',
                    timer: opts.timer || undefined,
                    timerProgressBar: Boolean(opts.timer),
                    background: dark ? '#0f172a' : '#ffffff',
                    color: dark ? '#f8fafc' : '#1e2329',
                    customClass: {
                        popup: POPUP_CLASS
                    }
                });
            },

            // Opens an error alert dialog.
            error: function(title, text, opts) {
                opts = opts || {};
                var dark = isDarkMode();
                return Swal.fire({
                    icon: 'error',
                    title: title || 'Gagal!',
                    text: text || 'Terjadi kendala sistem.',
                    footer: opts.footer || undefined,
                    showCloseButton: true,
                    confirmButtonText: opts.confirmText || 'Mengerti',
                    confirmButtonColor: '#ef4444',
                    iconColor: '#ef4444',
                    background: dark ? '#0f172a' : '#ffffff',
                    color: dark ? '#f8fafc' : '#1e2329',
                    customClass: {
                        popup: POPUP_CLASS
                    }
                });
            },

            // Opens a warning alert dialog.
            warning: function(title, text, opts) {
                opts = opts || {};
                var dark = isDarkMode();
                return Swal.fire({
                    icon: 'warning',
                    title: title || 'Perhatian!',
                    text: text || '',
                    footer: opts.footer || undefined,
                    showCloseButton: true,
                    confirmButtonText: opts.confirmText || 'Mengerti',
                    confirmButtonColor: '#f59e0b',
                    iconColor: '#f59e0b',
                    background: dark ? '#0f172a' : '#ffffff',
                    color: dark ? '#f8fafc' : '#1e2329',
                    customClass: {
                        popup: POPUP_CLASS
                    }
                });
            },

            // Opens an informational alert dialog.
            info: function(title, text, opts) {
                opts = opts || {};
                var dark = isDarkMode();
                return Swal.fire({
                    icon: 'info',
                    title: title || 'Informasi',
                    text: text || '',
                    footer: opts.footer || undefined,
                    showCloseButton: true,
                    confirmButtonText: opts.confirmText || 'Baik',
                    confirmButtonColor: '#2563eb',
                    iconColor: '#3b82f6',
                    background: dark ? '#0f172a' : '#ffffff',
                    color: dark ? '#f8fafc' : '#1e2329',
                    customClass: {
                        popup: POPUP_CLASS
                    }
                });
            },

            // Opens a text/textarea prompt dialog; resolves to trimmed input or null if cancelled.
            prompt: function(options) {
                options = options || {};
                var dark = isDarkMode();
                return Swal.fire({
                    icon: options.icon || 'question',
                    title: options.title || 'Masukkan Keterangan',
                    text: options.text || '',
                    input: options.inputType || 'textarea',
                    inputValue: options.inputValue || '',
                    inputPlaceholder: options.inputPlaceholder || 'Ketik di sini...',
                    showCancelButton: true,
                    confirmButtonText: options.confirmText || 'Kirim',
                    cancelButtonText: options.cancelText || 'Batal',
                    reverseButtons: true,
                    confirmButtonColor: options.danger ? '#dc2626' : '#d71920',
                    cancelButtonColor: dark ? '#334155' : '#64748b',
                    background: dark ? '#0f172a' : '#ffffff',
                    color: dark ? '#f8fafc' : '#1e2329',
                    customClass: {
                        popup: POPUP_CLASS
                    },
                    inputValidator: function(value) {
                        if (!value?.trim()) {
                            return 'Kolom ini tidak boleh kosong!';
                        }
                        return undefined;
                    }
                }).then(function(result) {
                    if (result.isConfirmed) {
                        return result.value ? result.value.trim() : '';
                    }
                    return null;
                });
            },

            // Shows a top-right auto-dismissing toast notification.
            toast: function(title, icon) {
                var dark = isDarkMode();
                return Swal.fire({
                    toast: true,
                    position: 'top-end',
                    icon: icon || 'info',
                    title: title,
                    showConfirmButton: false,
                    timer: 3500,
                    timerProgressBar: true,
                    background: dark ? '#1e293b' : '#ffffff',
                    color: dark ? '#f8fafc' : '#0f172a'
                });
            },

            // Displays a blocking loading spinner modal.
            loading: function(title, text) {
                var dark = isDarkMode();
                return Swal.fire({
                    title: title || 'Memproses...',
                    text: text || 'Mohon tunggu sebentar.',
                    allowOutsideClick: false,
                    allowEscapeKey: false,
                    showConfirmButton: false,
                    background: dark ? '#0f172a' : '#ffffff',
                    color: dark ? '#f8fafc' : '#1e2329',
                    customClass: {
                        popup: POPUP_CLASS
                    },
                    didOpen: function() {
                        Swal.showLoading();
                    }
                });
            },

            close: function() {
                Swal.close();
            }
        };

        // Notify listeners waiting for deferred window.DLS initialization.
        if (typeof CustomEvent !== 'undefined') {
            window.dispatchEvent(new CustomEvent('DLSReady'));
        }
    }

    // Start initialization
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDLS);
    } else {
        initDLS();
    }
})();
