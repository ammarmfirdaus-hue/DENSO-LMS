// Regex-to-Material-Symbol lookup used to auto-inject icons on unlabeled action buttons.
const actionIcons = [
  [/hapus|delete|remove|nonaktifkan|keluar|logout/i, 'delete'],
  [/edit|ubah|perbarui|update/i, 'edit'],
  [/tambah|buat|create|add|baru/i, 'add'],
  [/simpan|save|perbarui akun/i, 'save'],
  [/kirim|send|publikasi|ajukan/i, 'send'],
  [/export|ekspor|download|unduh/i, 'download'],
  [/upload|unggah|pilih berkas/i, 'upload'],
  [/cari|search/i, 'search'],
  [/filter/i, 'filter_list'],
  [/tutup|close|batal|cancel/i, 'close'],
  [/masuk|login/i, 'login'],
  [/lihat|buka|detail|preview|pratinjau/i, 'visibility'],
  [/notifikasi|notification/i, 'notifications'],
  [/forum|diskusi|balas|reply/i, 'forum'],
  [/course|kursus|materi|pelajaran/i, 'menu_book'],
  [/nilai|grade|skor/i, 'grade'],
  [/salin|copy/i, 'content_copy'],
  [/pulihkan|restore|reset/i, 'restart_alt'],
  [/arsip|archive/i, 'archive'],
  [/lebih|selengkapnya|tampilkan semua|sembunyikan/i, 'expand_more'],
  [/quiz|ujian|asesmen|assessment/i, 'quiz'],
  [/tandai.*dibaca|selesai|setuju|approved|lulus/i, 'check_circle'],
  [/password|kata sandi|tampilkan password/i, 'visibility'],
  [/sebelumnya|kembali|back/i, 'arrow_back'],
  [/berikutnya|lanjut|next/i, 'arrow_forward'],
  [/profil|pengguna|akun|user/i, 'person'],
];

const ICON_ONLY_ACTION_SET = new Set([
  'detail',
  'lihat',
  'buka',
  'pratinjau',
  'preview',
  'edit',
  'ubah',
  'perbarui',
  'hapus',
  'delete',
  'remove',
  'unduh',
  'download',
  'salin',
  'copy',
  'setujui',
  'tolak',
  'kirim',
  'reset',
  'nonaktifkan',
  'aktifkan',
  'pulihkan',
  'restore',
  'arsip',
  'email',
  'koreksi',
  'nilai',
  'review',
  'lihat detail',
  'lihat jawaban',
  'buka detail',
  'buka lagi',
  'detail nilai',
]);
const ACTION_SOLID_RULES = [
  [/(?:^(?:edit|ubah|perbarui)\b)|\bedit\b/i, 'dls-action-solid-edit'],
  [/^(lihat|detail|buka|pratinjau|preview|email)\b/i, 'dls-action-solid-view'],
  [/^(simpan|setujui|terima|aktifkan|publish|publikasikan|selesai)\b/i, 'dls-action-solid-success'],
  [/^(export|ekspor|download|unduh)\b/i, 'dls-action-solid-info'],
  [/^(kirim|ajukan|reset|transfer|peringatan|nonaktif)\b/i, 'dls-action-solid-warning'],
  [/^(hapus|tolak|delete|remove)\b/i, 'dls-action-solid-danger'],
];
const ICON_CHILD_SELECTOR = 'svg, img, .material-symbol, .material-symbols-outlined, .material-icons';
const actionSelector = 'button, a[role="button"], input[type="submit"], input[type="button"]';

function iconFor(label) {
  return actionIcons.find(([pattern]) => pattern.test(label))?.[1] || '';
}

function normalizeIconOnlyAttributes(control, fallbackLabel) {
  if (!fallbackLabel) return;
  if (!control.getAttribute('title')) control.setAttribute('title', fallbackLabel);
  if (!control.getAttribute('aria-label')) control.setAttribute('aria-label', fallbackLabel);
}

function hideActionButtonTextNodes(control) {
  const container = control.querySelector('.dls-btn-content') || control;
  for (const node of Array.from(container.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
      node.textContent = '';
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const isIconEl = node.matches(ICON_CHILD_SELECTOR) || node.querySelector(ICON_CHILD_SELECTOR);
    if (!isIconEl && node.textContent.trim()) node.classList.add('sr-only');
  }
}

// Collapses table/row action buttons without counts into clean icon-only squares with tooltips.
function maybeCollapseToIconOnly(control, visibleText) {
  if (control.tagName === 'INPUT' || control.dataset.dlsKeepLabel === 'true') return false;
  if (!control.closest('td, .dls-action-row, [data-dls-icon-actions="true"]')) return false;
  if (!control.querySelector(ICON_CHILD_SELECTOR)) return false;

  if (!visibleText) {
    normalizeIconOnlyAttributes(control, control.getAttribute('aria-label') || control.getAttribute('title') || '');
    control.classList.add('dls-action-icon-only');
    return true;
  }

  if (/\d/.test(visibleText) || !ICON_ONLY_ACTION_SET.has(visibleText.toLowerCase())) return false;
  normalizeIconOnlyAttributes(control, visibleText);
  hideActionButtonTextNodes(control);
  control.classList.add('dls-action-icon-only');
  return true;
}

function applyActionSolidClass(control, label) {
  const matched = ACTION_SOLID_RULES.find(([pattern]) => pattern.test(label));
  if (matched) {
    control.classList.add(matched[1]);
    return;
  }
  const isDark = document.documentElement.classList.contains('dark');
  const color = /rgba?\(([^)]+)\)/.exec(getComputedStyle(control).color)?.[1].split(',').map(Number) || [];
  const isLightText = !isDark && color.length >= 3 && color.slice(0, 3).every((channel) => channel > 220);
  control.classList.add(isLightText ? 'dls-action-solid-primary' : 'dls-action-solid-neutral');
}

// Decorates plain action controls with inferred icons, neutral/semantic styles, and icon-only row collapse.
function decorateAction(control) {
  if (control.dataset.dlsActionIgnore === 'true') return;
  if (control.closest('[data-dls-action-ignore="true"], .driver-popover, .swal2-container')) return;
  if (control.getAttribute('role') === 'switch' || control.classList.contains('dls-toggle-switch')) return;
  if (control.closest('.dls-shell-chrome, .dls-shell-chrome-strong')) return;
  if (control.dataset.dlsActionDecorated === 'true') return;
  control.dataset.dlsActionDecorated = 'true';
  control.classList.add('dls-action-control');

  const visibleText = (control.innerText || control.value || '').replace(/\s+/g, ' ').trim();
  const label = [control.getAttribute('aria-label'), control.getAttribute('title'), visibleText]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!control.querySelector(ICON_CHILD_SELECTOR) && label && control.tagName !== 'INPUT') {
    const iconName = iconFor(label);
    if (iconName) {
      const icon = document.createElement('span');
      icon.className = 'material-symbol dls-action-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = iconName;
      const iconTarget =
        (control.classList.contains('dls-btn') && control.querySelector(':scope > .dls-btn-content')) || control;
      iconTarget.prepend(icon);
    }
  }

  maybeCollapseToIconOnly(control, visibleText);

  // Leave styling intact for buttons already managed by the Button component (.dls-btn).
  if (control.classList.contains('dls-btn')) return;

  const background = /rgba?\(([^)]+)\)/.exec(getComputedStyle(control).backgroundColor)?.[1].split(',').map(Number);
  const alpha = background?.length === 4 ? background[3] : 1;
  const isPureWhiteBg =
    background && background.length >= 3 && background[0] >= 248 && background[1] >= 248 && background[2] >= 248;
  if (!background || alpha < 0.85 || isPureWhiteBg) {
    applyActionSolidClass(control, label);
  }
}

function isActionVisible(control) {
  for (let element = control; element instanceof Element; element = element.parentElement) {
    if (
      element.hidden ||
      getComputedStyle(element).display === 'none' ||
      getComputedStyle(element).visibility === 'hidden'
    ) {
      return false;
    }
  }
  return true;
}

// Keeps icon-only groups in a clean inline row; uses 2x2 grid only for 4 labeled buttons.
function updateActionGroup(group) {
  if (!(group instanceof Element)) return;
  if (group.dataset.dlsActionLayoutIgnore === 'true') {
    group.classList.remove('dls-action-grid-2x2');
    return;
  }

  const controls = Array.from(group.children);
  const containsOnlyActions =
    controls.length > 0 &&
    controls.every((control) => control.matches(actionSelector) && control.dataset.dlsActionIgnore !== 'true');
  const hasIconOnly = controls.some(
    (control) => control.classList.contains('dls-action-icon-only') || control.classList.contains('dls-action-icon-btn')
  );
  const visibleCount = containsOnlyActions ? controls.filter(isActionVisible).length : 0;
  group.classList.toggle('dls-action-grid-2x2', visibleCount === 4 && !hasIconOnly);
  if (containsOnlyActions && hasIconOnly) {
    group.classList.add('dls-action-icon-group');
  }
}

// Scans an added DOM subtree and keeps dynamically mounted controls decorated via MutationObserver.
function scan(root = document) {
  if (root !== document && root?.closest?.('[data-dls-action-ignore-subtree="true"]')) return;
  const controls = Array.from(root.querySelectorAll?.(actionSelector) || []).filter(
    (el) => el.dataset.dlsActionIgnore !== 'true' && !el.closest?.('[data-dls-action-ignore-subtree="true"]')
  );
  if (root.matches?.(actionSelector) && root.dataset.dlsActionIgnore !== 'true') controls.unshift(root);
  if (!controls.length) return;

  controls.forEach(decorateAction);
  const visitedGroups = new Set();
  controls.forEach((control) => {
    const parent = control.parentElement;
    if (parent && !visitedGroups.has(parent)) {
      visitedGroups.add(parent);
      updateActionGroup(parent);
    }
  });
}

// Coalesces dynamic DOM mutations into a single animation frame to prevent synchronous layout thrashing.
const pendingRoots = new Set();
let flushTimer = null;

function flushPendingScans() {
  flushTimer = null;
  const roots = Array.from(pendingRoots).filter((node) => node?.isConnected);
  pendingRoots.clear();
  // Skip child nodes already covered by an ancestor scheduled in the same frame.
  const topRoots = roots.filter((node) => !roots.some((other) => other !== node && other.contains(node)));
  for (const node of topRoots) {
    scan(node);
  }
}

function scheduleMutationScan(node) {
  if (node?.nodeType !== Node.ELEMENT_NODE) return;
  if (node.closest?.('[data-dls-action-ignore-subtree="true"]')) return;
  pendingRoots.add(node);
  if (flushTimer !== null) return;
  if (typeof requestAnimationFrame === 'function') {
    flushTimer = requestAnimationFrame(flushPendingScans);
  } else {
    flushTimer = setTimeout(flushPendingScans, 16);
  }
}

scan();
new MutationObserver((records) => {
  for (const record of records) {
    scheduleMutationScan(record.target);
    for (const node of record.addedNodes) {
      if (node.nodeType === Node.ELEMENT_NODE) scheduleMutationScan(node);
    }
  }
}).observe(document.documentElement, { childList: true, subtree: true });

// Universal centered-spinner & rate-limit controller for processing, submit, fetch, and render buttons.
const PROCESS_VERBS = new Set([
  'masuk',
  'login',
  'daftar',
  'enroll',
  'simpan',
  'save',
  'kirim',
  'send',
  'hapus',
  'delete',
  'remove',
  'edit',
  'ubah',
  'perbarui',
  'update',
  'buat',
  'tambah',
  'create',
  'add',
  'unduh',
  'download',
  'export',
  'ekspor',
  'cetak',
  'print',
  'cari',
  'search',
  'filter',
  'reset',
  'muat',
  'load',
  'lacak',
  'refresh',
  'sinkron',
  'sync',
  'pulihkan',
  'restore',
  'setuju',
  'setujui',
  'approve',
  'tolak',
  'reject',
  'mulai',
  'lanjut',
  'lanjutkan',
  'selesai',
  'koreksi',
  'verify',
  'verifikasi',
  'ajukan',
  'publikasi',
  'publish',
  'aktivasi',
  'nonaktif',
  'nonaktifkan',
  'arsip',
  'tandai',
  'salin',
  'copy',
  'otp',
  'keluar',
  'logout',
  'uji',
  'test',
]);
const CLOSE_LABEL_WORDS = new Set(['tutup', 'batal', 'cancel', 'close', 'tutup modal', 'batal modal']);
const SPIN_IGNORE_CONTAINERS =
  '[data-dls-spin-ignore="true"], #dlsAdminSidebar, #bottomNavBar, #studentMobileProfileDropup, #dlsRightPanel, #curriculumDropdown, .eb-nav-aside, .dls-shell-chrome-strong, aside nav, nav.fixed.bottom-0, .driver-popover, .tox-tinymce, .tox-tbtn, #dlsImagePreviewOverlay';
const processClickSelector = 'button, a[role="button"], a[href], input[type="submit"], input[type="button"]';
const activeButtonStates = new WeakMap();
const activeControls = new Set();
let recentInteractContext = null;

function resolveControlLabel(control) {
  const visible = (control.innerText || control.textContent || control.value || '').replace(/\s+/g, ' ').trim();
  return [control.getAttribute('aria-label'), control.getAttribute('title'), visible]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasProcessVerb(label) {
  const normalized = String(label || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();
  if (!normalized) return false;
  return normalized.split(/\s+/).some((token) => PROCESS_VERBS.has(token));
}

function isSpinIgnoredControl(control) {
  if (!control || control.closest(SPIN_IGNORE_CONTAINERS)) return true;
  if (control.classList.contains('fixed')) return true;
  if (control.getAttribute('aria-disabled') === 'true') return true;
  const role = control.getAttribute('role');
  if (role === 'switch' || role === 'tab' || control.classList.contains('dls-toggle-switch')) return true;
  if (control.getAttribute('tabindex') === '-1') return true;
  const isSubmit = control.getAttribute('type') === 'submit';
  const label = resolveControlLabel(control).toLowerCase();
  if (!isSubmit && CLOSE_LABEL_WORDS.has(label)) return true;
  if (!isSubmit && /^(reset pencarian|hapus kata kunci|hapus pencarian|perkecil|lebarkan|tutup\b)/i.test(label))
    return true;
  return !isSubmit && /password|kata sandi/i.test(control.getAttribute('aria-label') || '');
}

function isNavigationCtaAnchor(control) {
  if (control.tagName !== 'A') return false;
  if (control.hasAttribute('download') || (control.target && control.target !== '_self')) return false;
  const href = control.getAttribute('href') || '';
  if (
    !href ||
    href.startsWith('#') ||
    href.startsWith('javascript:') ||
    href.startsWith('mailto:') ||
    href.startsWith('tel:')
  ) {
    return false;
  }
  return (
    control.classList.contains('dls-btn') ||
    control.classList.contains('dls-action-control') ||
    control.getAttribute('role') === 'button'
  );
}

function isProcessActionControl(control) {
  if (isSpinIgnoredControl(control)) return false;
  if (control.getAttribute('type') === 'submit') return true;
  if (control.tagName === 'BUTTON' && !control.getAttribute('type') && Boolean(control.closest('form'))) return true;
  if (isNavigationCtaAnchor(control)) return true;
  if (control.classList.contains('dls-action-icon-only')) return true;
  if (control.hasAttribute('aria-pressed')) return false;
  return hasProcessVerb(resolveControlLabel(control));
}

function parseColorChannels(colorStr) {
  const match = /rgba?\(([^)]+)\)/.exec(String(colorStr || ''));
  return match ? match[1].split(',').map((v) => Number(v.trim())) : [];
}

function resolveSpinnerColor(control) {
  const color = getComputedStyle(control).color;
  const channels = parseColorChannels(color);
  const alpha = channels.length >= 4 ? channels[3] : 1;
  if (color && alpha > 0.05) return color;
  const bgChannels = parseColorChannels(getComputedStyle(control).backgroundColor);
  const bgAlpha = bgChannels.length >= 4 ? bgChannels[3] : 1;
  if (bgAlpha > 0.2 && bgChannels.length >= 3) {
    const lum = (0.299 * bgChannels[0] + 0.587 * bgChannels[1] + 0.114 * bgChannels[2]) / 255;
    return lum < 0.55 ? '#ffffff' : '#25292e';
  }
  return document.documentElement.classList.contains('dark') ? '#ededed' : '#25292e';
}

function injectSpinnerOverlay(control, forceForDlsBtn = false) {
  if (control.tagName === 'INPUT') return;
  if (control.dataset.dlsSpinManaged === 'true') return;
  if (control.classList.contains('dls-btn') && !forceForDlsBtn) return;
  if (control.querySelector(':scope > .dls-btn-spinner-wrap')) return;
  const wrap = document.createElement('span');
  wrap.className = 'dls-btn-spinner-wrap';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.dataset.dlsInjectedSpinner = 'true';
  const spinner = document.createElement('span');
  spinner.className = 'dls-btn-spinner';
  wrap.appendChild(spinner);
  control.appendChild(wrap);
}

function finalizeStop(control) {
  const state = activeButtonStates.get(control);
  if (!state) return;
  if (state.releaseTimer) window.clearTimeout(state.releaseTimer);
  if (state.safetyTimer) window.clearTimeout(state.safetyTimer);
  activeButtonStates.delete(control);
  activeControls.delete(control);
  control.classList.remove('dls-btn-processing');
  delete control.dataset.dlsProcessing;
  control.style.removeProperty('--dls-spinner-color');
  if (!state.managedByReactButton) {
    control.removeAttribute('aria-busy');
    if (control.tagName === 'BUTTON' || control.tagName === 'INPUT') {
      control.disabled = state.originallyDisabled;
    }
  }
  const injectedWrap = control.querySelector(':scope > .dls-btn-spinner-wrap[data-dls-injected-spinner="true"]');
  if (injectedWrap) {
    injectedWrap.remove();
  } else {
    const legacyWrap =
      !control.classList.contains('dls-btn') && control.dataset.dlsSpinManaged !== 'true'
        ? control.querySelector(':scope > .dls-btn-spinner-wrap[aria-hidden="true"]')
        : null;
    if (legacyWrap) legacyWrap.remove();
  }
  control.dataset.dlsCooldownUntil = String(Date.now() + 260);
}

function scheduleRelease(control, immediate = false) {
  const state = activeButtonStates.get(control);
  if (!state) return;
  if (!immediate && state.pendingPromises.size > 0) return;
  const remaining = immediate ? 0 : Math.max(0, state.minUntil - Date.now());
  if (state.releaseTimer) window.clearTimeout(state.releaseTimer);
  if (remaining === 0) {
    finalizeStop(control);
    return;
  }
  state.releaseTimer = window.setTimeout(() => finalizeStop(control), remaining);
}

function startControlProcessing(control, options = {}) {
  if (!control?.isConnected || isSpinIgnoredControl(control)) return;
  const existing = activeButtonStates.get(control);
  const now = Date.now();
  const defaultMinMs = control.classList.contains('dls-btn') ? 0 : 320;
  const minMs = typeof options.minMs === 'number' ? options.minMs : defaultMinMs;
  const timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : 30000;
  if (existing) {
    existing.minUntil = Math.max(existing.minUntil, now + minMs);
    return;
  }
  const managedByReactButton =
    (control.classList.contains('dls-btn') && control.getAttribute('aria-busy') === 'true') ||
    control.dataset.dlsSpinManaged === 'true';
  const state = {
    managedByReactButton,
    originallyDisabled: Boolean(control.disabled),
    minUntil: now + minMs,
    pendingPromises: new Set(),
    releaseTimer: null,
    safetyTimer: window.setTimeout(() => finalizeStop(control), timeoutMs),
  };
  activeButtonStates.set(control, state);
  activeControls.add(control);
  if (!managedByReactButton) {
    const computedColor = resolveSpinnerColor(control);
    control.style.setProperty('--dls-spinner-color', computedColor);
    control.dataset.dlsProcessing = 'true';
    control.setAttribute('aria-busy', 'true');
    control.classList.add('dls-btn-processing');
    if (control.classList.contains('dls-btn')) {
      queueMicrotask(() => {
        const cur = activeButtonStates.get(control);
        if (control.isConnected && cur && !control.querySelector(':scope > .dls-btn-spinner-wrap')) {
          cur.minUntil = Math.max(cur.minUntil, Date.now() + 240);
          injectSpinnerOverlay(control, true);
        }
      });
    } else {
      injectSpinnerOverlay(control);
    }
    if (control.tagName === 'BUTTON' || control.tagName === 'INPUT') {
      control.disabled = true;
    }
  }
}

function recordRecentInteraction(control) {
  if (!control || isSpinIgnoredControl(control)) return;
  if (recentInteractContext?.clearTimer) window.clearTimeout(recentInteractContext.clearTimer);
  recentInteractContext = {
    control,
    at: Date.now(),
    fetchStarted: false,
    clearTimer: window.setTimeout(() => {
      if (recentInteractContext?.control === control) recentInteractContext = null;
    }, 60),
  };
}

function trackFetchForControl(control, promise) {
  const minMs = control?.classList?.contains('dls-btn') ? 0 : 280;
  startControlProcessing(control, { minMs, timeoutMs: 30000 });
  const state = activeButtonStates.get(control);
  if (!state) return;
  state.pendingPromises.add(promise);
  Promise.resolve(promise).then(
    () => {
      state.pendingPromises.delete(promise);
      scheduleRelease(control);
    },
    () => {
      state.pendingPromises.delete(promise);
      scheduleRelease(control);
    }
  );
}

function installGlobalFetchTracker() {
  if (typeof window.fetch !== 'function' || window.fetch.__dlsWrapped) return;
  const nativeFetch = window.fetch.bind(window);
  const wrappedFetch = function dlsTrackedFetch(input, init) {
    const promise = nativeFetch(input, init);
    if (recentInteractContext && Date.now() - recentInteractContext.at <= 60) {
      recentInteractContext.fetchStarted = true;
      trackFetchForControl(recentInteractContext.control, promise);
    }
    return promise;
  };
  wrappedFetch.__dlsWrapped = true;
  window.fetch = wrappedFetch;
}

function handleActionClickCapture(event) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const control = event.target?.closest?.(processClickSelector);
  if (!control || isSpinIgnoredControl(control)) return;
  const cooldownUntil = Number(control.dataset.dlsCooldownUntil || 0);
  if (control.dataset.dlsProcessing === 'true' || Date.now() < cooldownUntil) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  recordRecentInteraction(control);
  if (!isProcessActionControl(control)) return;
  window.setTimeout(() => {
    if (!control.isConnected || control.dataset.dlsProcessing === 'true' || control.disabled) return;
    if (recentInteractContext?.control === control && recentInteractContext.fetchStarted) return;
    startControlProcessing(control, { minMs: 420, timeoutMs: 12000 });
    scheduleRelease(control);
  }, 0);
}

function resolveSubmitControl(form, event) {
  if (event.submitter instanceof HTMLElement) return event.submitter;
  return form.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');
}

function handleFormSubmitCapture(event) {
  const form = event.target;
  if (form?.tagName !== 'FORM') return;
  const submitter = resolveSubmitControl(form, event);
  if (!submitter || isSpinIgnoredControl(submitter)) return;
  recordRecentInteraction(submitter);
}

function handleFormSubmitBubble(event) {
  const form = event.target;
  if (form?.tagName !== 'FORM') return;
  const submitter = resolveSubmitControl(form, event);
  if (!submitter || isSpinIgnoredControl(submitter)) return;
  if (submitter.dataset.dlsSpinManaged === 'true') {
    if (!event.defaultPrevented) {
      startControlProcessing(submitter, { minMs: 1500, timeoutMs: 25000 });
    }
    return;
  }
  if (!event.defaultPrevented) {
    startControlProcessing(submitter, { minMs: 1500, timeoutMs: 25000 });
    return;
  }
  window.setTimeout(() => {
    if (!submitter.isConnected || submitter.dataset.dlsProcessing === 'true') return;
    if (recentInteractContext?.control === submitter && recentInteractContext.fetchStarted) return;
    startControlProcessing(submitter, { minMs: 360, timeoutMs: 10000 });
    scheduleRelease(submitter);
  }, 0);
}

function releaseAllControls() {
  for (const control of Array.from(activeControls)) {
    finalizeStop(control);
  }
}

installGlobalFetchTracker();
document.addEventListener('click', handleActionClickCapture, true);
document.addEventListener('submit', handleFormSubmitCapture, true);
document.addEventListener('submit', handleFormSubmitBubble, false);
window.addEventListener('pageshow', releaseAllControls);

window.dlsButtonLoading = {
  start: (control, opts) => startControlProcessing(control, opts),
  stop: (control) => scheduleRelease(control, true),
  withLock: (control, asyncFn) => {
    startControlProcessing(control, { minMs: 280, timeoutMs: 30000 });
    return Promise.resolve()
      .then(asyncFn)
      .finally(() => scheduleRelease(control));
  },
};
