(function () {
    'use strict';

    if (typeof window === 'undefined' || typeof document === 'undefined' || window.DLS_SoftNav) {
        return;
    }

    var ALLOWED_ROUTE_RE = /^\/student(?:\/(?:courses|courses\/detail|courses\/access|catalog|filters|nilai|riwayat|riwayat\/detail|notifikasi|forum|profil|profil\/detail|profil\/pengaturan|profil\/bantuan))?\/?$/i;
    var PAGE_SCRIPT_RE = /assets\/js\/(?:pages|notifications)\/|DX_LMS_M_Notifications_Client\.js|DX_LMS_M_Edit_Profile_Modal\.js|DX_LMS_M_Session_List\.js/i;
    var VENDOR_SCRIPT_RE = /assets\/vendor\//i;
    var GLOBAL_SCRIPT_RE = /DX_LMS_M_(?:Student_Nav|Top_Progress|Soft_Nav|Action_Controls|Pwa_Install|Network|Student_Api|SweetAlert2|Helpers|Form_Persist|Image_Preview|Notifications_Badge|Table_Scroll_Hint|Support_Chat|Student_User_Guide|Student_Guide_Steps)|dls-i18n|driver\.js/i;
    var SHELL_DIALOG_IDS = new Set(['dlsEditProfileModal', 'dlsSupportChatBox']);
    var vendorScriptPromises = new Map();

    var activeController = null;
    var currentNavSeq = 0;

    function resolveRoutePath(urlObj) {
        var routeParam = urlObj.searchParams.get('route');
        if (routeParam) return routeParam;
        return urlObj.pathname || '';
    }

    function isSoftNavRoute(urlStr) {
        try {
            var parsed = new URL(urlStr, window.location.href);
            if (parsed.origin !== window.location.origin) return false;
            var routePath = resolveRoutePath(parsed);
            if (/^\/(?:auth|login|logout|api)\b/i.test(routePath)) return false;
            if (/^\/student\/(?:learning|quiz)\b/i.test(routePath)) return false;
            return ALLOWED_ROUTE_RE.test(routePath);
        } catch {
            return false;
        }
    }

    function isSoftNavLink(anchor, event) {
        if (!anchor || event.defaultPrevented) return false;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
        if (anchor.hasAttribute('download') || 'noSoftNav' in anchor.dataset) return false;
        var target = (anchor.getAttribute('target') || '').toLowerCase();
        if (target && target !== '_self') return false;
        var rawHref = anchor.getAttribute('href') || '';
        if (!rawHref || rawHref.charAt(0) === '#' || /^(?:mailto:|tel:|javascript:)/i.test(rawHref)) return false;
        if (!isSoftNavRoute(anchor.href)) return false;
        try {
            var dest = new URL(anchor.href, window.location.href);
            return !(dest.pathname === window.location.pathname && dest.search === window.location.search && dest.hash);
        } catch {
            return false;
        }
    }

    function progressStart() {
        if (window.DLS_TopProgress && typeof window.DLS_TopProgress.start === 'function') {
            return window.DLS_TopProgress.start({ immediate: true, measureLatency: true, countsInBatch: true });
        }
        return null;
    }

    function progressSet(token, fraction) {
        if (token !== null && window.DLS_TopProgress && typeof window.DLS_TopProgress.setTaskProgress === 'function') {
            window.DLS_TopProgress.setTaskProgress(token, fraction);
        }
    }

    function progressDone(token) {
        if (token !== null && window.DLS_TopProgress && typeof window.DLS_TopProgress.done === 'function') {
            window.DLS_TopProgress.done(token);
        }
    }

    async function readHtmlWithProgress(response, token) {
        var total = Number(response.headers.get('content-length') || 0);
        if (!total || !response.body || typeof response.body.getReader !== 'function') {
            return response.text();
        }
        var reader = response.body.getReader();
        var decoder = new TextDecoder('utf-8');
        var loaded = 0;
        var chunks = '';
        while (true) {
            var step = await reader.read();
            if (step.done) break;
            loaded += step.value.byteLength;
            chunks += decoder.decode(step.value, { stream: true });
            progressSet(token, loaded / total);
        }
        chunks += decoder.decode();
        return chunks;
    }

    function syncPageStyles(nextDoc) {
        document.querySelectorAll('style[data-dls-softnav-style]').forEach(function (el) {
            el.remove();
        });
        nextDoc.querySelectorAll('style[data-dls-page-style]').forEach(function (styleEl) {
            var clone = document.createElement('style');
            clone.dataset.dlsSoftnavStyle = 'true';
            clone.textContent = styleEl.textContent || '';
            document.head.appendChild(clone);
        });
    }

    function syncHeadStylesheets(nextDoc) {
        var existing = new Set();
        document.querySelectorAll('link[rel="stylesheet"]').forEach(function (link) {
            var href = link.getAttribute('href') || '';
            if (href) existing.add(href.split('?')[0]);
        });
        nextDoc.querySelectorAll('link[rel="stylesheet"]').forEach(function (link) {
            var rawHref = link.getAttribute('href') || '';
            var baseHref = rawHref.split('?')[0];
            if (!baseHref || existing.has(baseHref)) return;
            var clone = document.createElement('link');
            clone.rel = 'stylesheet';
            clone.href = rawHref;
            document.head.appendChild(clone);
            existing.add(baseHref);
        });
    }

    function syncAnchorMirror(curEl, mirrorEl) {
        if (!curEl || !mirrorEl) return;
        curEl.className = mirrorEl.className;
        var ariaCur = mirrorEl.getAttribute('aria-current');
        if (ariaCur) curEl.setAttribute('aria-current', ariaCur);
        else curEl.removeAttribute('aria-current');
        var curIcon = curEl.querySelector('.dls-nav-icon-default');
        var nextIcon = mirrorEl.querySelector('.dls-nav-icon-default');
        if (curIcon && nextIcon) {
            curIcon.setAttribute('style', nextIcon.getAttribute('style') || '');
        }
    }

    function syncSidebarActiveState(nextDoc) {
        var nextNav = nextDoc.getElementById('bottomNavBar');
        var curNav = document.getElementById('bottomNavBar');
        if (!nextNav || !curNav) return;

        // Match nav links strictly by unique element id so .se-sidebar-profile and dropup links never cross-match.
        curNav.querySelectorAll('a.dls-nav-item[id]').forEach(function (a) {
            syncAnchorMirror(a, nextDoc.getElementById(a.id));
        });

        var curTrigger = curNav.querySelector('.dls-mobile-profile-trigger');
        var nextTrigger = nextNav.querySelector('.dls-mobile-profile-trigger');
        syncAnchorMirror(curTrigger, nextTrigger);

        var curDropup = document.getElementById('studentMobileProfileDropup');
        var nextDropup = nextDoc.getElementById('studentMobileProfileDropup');
        if (curDropup && nextDropup) {
            var nextTiles = new Map();
            nextDropup.querySelectorAll('.grid a[role="menuitem"][href]').forEach(function (el) {
                nextTiles.set(el.getAttribute('href'), el);
            });
            curDropup.querySelectorAll('.grid a[role="menuitem"][href]').forEach(function (el) {
                syncAnchorMirror(el, nextTiles.get(el.getAttribute('href')));
            });
            curDropup.classList.add('hidden');
        }
        var backdrop = document.getElementById('studentMobileMenuBackdrop');
        if (backdrop) backdrop.classList.add('hidden');
    }

    function syncBodyClasses(nextDoc) {
        var preserved = ['dls-sidebar-collapsed', 'dls-sidebar-hidden', 'dls-sidebar-auto-hide'];
        var keep = preserved.filter(function (cls) {
            return document.body.classList.contains(cls);
        });
        document.body.className = nextDoc.body.className;
        keep.forEach(function (cls) {
            document.body.classList.add(cls);
        });
    }

    function isShellInlineScript(code) {
        return /dlsStudentDetectLocation|dlsStudentZoomMap|DLS_Theme|DLS_I18N|DLS_NOTIF_PREFS|dlsSupportToggleBtn/.test(code);
    }

    function collectPageScripts(nextDoc, nextMain) {
        var collected = [];
        var seen = new Set();

        function pushScript(el) {
            if (!el || seen.has(el)) return;
            var type = (el.getAttribute('type') || '').toLowerCase();
            if (type && type !== 'text/javascript' && type !== 'application/javascript') return;
            var src = el.getAttribute('src') || '';
            if (src && GLOBAL_SCRIPT_RE.test(src)) return;
            if (!src && isShellInlineScript(el.textContent || '')) return;
            seen.add(el);
            collected.push(el);
        }

        nextMain.querySelectorAll('script').forEach(pushScript);
        nextDoc.querySelectorAll('head script[src]').forEach(function (el) {
            var src = el.getAttribute('src') || '';
            if (src && (PAGE_SCRIPT_RE.test(src) || VENDOR_SCRIPT_RE.test(src)) && !GLOBAL_SCRIPT_RE.test(src)) {
                pushScript(el);
            }
        });
        nextDoc.querySelectorAll('body script').forEach(function (el) {
            var src = el.getAttribute('src') || '';
            if (src) {
                if (PAGE_SCRIPT_RE.test(src) || (VENDOR_SCRIPT_RE.test(src) && !GLOBAL_SCRIPT_RE.test(src))) {
                    pushScript(el);
                }
            } else if (!el.closest('#dlsStudentFooter, #dlsSupportWidget, #bottomNavBar, #topAppBar')) {
                pushScript(el);
            } else {
                // Skip inline scripts belonging to persistent shell chrome.
            }
        });
        return collected;
    }

    function isVendorReady(base) {
        if (/chart\.umd/i.test(base)) return typeof window.Chart === 'function';
        return true;
    }

    function waitForExistingScript(base, existingEl) {
        return new Promise(function (resolve) {
            if (isVendorReady(base)) {
                resolve();
                return;
            }
            var settled = false;
            var timer = null;
            var finish = function () {
                if (settled) return;
                settled = true;
                if (timer) clearInterval(timer);
                resolve();
            };
            existingEl.addEventListener('load', finish, { once: true });
            existingEl.addEventListener('error', finish, { once: true });
            var tries = 0;
            timer = setInterval(function () {
                tries += 1;
                if (isVendorReady(base) || tries > 80) finish();
            }, 100);
        });
    }

    function loadExternalScript(src, forceReload) {
        var base = src.split('?')[0];
        if (!forceReload) {
            if (vendorScriptPromises.has(base)) {
                return vendorScriptPromises.get(base);
            }
            var existingEl = Array.from(document.querySelectorAll('script[src]')).find(function (s) {
                return (s.getAttribute('src') || '').split('?')[0] === base;
            });
            if (existingEl) {
                var readyPromise = waitForExistingScript(base, existingEl);
                vendorScriptPromises.set(base, readyPromise);
                return readyPromise;
            }
        } else {
            document.querySelectorAll('script[data-dls-page-script]').forEach(function (old) {
                if (old.dataset.dlsPageScript === base) old.remove();
            });
        }
        var promise = new Promise(function (resolve) {
            var el = document.createElement('script');
            el.src = src;
            el.async = false;
            if (forceReload) el.dataset.dlsPageScript = base;
            el.onload = function () { resolve(); };
            el.onerror = function () { resolve(); };
            document.body.appendChild(el);
        });
        if (!forceReload) {
            vendorScriptPromises.set(base, promise);
        }
        return promise;
    }

    function syncPageOuterElements(nextDoc) {
        var existing = Array.from(document.body.children).filter(function (el) {
            if (el.tagName === 'SCRIPT' && (el.getAttribute('type') || '').toLowerCase() === 'application/json' && el.id) {
                return true;
            }
            return el.tagName === 'DIALOG' && el.id && !SHELL_DIALOG_IDS.has(el.id);
        });
        existing.forEach(function (el) {
            if (el.tagName === 'DIALOG' && el.open && typeof el.close === 'function') {
                el.close();
            }
            el.remove();
        });

        var nextEditModal = nextDoc.getElementById('dlsEditProfileModal');
        if (nextEditModal) {
            var curEditModal = document.getElementById('dlsEditProfileModal');
            if (curEditModal) {
                curEditModal.dataset.open = 'false';
                curEditModal.remove();
            }
            var clonedEditModal = document.importNode(nextEditModal, true);
            clonedEditModal.dataset.bound = '0';
            clonedEditModal.dataset.open = 'false';
            document.body.appendChild(clonedEditModal);
        }

        Array.from(nextDoc.body.children).forEach(function (el) {
            var isJsonConfig = el.tagName === 'SCRIPT'
                && (el.getAttribute('type') || '').toLowerCase() === 'application/json'
                && el.id;
            var isPageDialog = el.tagName === 'DIALOG' && el.id && !SHELL_DIALOG_IDS.has(el.id);
            if (!isJsonConfig && !isPageDialog) return;
            var clone = document.importNode(el, true);
            clone.dataset.dlsSoftnavOuter = 'true';
            document.body.appendChild(clone);
        });
    }

    async function runPageScripts(scripts) {
        await scripts.reduce(async (chain, old) => {
            await chain;
            var src = old.getAttribute('src') || '';
            if (src) {
                await loadExternalScript(src, PAGE_SCRIPT_RE.test(src));
                return;
            }
            var code = old.textContent || '';
            if (!code.trim()) return;
            var inline = document.createElement('script');
            var activeNonceEl = document.querySelector('script[nonce]');
            var activeNonce = activeNonceEl ? activeNonceEl.nonce || activeNonceEl.getAttribute('nonce') || '' : '';
            if (activeNonce) inline.nonce = activeNonce;
            inline.textContent = '(function(){\n' + code + '\n})();';
            document.body.appendChild(inline);
            inline.remove();
        }, Promise.resolve());
    }

    function scrollAfterNav(urlStr) {
        try {
            var dest = new URL(urlStr, window.location.href);
            if (dest.hash) {
                var target = document.getElementById(dest.hash.slice(1));
                if (target) {
                    target.scrollIntoView({ behavior: 'auto' });
                    return;
                }
            }
        } catch {
            // Fall through to top scroll when URL parsing fails.
        }
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }

    function shouldRemoveDuplicateFooter(nextMain) {
        var mainFooter = nextMain.querySelector('#dlsStudentFooter');
        if (!mainFooter) return;
        var hasOuterFooter = Array.from(document.querySelectorAll('#dlsStudentFooter')).some(function (f) {
            return !nextMain.contains(f);
        });
        if (hasOuterFooter) mainFooter.remove();
    }

    function applySwappedPage(doc, nextMain, nextHeader, curMain, curHeader, finalUrl, opts) {
        var scripts = collectPageScripts(doc, nextMain);
        nextMain.querySelectorAll('script').forEach(function (s) {
            var type = (s.getAttribute('type') || '').toLowerCase();
            if (!type || type === 'text/javascript' || type === 'application/javascript') s.remove();
        });

        document.title = doc.title || document.title;
        syncHeadStylesheets(doc);
        syncPageStyles(doc);
        syncBodyClasses(doc);
        curHeader.replaceWith(nextHeader);
        curMain.replaceWith(nextMain);
        shouldRemoveDuplicateFooter(nextMain);
        syncSidebarActiveState(doc);
        syncPageOuterElements(doc);

        if (!opts.fromPopstate) {
            if (opts.replace) window.history.replaceState({ dlsSoftNav: true }, '', finalUrl);
            else window.history.pushState({ dlsSoftNav: true }, '', finalUrl);
        }
        return scripts;
    }

    async function navigate(urlStr, options) {
        var opts = options || {};
        if (!isSoftNavRoute(urlStr)) {
            window.location.assign(urlStr);
            return;
        }

        if (activeController) {
            activeController.abort();
            activeController = null;
        }
        var controller = new AbortController();
        activeController = controller;
        var seq = currentNavSeq + 1;
        currentNavSeq = seq;
        var token = progressStart();

        try {
            var res = await fetch(urlStr, {
                method: 'GET',
                credentials: 'include',
                headers: { 'X-DLS-Soft-Nav': '1', Accept: 'text/html' },
                signal: controller.signal
            });
            if (seq !== currentNavSeq) return;
            var contentType = (res.headers.get('content-type') || '').toLowerCase();
            if (!res.ok || !contentType.includes('text/html') || !isSoftNavRoute(res.url)) {
                window.location.assign(res.url || urlStr);
                return;
            }

            var html = await readHtmlWithProgress(res, token);
            if (seq !== currentNavSeq) return;

            var doc = new DOMParser().parseFromString(html, 'text/html');
            var nextMain = doc.querySelector('main.dls-main, main.dls-main-sub');
            var curMain = document.querySelector('main.dls-main, main.dls-main-sub');
            var nextHeader = doc.getElementById('topAppBar');
            var curHeader = document.getElementById('topAppBar');
            if (!nextMain || !curMain || !nextHeader || !curHeader) {
                window.location.assign(urlStr);
                return;
            }

            var finalUrl = res.url || urlStr;
            var scripts = applySwappedPage(doc, nextMain, nextHeader, curMain, curHeader, finalUrl, opts);
            await runPageScripts(scripts);
            if (seq !== currentNavSeq) return;

            scrollAfterNav(finalUrl);
            window.dispatchEvent(new CustomEvent('dls:page-changed', { detail: { url: finalUrl } }));
        } catch (err) {
            if (err?.name === 'AbortError') return;
            window.location.assign(urlStr);
        } finally {
            if (activeController === controller) activeController = null;
            progressDone(token);
        }
    }

    document.addEventListener('click', function (event) {
        var target = event.target;
        var anchor = target && typeof target.closest === 'function' ? target.closest('a[href]') : null;
        if (!isSoftNavLink(anchor, event)) return;
        event.preventDefault();
        void navigate(anchor.href);
    });

    window.addEventListener('popstate', function () {
        if (isSoftNavRoute(window.location.href)) {
            void navigate(window.location.href, { fromPopstate: true });
        } else {
            window.location.reload();
        }
    });

    window.DLS_SoftNav = { navigate: navigate, isSoftNavRoute: isSoftNavRoute };
})();
