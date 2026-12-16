/**
 * DENSO LMS — Persistensi Input & Form Global (Student Portal)
 *
 * Otomatis menyimpan setiap perubahan input, textarea, select, checkbox, dan radio pengguna
 * ke localStorage (aman: mengabaikan password/file/CSRF/ujian strict), lalu memulihkannya
 * saat halaman di-refresh atau pengguna berpindah halaman & kembali lagi.
 */
(function () {
    'use strict';

    var PREFIX = 'dls_sp_form_v1:';
    var TTL_MS = 7 * 24 * 60 * 60 * 1000;
    var ENTITY_PARAMS = ['route', 'id', 'course_id', 'session_id', 'thread', 'tab'];

    var EDIT_DIALOG_RE = /\b(edit|ubah|perbarui)\b/i;

    function getCurrentRoute() {
        try {
            var params = new URLSearchParams(window.location.search || '');
            return String(params.get('route') || window.location.pathname || '').toLowerCase();
        } catch (_e) {
            return '';
        }
    }

    function isNonPersistPage() {
        var route = getCurrentRoute();
        return (
            route.indexOf('/auth/') !== -1 ||
            route.indexOf('login') !== -1 ||
            route.indexOf('/profil/detail') !== -1 ||
            route.indexOf('/profil/pengaturan') !== -1
        );
    }

    function isEditDialog(el) {
        var dialog = el && el.closest ? el.closest('[role="dialog"]') : null;
        if (!dialog) return false;
        var ariaLabel = dialog.getAttribute('aria-label') || '';
        if (EDIT_DIALOG_RE.test(ariaLabel)) return true;
        var labelledBy = dialog.getAttribute('aria-labelledby');
        if (labelledBy) {
            var labelEl = document.getElementById(labelledBy);
            if (labelEl && EDIT_DIALOG_RE.test(labelEl.textContent || '')) return true;
        }
        var heading = dialog.querySelector('h1, h2, h3, [id*="title"], [id*="headline"]');
        if (heading && EDIT_DIALOG_RE.test(heading.textContent || '')) return true;
        return false;
    }

    (function purgeStaleEditDrafts() {
        try {
            if (!window.localStorage) return;
            var toRemove = [];
            for (var i = 0; i < window.localStorage.length; i++) {
                var k = window.localStorage.key(i);
                if (!k) continue;
                if (
                    k.indexOf('dls_sp:') === 0 ||
                    (k.indexOf(PREFIX) === 0 &&
                        (k.indexOf('/profil/detail') !== -1 ||
                            k.indexOf('/profil/pengaturan') !== -1 ||
                            k.indexOf('student_edit_profile') !== -1 ||
                            EDIT_DIALOG_RE.test(k)))
                ) {
                    toRemove.push(k);
                }
            }
            for (var j = 0; j < toRemove.length; j++) {
                window.localStorage.removeItem(toRemove[j]);
            }
        } catch (_e) {}
    })();

    function isExcluded(el) {
        if (!el || !el.tagName) return true;
        if (isNonPersistPage()) return true;
        var tag = el.tagName.toUpperCase();
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return true;
        if (el.readOnly || el.disabled) return true;
        if (
            el.hasAttribute('data-exam-input') ||
            el.closest('#quizForm, #courseQuizForm, [data-quiz-strict], [data-no-persist="true"], [role="search"], .tox-tinymce, .tox-dialog, [data-dls-image-preview-modal]') ||
            isEditDialog(el)
        ) {
            return true;
        }
        // Simpan input hanya pada form buat/tambah/forum/chat yang ditandai opt-in.
        if (!el.closest('[data-persist-form="true"], [data-persist-scope], [data-forum-new-form], [data-forum-reply-form]')) {
            return true;
        }
        var type = String(el.type || '').toLowerCase();
        if (
            tag === 'INPUT' &&
            (type === 'search' || type === 'password' || type === 'file' || type === 'hidden' || type === 'submit' || type === 'button' || type === 'reset' || type === 'image')
        ) {
            return true;
        }
        var name = String(el.name || el.id || '').toLowerCase();
        if (/(password|passwd|secret|csrf|_token|otp|pin)/.test(name)) return true;
        return false;
    }

    function getScopeKey(el) {
        var customHost = el.closest('[data-persist-scope]');
        if (customHost) {
            var custom = customHost.getAttribute('data-persist-scope');
            if (custom) return 'custom:' + custom;
        }
        var params = new URLSearchParams(window.location.search || '');
        var parts = [];
        for (var i = 0; i < ENTITY_PARAMS.length; i += 1) {
            var val = params.get(ENTITY_PARAMS[i]);
            if (val) parts.push(ENTITY_PARAMS[i] + '=' + val);
        }
        var routePart = parts.length ? parts.join('&') : window.location.pathname;
        var modal = el.closest('[role="dialog"], .dls-ep-modal');
        if (modal) {
            var mId = modal.id || 'dialog';
            return routePart + '|modal:' + mId;
        }
        return routePart;
    }

    function getFieldKey(el) {
        var explicit = el.getAttribute('data-persist-key');
        if (explicit) return explicit;
        var type = String(el.type || '').toLowerCase();
        if (el.id) return '#' + el.id;
        if (el.name) {
            return type === 'radio' ? 'name:' + el.name + ':' + el.value : 'name:' + el.name;
        }
        var aria = el.getAttribute('aria-label') || el.getAttribute('placeholder') || '';
        var container = el.closest('form, [role="dialog"], section, main') || document.body;
        var list = container ? Array.prototype.slice.call(container.querySelectorAll(el.tagName.toLowerCase())) : [];
        var idx = Math.max(0, list.indexOf(el));
        return el.tagName.toLowerCase() + ':' + type + ':' + aria.slice(0, 32) + ':' + idx;
    }

    function getStorageKey(el) {
        return PREFIX + getScopeKey(el) + '::' + getFieldKey(el);
    }

    function readEntry(key) {
        try {
            var raw = localStorage.getItem(key);
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') return null;
            if (parsed.at && Date.now() - Number(parsed.at) > TTL_MS) {
                localStorage.removeItem(key);
                return null;
            }
            return parsed;
        } catch (_e) {
            return null;
        }
    }

    function writeEntry(key, payload) {
        try {
            localStorage.setItem(key, JSON.stringify(payload));
        } catch (_e) {}
    }

    function removeEntry(key) {
        try {
            localStorage.removeItem(key);
        } catch (_e) {}
    }

    function dispatchControlEvents(el) {
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function saveElement(el) {
        if (isExcluded(el)) return;
        var key = getStorageKey(el);
        el.dataset.dlsPersistKey = key;
        el.dataset.dlsPersistRestored = '1';

        var type = String(el.type || '').toLowerCase();
        var isCheck = type === 'checkbox' || type === 'radio';
        if (isCheck && type === 'radio' && el.name) {
            var container = el.closest('form, [role="dialog"], main') || document;
            var radios = container.querySelectorAll('input[type="radio"]');
            for (var i = 0; i < radios.length; i += 1) {
                if (radios[i].name !== el.name) continue;
                writeEntry(getStorageKey(radios[i]), {
                    v: radios[i].value,
                    c: Boolean(radios[i].checked),
                    isCheck: true,
                    at: Date.now()
                });
            }
            return;
        }

        writeEntry(key, {
            v: String(el.value != null ? el.value : ''),
            c: isCheck ? Boolean(el.checked) : false,
            isCheck: isCheck,
            at: Date.now()
        });
    }

    function restoreElement(el) {
        if (isExcluded(el)) return false;
        var key = getStorageKey(el);
        if (el.dataset.dlsPersistKey === key && el.dataset.dlsPersistRestored === '1') return false;
        el.dataset.dlsPersistKey = key;
        el.dataset.dlsPersistRestored = '1';

        var saved = readEntry(key);
        if (!saved) return false;

        var type = String(el.type || '').toLowerCase();
        var isCheck = type === 'checkbox' || type === 'radio';
        if (isCheck) {
            if (Boolean(el.checked) !== Boolean(saved.c)) {
                el.checked = Boolean(saved.c);
                dispatchControlEvents(el);
                return true;
            }
            return false;
        }

        if (el.tagName.toUpperCase() === 'SELECT') {
            var found = false;
            for (var i = 0; i < el.options.length; i += 1) {
                if (el.options[i].value === String(saved.v)) {
                    found = true;
                    break;
                }
            }
            if (!found) return false;
        }

        var nextVal = saved.v != null ? String(saved.v) : '';
        if (String(el.value != null ? el.value : '') !== nextVal) {
            el.value = nextVal;
            dispatchControlEvents(el);
            return true;
        }
        return false;
    }

    function restoreTree(root) {
        var scope = root && root.querySelectorAll ? root : document;
        var fields = scope.querySelectorAll('input, textarea, select');
        var restoredEls = [];
        for (var i = 0; i < fields.length; i += 1) {
            if (restoreElement(fields[i])) {
                restoredEls.push(fields[i]);
            }
        }
        if (restoredEls.length) {
            setTimeout(function () {
                for (var j = 0; j < restoredEls.length; j += 1) {
                    if (restoredEls[j].isConnected) {
                        dispatchControlEvents(restoredEls[j]);
                    }
                }
            }, 90);
        }
    }

    function clearElement(el) {
        if (!el) return;
        var key = el.dataset.dlsPersistKey || getStorageKey(el);
        removeEntry(key);
        delete el.dataset.dlsPersistRestored;
    }

    function clearForm(container) {
        var target = container && container.querySelectorAll ? container : null;
        if (!target) return;
        var fields = target.querySelectorAll('input, textarea, select');
        for (var i = 0; i < fields.length; i += 1) {
            clearElement(fields[i]);
        }
    }

    function clearScope(scopeStr) {
        if (!scopeStr) return;
        try {
            var targetPrefix = PREFIX + scopeStr + '::';
            Object.keys(localStorage).forEach(function (k) {
                if (k.indexOf(targetPrefix) === 0) localStorage.removeItem(k);
            });
        } catch (_e) {}
    }

    document.addEventListener(
        'input',
        function (e) {
            if (!e || !e.isTrusted) return;
            saveElement(e.target);
        },
        true
    );

    document.addEventListener(
        'change',
        function (e) {
            if (!e || !e.isTrusted) return;
            saveElement(e.target);
        },
        true
    );

    document.addEventListener(
        'reset',
        function (e) {
            var form = e.target && e.target.closest ? e.target.closest('form') : null;
            if (form) clearForm(form);
        },
        true
    );

    // Bersihkan draft form non-AJAX yang lolos submit native (tidak di-preventDefault).
    document.addEventListener(
        'submit',
        function (e) {
            if (e.defaultPrevented) return;
            var form = e.target;
            if (form && form.tagName === 'FORM' && typeof form.checkValidity === 'function' && form.checkValidity()) {
                clearForm(form);
            }
        },
        false
    );

    function isSearchControl(el) {
        if (!el || el.tagName !== 'INPUT') return false;
        if (el.closest('#dlsTopbarSearchWrap, .dls-ep-modal, #quizForm, #courseQuizForm, [data-no-search-clear="true"]')) {
            return false;
        }
        var type = String(el.type || '').toLowerCase();
        if (type === 'search') return true;
        var placeholder = String(el.getAttribute('placeholder') || '');
        var id = String(el.id || '');
        return (type === 'text' || type === '') && (/\bcari\b/i.test(placeholder) || /search/i.test(id));
    }

    function dispatchSearchUpdate(input) {
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'Backspace' }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        input.dispatchEvent(new Event('search', { bubbles: true }));
    }

    function enhanceSearchInput(input) {
        if (!isSearchControl(input) || input.dataset.dlsSearchClearBound === '1') return;
        input.dataset.dlsSearchClearBound = '1';

        var parent = input.parentElement;
        if (!parent) return;

        var siblingsCount = parent.querySelectorAll('input, select, textarea').length;
        var host = parent;
        if (siblingsCount > 1 || parent.classList.contains('sn-toolbar')) {
            var wrap = document.createElement('div');
            wrap.className = 'relative flex items-center';
            if (input.style.flex) wrap.style.flex = input.style.flex;
            if (input.style.minWidth) wrap.style.minWidth = input.style.minWidth;
            parent.insertBefore(wrap, input);
            wrap.appendChild(input);
            input.style.width = '100%';
            host = wrap;
        } else if (window.getComputedStyle(parent).position === 'static') {
            parent.style.position = 'relative';
        }

        if (!host.querySelector('[data-dls-search-clear="true"]')) {
            var pr = parseFloat(window.getComputedStyle(input).paddingRight || '0');
            if (pr < 40) {
                input.style.paddingRight = '42px';
            }

            var btn = document.createElement('button');
            btn.type = 'button';
            btn.setAttribute('data-dls-action-ignore', 'true');
            btn.setAttribute('data-dls-search-clear', 'true');
            btn.setAttribute('aria-label', 'Reset pencarian');
            btn.setAttribute('title', 'Reset pencarian');
            btn.className = 'hidden inline-flex items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 cursor-pointer';
            btn.style.position = 'absolute';
            btn.style.right = '3px';
            btn.style.top = '50%';
            btn.style.transform = 'translateY(-50%)';
            btn.style.width = '38px';
            btn.style.height = '38px';
            btn.style.zIndex = '5';
            btn.innerHTML = '<span class="material-symbols-outlined" style="font-size:16px;line-height:1;" aria-hidden="true">close</span>';

            var syncVisibility = function () {
                btn.classList.toggle('hidden', String(input.value || '').length === 0);
            };

            btn.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                input.value = '';
                syncVisibility();
                dispatchSearchUpdate(input);
                input.focus();
            });

            input.addEventListener('input', syncVisibility);
            input.addEventListener('change', syncVisibility);
            input.addEventListener('search', syncVisibility);
            input.addEventListener('keydown', function (e) {
                if (e.key === 'Escape' && String(input.value || '').length > 0) {
                    e.preventDefault();
                    input.value = '';
                    syncVisibility();
                    dispatchSearchUpdate(input);
                }
            });

            host.appendChild(btn);
            syncVisibility();
        }
    }

    function enhanceAllSearchInputs(root) {
        var scope = root && root.querySelectorAll ? root : document;
        var inputs = scope.querySelectorAll('input');
        for (var i = 0; i < inputs.length; i += 1) {
            enhanceSearchInput(inputs[i]);
        }
    }

    function boot() {
        restoreTree(document);
        enhanceAllSearchInputs(document);
        setTimeout(function () {
            restoreTree(document);
            enhanceAllSearchInputs(document);
        }, 180);

        if (typeof MutationObserver !== 'undefined' && document.body) {
            var timer = null;
            var observer = new MutationObserver(function (mutations) {
                for (var i = 0; i < mutations.length; i += 1) {
                    if (mutations[i].addedNodes && mutations[i].addedNodes.length) {
                        if (timer) clearTimeout(timer);
                        timer = setTimeout(function () {
                            restoreTree(document);
                            enhanceAllSearchInputs(document);
                        }, 50);
                        break;
                    }
                }
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }
    }

    window.DLS_FORM_PERSIST = {
        restoreTree: restoreTree,
        clearElement: clearElement,
        clearForm: clearForm,
        clearScope: clearScope
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
