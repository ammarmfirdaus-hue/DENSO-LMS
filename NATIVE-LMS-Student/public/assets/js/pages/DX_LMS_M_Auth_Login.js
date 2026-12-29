function initPasswordToggle() {
    var toggleBtn = document.getElementById('togglePassword');
    var passwordInput = document.getElementById('inputPassword');
    if (!toggleBtn || !passwordInput) return;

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

function initRememberMeNpk(form) {
    var npkInput = document.getElementById('inputNpk');
    var rememberInput = document.getElementById('inputRememberMe');
    try {
        var rememberedNpk = localStorage.getItem('dls_student_remember_npk');
        if (rememberedNpk && npkInput && !npkInput.value) {
            npkInput.value = rememberedNpk;
            if (rememberInput) rememberInput.checked = true;
        }
        form.addEventListener('submit', function() {
            if (rememberInput?.checked && npkInput?.value.trim()) {
                localStorage.setItem('dls_student_remember_npk', npkInput.value.trim());
            } else {
                localStorage.removeItem('dls_student_remember_npk');
            }
        });
    } catch {
        // Ignore localStorage failures in restricted browser environments.
    }
}

function bindRequiredInputValidation(inputs) {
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
}

function showAdminAccessHelp(DLS) {
    if (typeof DLS?.info === 'function') {
        DLS.info(
            'Bantuan Akses LMS',
            'Pembuatan akun dan hak akses dikelola terpusat oleh Admin LMS DENSO. Hubungi tim LMS untuk bantuan aktivasi.'
        );
    }
}

function initContactAdminHelp() {
    var contactAdminBtn = document.getElementById('btnContactAdmin');
    if (!contactAdminBtn) return;
    contactAdminBtn.addEventListener('click', function() {
        if (window.DLS) showAdminAccessHelp(window.DLS);
        else window.addEventListener('DLSReady', function() { showAdminAccessHelp(window.DLS); }, { once: true });
    });
}

function initAuthModalFromPayload() {
    var modalEl = document.getElementById('dlsAuthModalPayload');
    if (!modalEl?.textContent) return;
    if (window.history?.replaceState) {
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
    } catch {
        // Ignore malformed server auth modal JSON payload.
    }
}

document.addEventListener('DOMContentLoaded', function() {
    initPasswordToggle();

    var form = document.getElementById('loginForm');
    if (!form) return;
    var submitButton = document.getElementById('btnLogin');

    initRememberMeNpk(form);
    bindRequiredInputValidation(form.querySelectorAll('input[required]'));
    initContactAdminHelp();

    form.addEventListener('submit', function(event) {
        if (!form.reportValidity()) {
            event.preventDefault();
            return;
        }
        if (window.dlsButtonLoading?.start) {
            window.dlsButtonLoading.start(submitButton, { minMs: 1500, timeoutMs: 25000 });
        } else {
            submitButton.disabled = true;
            submitButton.setAttribute('aria-busy', 'true');
        }
    });

    window.addEventListener('pageshow', function() {
        if (submitButton) {
            if (window.dlsButtonLoading?.stop) {
                window.dlsButtonLoading.stop(submitButton);
            } else {
                submitButton.disabled = false;
                submitButton.removeAttribute('aria-busy');
            }
        }
    });

    initAuthModalFromPayload();
});

