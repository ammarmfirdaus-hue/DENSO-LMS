// Handles 2FA method switching, WebAuthn device enrollment, notification preference switches, and theme UI sync.
(function() {
    var card = document.getElementById('twoFactorCard');
    if (card && window.DLSWebAuthn) {
        var csrf = card.dataset.csrf || '';
        var msgEl = document.getElementById('twoFactorStatusMsg');
        var badgeEl = document.getElementById('twoFactorActiveBadge');
        var webPanel = document.getElementById('twoFactorWebauthnPanel');
        var emailPanel = document.getElementById('twoFactorEmailPanel');
        var listEl = document.getElementById('twoFactorDevicesList');
        var labelInput = document.getElementById('twoFactorDeviceLabel');
        var regBtn = document.getElementById('btnRegisterFingerprint');
        var maskedEmailEl = document.getElementById('twoFactorMaskedEmail');
        var btnEnableEmail = document.getElementById('btnEnableEmailOtp');
        var btnEnableEmailText = document.getElementById('btnEnableEmailOtpText');
        var confirmBox = document.getElementById('twoFactorEmailConfirmBox');
        var setupOtpInput = document.getElementById('twoFactorSetupOtpInput');
        var btnConfirmOtp = document.getElementById('btnConfirmEmailOtp');
        var tabBtns = Array.prototype.slice.call(card.querySelectorAll('.twofa-tab'));

        var currentMethod = 'none';
        var selectedTab = 'none';
        var deviceCount = 0;

        function showMsg(text, isErr) {
            msgEl.textContent = text;
            msgEl.className = 'rounded-lg border px-3 py-2 text-xs font-medium ' + (isErr
                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300');
        }

        function syncTabsUI(tab) {
            selectedTab = tab;
            tabBtns.forEach(function(b) {
                var active = b.dataset['2faMethod'] === tab;
                b.className = 'twofa-tab rounded-md py-1.5 text-[11px] font-semibold transition cursor-pointer ' + (active
                    ? 'bg-white text-[#25292e] shadow-xs dark:bg-[#2a2a2a] dark:text-[#ededed]'
                    : 'text-[#666d75] hover:text-[#25292e] dark:text-[#8f8f8f] dark:hover:text-[#ededed]');
            });
            webPanel.classList.toggle('hidden', tab !== 'webauthn');
            emailPanel.classList.toggle('hidden', tab !== 'email_otp');

            if (currentMethod === 'webauthn') {
                badgeEl.textContent = 'Aktif: Sidik Jari';
                badgeEl.className = 'shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400';
            } else if (currentMethod === 'email_otp') {
                badgeEl.textContent = 'Aktif: OTP Email';
                badgeEl.className = 'shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400';
            } else {
                badgeEl.textContent = 'Nonaktif';
                badgeEl.className = 'shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-[#f3f1ee] text-[#666d75] dark:bg-[#242424] dark:text-[#8f8f8f]';
            }
            btnEnableEmailText.textContent = currentMethod === 'email_otp'
                ? 'OTP Email Sudah Aktif (Kirim Ulang jika perlu)'
                : 'Kirim OTP Verifikasi ke Email';
        }

        function renderDevices(devices) {
            deviceCount = Array.isArray(devices) ? devices.length : 0;
            listEl.innerHTML = '';
            if (!deviceCount) {
                listEl.innerHTML = '<p class="text-[11px] text-[#8f8f8f] italic">Belum ada perangkat sidik jari terdaftar.</p>';
                return;
            }
            devices.forEach(function(d) {
                var row = document.createElement('div');
                row.className = 'flex items-center justify-between gap-2 rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] px-3 py-2 text-xs';
                var info = document.createElement('div');
                info.className = 'min-w-0';
                var name = document.createElement('p');
                name.className = 'font-semibold truncate text-[#25292e] dark:text-[#ededed]';
                name.textContent = d.device_label || 'Perangkat Biometrik';
                var meta = document.createElement('p');
                meta.className = 'text-[10px] text-[#666d75] dark:text-[#8f8f8f]';
                meta.textContent = 'Terdaftar: ' + (d.created_at || '-').slice(0, 10) + (d.last_used_at ? ' · Terakhir dipakai: ' + d.last_used_at.slice(0, 16) : '');
                info.appendChild(name);
                info.appendChild(meta);
                var del = document.createElement('button');
                del.type = 'button';
                del.dataset.dlsActionIgnore = 'true';
                del.className = 'shrink-0 rounded-md border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-950/30 cursor-pointer';
                del.textContent = 'Hapus';
                del.addEventListener('click', async function() {
                    del.disabled = true;
                    var res = await window.DLSWebAuthn.postJson('?route=/api/student/2fa/delete', { id: d.id }, csrf);
                    if (res.ok) {
                        showMsg('Perangkat sidik jari dihapus.', false);
                        void load2faStatus();
                    } else {
                        showMsg(res.data?.error || 'Gagal menghapus perangkat.', true);
                        del.disabled = false;
                    }
                });
                row.appendChild(info);
                row.appendChild(del);
                listEl.appendChild(row);
            });
        }

        async function load2faStatus() {
            try {
                var res = await fetch('?route=/api/student/2fa/status', { credentials: 'same-origin' });
                if (!res.ok) return;
                var data = await res.json();
                currentMethod = data.enabled ? (data.method || 'none') : 'none';
                maskedEmailEl.textContent = data.masked_email || 'Email belum terdaftar';
                renderDevices(data.devices || []);
                syncTabsUI(currentMethod);
            } catch {
                // Ignore transient status fetch failures on settings page load.
            }
        }

        tabBtns.forEach(function(b) {
            b.addEventListener('click', async function() {
                var target = b.dataset['2faMethod'];
                syncTabsUI(target);
                if (target === 'none' && currentMethod !== 'none') {
                    var res = await window.DLSWebAuthn.postJson('?route=/api/student/2fa/set-method', { method: 'none' }, csrf);
                    if (res.ok) {
                        currentMethod = 'none';
                        confirmBox.classList.add('hidden');
                        showMsg(res.data.message || '2FA dinonaktifkan.', false);
                        syncTabsUI('none');
                    } else {
                        showMsg(res.data?.error || 'Gagal menonaktifkan 2FA.', true);
                    }
                } else if (target === 'webauthn' && currentMethod !== 'webauthn' && deviceCount > 0) {
                    var r = await window.DLSWebAuthn.postJson('?route=/api/student/2fa/set-method', { method: 'webauthn' }, csrf);
                    if (r.ok) {
                        currentMethod = 'webauthn';
                        confirmBox.classList.add('hidden');
                        showMsg(r.data.message || '2FA Sidik Jari diaktifkan.', false);
                        syncTabsUI('webauthn');
                    } else {
                        showMsg(r.data?.error || 'Gagal mengaktifkan 2FA Sidik Jari.', true);
                    }
                } else {
                    // Email OTP activation is triggered explicitly via the OTP confirmation button.
                }
            });
        });

        regBtn.addEventListener('click', async function() {
            regBtn.disabled = true;
            try {
                var label = (labelInput.value || '').trim() || 'Perangkat Sidik Jari';
                var data = await window.DLSWebAuthn.registerFingerprint(label, csrf);
                labelInput.value = '';
                showMsg(data.message || 'Sidik jari berhasil didaftarkan.', false);
                void load2faStatus();
            } catch (err) {
                showMsg(err?.message || 'Pendaftaran sidik jari gagal.', true);
            } finally {
                regBtn.disabled = false;
            }
        });

        btnEnableEmail.addEventListener('click', async function() {
            btnEnableEmail.disabled = true;
            btnEnableEmailText.textContent = 'Mengirim OTP...';
            try {
                var res = await window.DLSWebAuthn.postJson('?route=/api/student/2fa/set-method', { method: 'email_otp' }, csrf);
                if (!res.ok) {
                    showMsg(res.data?.error || 'Gagal mengirim OTP verifikasi.', true);
                } else {
                    confirmBox.classList.remove('hidden');
                    setupOtpInput.value = '';
                    setupOtpInput.focus();
                    showMsg(res.data.message || 'Kode OTP dikirim ke email Anda.', false);
                }
            } finally {
                btnEnableEmail.disabled = false;
                syncTabsUI(selectedTab);
            }
        });

        btnConfirmOtp.addEventListener('click', async function() {
            var code = (setupOtpInput.value || '').replace(/\D+/g, '').slice(0, 6);
            if (!/^\d{6}$/.test(code)) {
                showMsg('Masukkan 6 digit angka kode OTP.', true);
                return;
            }
            btnConfirmOtp.disabled = true;
            var res = await window.DLSWebAuthn.postJson('?route=/api/student/2fa/email/confirm-enable', { code: code }, csrf);
            if (res.ok) {
                currentMethod = 'email_otp';
                confirmBox.classList.add('hidden');
                setupOtpInput.value = '';
                showMsg(res.data.message || '2FA OTP Email diaktifkan.', false);
                syncTabsUI('email_otp');
            } else {
                showMsg(res.data?.error || 'Kode OTP salah.', true);
            }
            btnConfirmOtp.disabled = false;
        });

        if (!window.DLSWebAuthn.isSupported()) regBtn.disabled = true;
        void load2faStatus();
    }

    function syncSettingThemeUI() {
        var isDark = document.documentElement.classList.contains('dark');
        var toggle = document.getElementById('settingDarkToggle');
        var icon = document.getElementById('settingThemeIcon');
        var desc = document.getElementById('settingThemeDesc');
        if (toggle) {
            toggle.classList.toggle('active', isDark);
            toggle.setAttribute('aria-checked', isDark ? 'true' : 'false');
        }
        if (icon) icon.textContent = isDark ? 'light_mode' : 'dark_mode';
        if (desc) desc.textContent = isDark ? 'Tema gelap aktif' : 'Aktifkan tema gelap untuk kenyamanan mata';
    }
    syncSettingThemeUI();
    document.addEventListener('DOMContentLoaded', syncSettingThemeUI);
    window.addEventListener('dls_theme_change', syncSettingThemeUI);

    var list = document.getElementById('notifPrefsList');
    var statusEl = document.getElementById('notifPrefStatus');
    if (!list) return;
    var prefCsrf = list.dataset.csrf || '';

    function setStatus(text, isError) {
        if (!statusEl) return;
        statusEl.textContent = text;
        statusEl.style.color = isError ? 'var(--se-primary-text)' : '';
    }

    function setSwitchState(btn, on) {
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
    }

    list.querySelectorAll('button[data-pref-key]').forEach(function(btn) {
        btn.addEventListener('click', function() {
            var key = btn.dataset.prefKey;
            var label = btn.dataset.prefLabel || key;
            var prev = btn.classList.contains('active');
            var next = !prev;

            setSwitchState(btn, next);
            btn.disabled = true;
            setStatus('Menyimpan...');

            var body = new URLSearchParams();
            body.set('_csrf', prefCsrf);
            body.set(key, next ? '1' : '0');

            fetch('?route=/student/profil/pengaturan', {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
                    'X-Requested-With': 'XMLHttpRequest'
                },
                body: body.toString()
            })
                .then(function(res) {
                    return res.json().then(function(data) {
                        if (!res.ok || !data?.ok) throw new Error(data?.message || 'Gagal menyimpan');
                        return data;
                    });
                })
                .then(function(data) {
                    window.DLS_NOTIF_PREFS = { ...window.DLS_NOTIF_PREFS, ...data.preferences };
                    setStatus('Tersimpan');
                    if (window.DLS && typeof window.DLS.toast === 'function') {
                        window.DLS.toast(label + (next ? ' diaktifkan' : ' dinonaktifkan'), 'success');
                    }
                    window.dispatchEvent(new CustomEvent('dls_notif_prefs_changed', { detail: window.DLS_NOTIF_PREFS }));
                })
                .catch(function(err) {
                    setSwitchState(btn, prev);
                    setStatus('Gagal menyimpan', true);
                    if (window.DLS && typeof window.DLS.toast === 'function') {
                        window.DLS.toast(err.message || 'Gagal menyimpan preferensi', 'error');
                    }
                })
                .finally(function() {
                    btn.disabled = false;
                });
        });
    });
})();

