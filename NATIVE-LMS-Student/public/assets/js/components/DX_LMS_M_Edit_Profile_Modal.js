(function () {
    var modal = document.getElementById('dlsEditProfileModal');
    if (!modal || modal.dataset.bound === '1') return;
    modal.dataset.bound = '1';

    var HIDDEN_CLASS = 'dls-ep-hidden';
    var form = document.getElementById('dlsEditProfileForm');
    var errorBox = document.getElementById('dlsEpErrorBox');
    var submitBtn = document.getElementById('dlsEpSubmitBtn');
    var submitText = document.getElementById('dlsEpSubmitText');
    var tabs = modal.querySelectorAll('[data-ep-tab]');
    var panels = modal.querySelectorAll('[data-ep-panel]');
    var avatarInput = document.getElementById('dlsEpAvatarInput');
    var avatarImg = document.getElementById('dlsEpAvatarImg');
    var avatarFallback = document.getElementById('dlsEpAvatarFallback');
    var deptSel = document.getElementById('dlsEpDepartment');
    var posSel = document.getElementById('dlsEpPosition');

    // Switches active modal tab between 'profile' and 'work'.
    function setTab(tabId) {
        if (tabId !== 'profile' && tabId !== 'work') tabId = 'profile';
        tabs.forEach(function (t) {
            t.dataset.active = t.dataset.epTab === tabId ? 'true' : 'false';
        });
        panels.forEach(function (p) {
            p.classList.toggle(HIDDEN_CLASS, p.dataset.epPanel !== tabId);
        });
    }

    // Mirrors the current light/dark root class onto the modal's theme switch UI.
    function syncThemeUi() {
        var isDark = document.documentElement.classList.contains('dark');
        var toggle = document.getElementById('dlsEpThemeToggle');
        var icon = document.getElementById('dlsEpThemeIcon');
        var iconWrap = document.getElementById('dlsEpThemeIconWrap');
        var desc = document.getElementById('dlsEpThemeDesc');
        if (toggle) {
            toggle.setAttribute('aria-checked', isDark ? 'true' : 'false');
        }
        if (icon) icon.textContent = isDark ? 'dark_mode' : 'light_mode';
        if (iconWrap) {
            iconWrap.style.background = isDark ? '#1E293B' : '#F5F6F8';
            iconWrap.style.color = isDark ? '#FBBF24' : '#d71920';
        }
        if (desc) desc.textContent = isDark ? 'Tampilan gelap aktif untuk kenyamanan malam' : 'Mode terang aktif (Default)';
    }

    // Filters position options to match the selected department while preserving the current value.
    function filterPositions() {
        if (!deptSel || !posSel) return;
        var chosenDept = deptSel.value;
        var seen = {};
        Array.prototype.forEach.call(posSel.options, function (opt, idx) {
            if (idx === 0) return;
            var optDept = opt.dataset.dept || '';
            var isSelected = opt.value === posSel.value;
            var allowed = !chosenDept || optDept === '' || optDept === chosenDept || isSelected;
            if (allowed && seen[opt.value]) allowed = false;
            if (allowed) seen[opt.value] = true;
            opt.hidden = !allowed;
            opt.disabled = !allowed;
        });
    }

    // Opens the edit-profile modal on the requested tab and locks body scrolling.
    function openModal(initialTab) {
        var activeModal = modal.isConnected ? modal : document.getElementById('dlsEditProfileModal');
        if (!activeModal) return;
        modal = activeModal;
        setTab(initialTab || 'profile');
        syncThemeUi();
        filterPositions();
        if (errorBox) {
            errorBox.textContent = '';
            errorBox.classList.add(HIDDEN_CLASS);
        }
        activeModal.dataset.open = 'true';
        document.body.style.overflow = 'hidden';
    }

    // Closes the edit-profile modal and restores body scrolling.
    function closeModal() {
        var activeModal = modal.isConnected ? modal : document.getElementById('dlsEditProfileModal');
        if (activeModal) activeModal.dataset.open = 'false';
        document.body.style.overflow = '';
    }

    window.dlsOpenEditProfileModal = openModal;
    window.dlsCloseEditProfileModal = closeModal;

    tabs.forEach(function (t) {
        t.addEventListener('click', function () {
            setTab(t.dataset.epTab);
        });
    });

    document.getElementById('dlsEpCloseBtn')?.addEventListener('click', closeModal);
    document.getElementById('dlsEpCancelBtn')?.addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) {
        if (e.target === modal) closeModal();
    });
    if (window.__dlsEpKeydown) {
        document.removeEventListener('keydown', window.__dlsEpKeydown);
    }
    window.__dlsEpKeydown = function (e) {
        var activeModal = modal.isConnected ? modal : document.getElementById('dlsEditProfileModal');
        if (e.key === 'Escape' && activeModal && activeModal.dataset.open === 'true') closeModal();
    };
    document.addEventListener('keydown', window.__dlsEpKeydown);

    if (deptSel) {
        deptSel.addEventListener('change', filterPositions);
        filterPositions();
    }

    function toggleFallbackTheme() {
        var nextDark = !document.documentElement.classList.contains('dark');
        var nextTheme = nextDark ? 'dark' : 'light';
        document.documentElement.classList.toggle('dark', nextDark);
        document.documentElement.classList.toggle('light', !nextDark);
        document.documentElement.dataset.theme = nextTheme;
        document.documentElement.dataset.swal2Theme = nextTheme;
        document.documentElement.style.colorScheme = nextTheme;
        try {
            localStorage.setItem('dls_theme', nextTheme);
            localStorage.setItem('theme', nextTheme);
            localStorage.setItem('dls_theme_explicit', '1');
            localStorage.setItem('dls_theme_light_init', '1');
        } catch {
            // Ignore storage errors when persisting fallback theme.
        }
        window.dispatchEvent(new CustomEvent('dls_theme_change', { detail: { theme: nextTheme } }));
    }

    document.getElementById('dlsEpThemeToggle')?.addEventListener('click', function () {
        if (window.DLS_Theme && typeof window.DLS_Theme.toggle === 'function') {
            window.DLS_Theme.toggle();
        } else if (typeof window.dlsToggleTheme === 'function') {
            window.dlsToggleTheme();
        } else {
            toggleFallbackTheme();
        }
        syncThemeUi();
    });

    if (avatarInput) {
        avatarInput.addEventListener('change', function () {
            var file = avatarInput.files?.[0];
            if (!file) return;
            if (!/^image\/(jpeg|png|gif|webp)$/i.test(file.type)) {
                avatarInput.value = '';
                if (errorBox) {
                    errorBox.textContent = 'Format foto profil harus JPG, PNG, GIF, atau WebP.';
                    errorBox.classList.remove(HIDDEN_CLASS);
                }
                return;
            }
            if (file.size > 5 * 1024 * 1024) {
                avatarInput.value = '';
                if (errorBox) {
                    errorBox.textContent = 'Ukuran foto profil maksimal 5 MB.';
                    errorBox.classList.remove(HIDDEN_CLASS);
                }
                return;
            }
            if (errorBox) errorBox.classList.add(HIDDEN_CLASS);
            var reader = new FileReader();
            reader.onload = function (ev) {
                if (avatarImg && ev.target?.result) {
                    avatarImg.src = ev.target.result;
                    avatarImg.classList.remove(HIDDEN_CLASS);
                    if (avatarFallback) avatarFallback.classList.add(HIDDEN_CLASS);
                }
            };
            reader.readAsDataURL(file);
        });
    }

    if (form) {
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var fn = (document.getElementById('dlsEpFirstName')?.value || '').trim();
            var ln = (document.getElementById('dlsEpLastName')?.value || '').trim();
            var email = (document.getElementById('dlsEpEmail')?.value || '').trim();
            var code = (document.getElementById('dlsEpPhoneCode')?.value || '+62').trim();
            var phoneLocal = (document.getElementById('dlsEpPhoneLocal')?.value || '').trim().replace(/^0+/, '');
            var dept = deptSel ? deptSel.value.trim() : '';
            var pos = posSel ? posSel.value.trim() : '';

            var fullname = [fn, ln].filter(Boolean).join(' ');
            var composedPhone = phoneLocal ? (code + ' ' + phoneLocal).slice(0, 30) : '';

            function showErr(msg, targetTab) {
                if (targetTab) setTab(targetTab);
                if (errorBox) {
                    errorBox.textContent = msg;
                    errorBox.classList.remove(HIDDEN_CLASS);
                }
            }

            if (!fullname || !email) {
                showErr('Nama depan dan alamat email wajib diisi.', 'profile');
                return;
            }
            if (!dept || !pos) {
                showErr('Pilih Departemen dan Jabatan / Posisi terlebih dahulu.', 'work');
                return;
            }

            if (errorBox) errorBox.classList.add(HIDDEN_CLASS);
            document.getElementById('dlsEpFullnameHidden').value = fullname;
            document.getElementById('dlsEpPhoneHidden').value = composedPhone;

            if (submitBtn) {
                if (window.dlsButtonLoading?.start) window.dlsButtonLoading.start(submitBtn, { minMs: 320 });
                else submitBtn.disabled = true;
            }

            var fd = new FormData(form);
            var shouldReload = false;
            fetch('?route=/student/profil/detail', {
                method: 'POST',
                headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    'Accept': 'application/json'
                },
                body: fd
            })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data?.ok) {
                    showErr(data?.message || 'Gagal menyimpan perubahan profil.');
                    return null;
                }
                closeModal();
                shouldReload = true;
                if (typeof Swal !== 'undefined') {
                    return Swal.fire({
                        icon: 'success',
                        title: 'Profil Diperbarui',
                        text: data.message || 'Perubahan profil Anda telah disimpan.',
                        timer: 1400,
                        showConfirmButton: false
                    });
                }
                return null;
            })
            .then(function () {
                if (shouldReload) window.location.reload();
            })
            .catch(function () {
                showErr('Terjadi gangguan koneksi saat menyimpan profil. Coba kembali.');
            })
            .finally(function () {
                if (submitBtn) {
                    if (window.dlsButtonLoading?.stop) window.dlsButtonLoading.stop(submitBtn);
                    else submitBtn.disabled = false;
                }
                if (submitText) submitText.textContent = 'Simpan Perubahan';
            });
        });
    }
})();
