(function () {
    var modal = document.getElementById('dlsEditProfileModal');
    if (!modal || modal.dataset.bound === '1') return;
    modal.dataset.bound = '1';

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
            t.setAttribute('data-active', t.getAttribute('data-ep-tab') === tabId ? 'true' : 'false');
        });
        panels.forEach(function (p) {
            p.classList.toggle('dls-ep-hidden', p.getAttribute('data-ep-panel') !== tabId);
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
            var optDept = opt.getAttribute('data-dept') || '';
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
        setTab(initialTab || 'profile');
        syncThemeUi();
        filterPositions();
        if (errorBox) {
            errorBox.textContent = '';
            errorBox.classList.add('dls-ep-hidden');
        }
        modal.setAttribute('data-open', 'true');
        document.body.style.overflow = 'hidden';
    }

    // Closes the edit-profile modal and restores body scrolling.
    function closeModal() {
        modal.setAttribute('data-open', 'false');
        document.body.style.overflow = '';
    }

    window.dlsOpenEditProfileModal = openModal;
    window.dlsCloseEditProfileModal = closeModal;

    tabs.forEach(function (t) {
        t.addEventListener('click', function () {
            setTab(t.getAttribute('data-ep-tab'));
        });
    });

    document.getElementById('dlsEpCloseBtn')?.addEventListener('click', closeModal);
    document.getElementById('dlsEpCancelBtn')?.addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) {
        if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && modal.getAttribute('data-open') === 'true') closeModal();
    });

    if (deptSel) {
        deptSel.addEventListener('change', filterPositions);
        filterPositions();
    }

    document.getElementById('dlsEpThemeToggle')?.addEventListener('click', function () {
        if (window.DLS_Theme && typeof window.DLS_Theme.toggle === 'function') {
            window.DLS_Theme.toggle();
        } else if (typeof window.dlsToggleTheme === 'function') {
            window.dlsToggleTheme();
        } else {
            var nextDark = !document.documentElement.classList.contains('dark');
            document.documentElement.classList.toggle('dark', nextDark);
            document.documentElement.classList.toggle('light', !nextDark);
            document.documentElement.setAttribute('data-theme', nextDark ? 'dark' : 'light');
            document.documentElement.setAttribute('data-swal2-theme', nextDark ? 'dark' : 'light');
            document.documentElement.style.colorScheme = nextDark ? 'dark' : 'light';
            try {
                localStorage.setItem('dls_theme', nextDark ? 'dark' : 'light');
                localStorage.setItem('theme', nextDark ? 'dark' : 'light');
                localStorage.setItem('dls_theme_explicit', '1');
                localStorage.setItem('dls_theme_light_init', '1');
            } catch (e) {}
            window.dispatchEvent(new CustomEvent('dls_theme_change', { detail: { theme: nextDark ? 'dark' : 'light' } }));
        }
        syncThemeUi();
    });

    if (avatarInput) {
        avatarInput.addEventListener('change', function () {
            var file = avatarInput.files && avatarInput.files[0];
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function (ev) {
                if (avatarImg && ev.target && ev.target.result) {
                    avatarImg.src = ev.target.result;
                    avatarImg.classList.remove('dls-ep-hidden');
                    if (avatarFallback) avatarFallback.classList.add('dls-ep-hidden');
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
                    errorBox.classList.remove('dls-ep-hidden');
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

            if (errorBox) errorBox.classList.add('dls-ep-hidden');
            document.getElementById('dlsEpFullnameHidden').value = fullname;
            document.getElementById('dlsEpPhoneHidden').value = composedPhone;

            if (submitBtn) submitBtn.disabled = true;
            if (submitText) submitText.textContent = 'Menyimpan...';

            var fd = new FormData(form);
            fetch('?route=/student/profil/detail', {
                method: 'POST',
                headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    'Accept': 'application/json'
                },
                body: fd
            })
            .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
                if (!res.data || !res.data.ok) {
                    showErr((res.data && res.data.message) || 'Gagal menyimpan perubahan profil.');
                    return;
                }
                closeModal();
                if (typeof Swal !== 'undefined') {
                    Swal.fire({
                        icon: 'success',
                        title: 'Profil Diperbarui',
                        text: res.data.message || 'Perubahan profil Anda telah disimpan.',
                        timer: 1400,
                        showConfirmButton: false
                    }).then(function () { window.location.reload(); });
                } else {
                    window.location.reload();
                }
            })
            .catch(function () {
                showErr('Terjadi gangguan koneksi saat menyimpan profil. Coba kembali.');
            })
            .finally(function () {
                if (submitBtn) submitBtn.disabled = false;
                if (submitText) submitText.textContent = 'Simpan Perubahan';
            });
        });
    }
})();
