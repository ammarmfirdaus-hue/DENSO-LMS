document.addEventListener('DOMContentLoaded', function() {
    var toggleBtn = document.getElementById('togglePassword');
    var passwordInput = document.getElementById('inputPassword');

    if (toggleBtn && passwordInput) {
        toggleBtn.addEventListener('click', function() {
            var icon = this.querySelector('.material-symbols-outlined');
            if (passwordInput.type === 'password') {
                passwordInput.type = 'text';
                icon.textContent = 'visibility';
                toggleBtn.setAttribute('aria-pressed', 'true');
            } else {
                passwordInput.type = 'password';
                icon.textContent = 'visibility_off';
                toggleBtn.setAttribute('aria-pressed', 'false');
            }
        });
    }

    var form = document.getElementById('loginForm');
    if (!form) return;
    var npkInput = document.getElementById('inputNpk');
    var rememberInput = document.getElementById('inputRememberMe');
    var inputs = form.querySelectorAll('input[required]');
    var submitButton = document.getElementById('btnLogin');

    try {
        var rememberedNpk = localStorage.getItem('dls_student_remember_npk');
        if (rememberedNpk && npkInput && !npkInput.value) {
            npkInput.value = rememberedNpk;
            if (rememberInput) rememberInput.checked = true;
        }
        form.addEventListener('submit', function() {
            if (rememberInput && rememberInput.checked && npkInput && npkInput.value.trim()) {
                localStorage.setItem('dls_student_remember_npk', npkInput.value.trim());
            } else {
                localStorage.removeItem('dls_student_remember_npk');
            }
        });
    } catch (e) {}

    inputs.forEach(function(input) {
        input.addEventListener('blur', function() {
            if (this.value.trim() === '') {
                this.classList.add('border-red-500');
                this.classList.remove('border-slate-300');
            } else {
                this.classList.remove('border-red-500');
                this.classList.add('border-slate-300');
            }
        });
        input.addEventListener('focus', function() {
            this.classList.remove('border-red-500');
            this.classList.add('border-slate-300');
        });
    });

    var contactAdminBtn = document.getElementById('btnContactAdmin');
    if (contactAdminBtn) {
        contactAdminBtn.addEventListener('click', function() {
            var showHelp = function(DLS) {
                if (DLS && typeof DLS.info === 'function') {
                    DLS.info(
                        'Bantuan Akses LMS',
                        'Pembuatan akun dan hak akses dikelola terpusat oleh Admin LMS DENSO. Hubungi tim LMS untuk bantuan aktivasi.'
                    );
                }
            };
            if (window.DLS) showHelp(window.DLS);
            else window.addEventListener('DLSReady', function() { showHelp(window.DLS); }, { once: true });
        });
    }

    form.addEventListener('submit', function(event) {
        if (!form.reportValidity()) {
            event.preventDefault();
            return;
        }
        submitButton.disabled = true;
        submitButton.setAttribute('aria-busy', 'true');
        submitButton.innerHTML = '<span>Memproses...</span>';
    });

    window.addEventListener('pageshow', function() {
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.removeAttribute('aria-busy');
            submitButton.innerHTML = '<span>Masuk ke Portal</span>';
        }
    });

    var modalEl = document.getElementById('dlsAuthModalPayload');
    if (modalEl && modalEl.textContent) {
        if (window.history && window.history.replaceState) {
            window.history.replaceState(null, '', './?route=/login');
        }
        try {
            var payload = JSON.parse(modalEl.textContent);
            var run = function(DLS) {
                if (!DLS) return;
                var fn = DLS[payload.type] || DLS.info;
                fn(payload.title, payload.text, { confirmText: payload.confirmText, footer: payload.footer });
            };
            if (window.DLS) run(window.DLS);
            else window.addEventListener('DLSReady', function() { run(window.DLS); }, { once: true });
        } catch (e) {}
    }
});

