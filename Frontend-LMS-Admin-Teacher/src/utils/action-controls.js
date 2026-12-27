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

const iconOnlyActionPattern = /^(detail|lihat|buka|pratinjau|preview|edit|ubah|perbarui|hapus|delete|remove|unduh|download|salin|copy|setujui|tolak|kirim|reset|nonaktifkan|aktifkan|pulihkan|restore|arsip|email|koreksi|nilai|review|lihat detail|lihat jawaban|buka detail|buka lagi|detail nilai)$/i;
const actionSelector = 'button, a[role="button"], input[type="submit"], input[type="button"]';

function iconFor(label) {
  return actionIcons.find(([pattern]) => pattern.test(label))?.[1] || '';
}

// Collapses table/row action buttons without counts into clean icon-only squares with tooltips.
function maybeCollapseToIconOnly(control, visibleText) {
  if (control.tagName === 'INPUT') return false;
  if (control.dataset.dlsKeepLabel === 'true') return false;
  const inCompactRow = Boolean(control.closest('td, .dls-action-row, [data-dls-icon-actions="true"]'));
  if (!inCompactRow) return false;
  const hasIcon = Boolean(control.querySelector('svg, img, .material-symbol, .material-symbols-outlined, .material-icons'));
  if (!hasIcon) return false;

  // Already icon-only button (no visible text): normalize to uniform square dimensions.
  if (!visibleText) {
    const fallbackLabel = control.getAttribute('aria-label') || control.getAttribute('title') || '';
    if (fallbackLabel) {
      if (!control.getAttribute('title')) control.setAttribute('title', fallbackLabel);
      if (!control.getAttribute('aria-label')) control.setAttribute('aria-label', fallbackLabel);
    }
    control.classList.add('dls-action-icon-only');
    return true;
  }

  if (/\d/.test(visibleText)) return false;
  if (!iconOnlyActionPattern.test(visibleText)) return false;

  if (!control.getAttribute('title')) control.setAttribute('title', visibleText);
  if (!control.getAttribute('aria-label')) control.setAttribute('aria-label', visibleText);

  Array.from(control.childNodes).forEach(node => {
    if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
      node.textContent = '';
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const isIconEl = node.matches('svg, img, .material-symbol, .material-symbols-outlined, .material-icons')
        || node.querySelector('svg, img, .material-symbol, .material-symbols-outlined, .material-icons');
      if (!isIconEl && node.textContent.trim()) {
        node.classList.add('sr-only');
      }
    }
  });
  control.classList.add('dls-action-icon-only');
  return true;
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
    .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const hasIcon = control.querySelector('svg, img, .material-symbol, .material-symbols-outlined, .material-icons');
  if (!hasIcon && label && control.tagName !== 'INPUT') {
    const iconName = iconFor(label);
    if (iconName) {
      const icon = document.createElement('span');
      icon.className = 'material-symbol dls-action-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = iconName;
      control.prepend(icon);
    }
  }

  maybeCollapseToIconOnly(control, visibleText);

  // Leave styling intact for buttons already managed by the Button component (.dls-btn).
  if (control.classList.contains('dls-btn')) return;

  const background = getComputedStyle(control).backgroundColor.match(/rgba?\(([^)]+)\)/)?.[1].split(',').map(Number);
  const alpha = background?.length === 4 ? background[3] : 1;
  const isPureWhiteBg = background && background.length >= 3 && background[0] >= 248 && background[1] >= 248 && background[2] >= 248;
  if (!background || alpha < 0.85 || isPureWhiteBg) {
    if (/(?:^(?:edit|ubah|perbarui)\b)|\bedit\b/i.test(label)) {
      control.classList.add('dls-action-solid-edit');
    } else if (/^(lihat|detail|buka|pratinjau|preview|email)\b/i.test(label)) {
      control.classList.add('dls-action-solid-view');
    } else if (/^(simpan|setujui|terima|aktifkan|publish|publikasikan|selesai)\b/i.test(label)) {
      control.classList.add('dls-action-solid-success');
    } else if (/^(export|ekspor|download|unduh)\b/i.test(label)) {
      control.classList.add('dls-action-solid-info');
    } else if (/^(kirim|ajukan|reset|transfer|peringatan|nonaktif)\b/i.test(label)) {
      control.classList.add('dls-action-solid-warning');
    } else if (/^(hapus|tolak|delete|remove)\b/i.test(label)) {
      control.classList.add('dls-action-solid-danger');
    } else {
      const color = getComputedStyle(control).color.match(/rgba?\(([^)]+)\)/)?.[1].split(',').map(Number) || [];
      const isLightText = color.length >= 3 && color.slice(0, 3).every(channel => channel > 220);
      control.classList.add(isLightText ? 'dls-action-solid-primary' : 'dls-action-solid-neutral');
    }
  }
}

function isActionVisible(control) {
  for (let element = control; element instanceof Element; element = element.parentElement) {
    if (element.hidden || getComputedStyle(element).display === 'none' || getComputedStyle(element).visibility === 'hidden') {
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
  const containsOnlyActions = controls.length > 0 && controls.every(control =>
    control.matches(actionSelector) && control.dataset.dlsActionIgnore !== 'true'
  );
  const hasIconOnly = controls.some(control =>
    control.classList.contains('dls-action-icon-only') ||
    control.classList.contains('dls-action-icon-btn')
  );
  const visibleCount = containsOnlyActions ? controls.filter(isActionVisible).length : 0;
  group.classList.toggle('dls-action-grid-2x2', visibleCount === 4 && !hasIconOnly);
  if (containsOnlyActions && hasIconOnly) {
    group.classList.add('dls-action-icon-group');
  }
}

// Scans an added DOM subtree and keeps dynamically mounted controls decorated via MutationObserver.
function scan(root = document) {
  const controls = Array.from(root.querySelectorAll?.(actionSelector) || []);
  if (root.matches?.(actionSelector)) controls.unshift(root);

  controls.forEach(decorateAction);
  controls.forEach(control => updateActionGroup(control.parentElement));
}

// Coalesces dynamic DOM mutations into a single animation frame to prevent synchronous layout thrashing.
const pendingRoots = new Set();
let flushTimer = null;

function flushPendingScans() {
  flushTimer = null;
  const roots = Array.from(pendingRoots);
  pendingRoots.clear();
  for (const node of roots) {
    if (node?.isConnected) scan(node);
  }
}

function scheduleMutationScan(node) {
  if (!node || node.nodeType !== Node.ELEMENT_NODE) return;
  pendingRoots.add(node);
  if (flushTimer !== null) return;
  if (typeof requestAnimationFrame === 'function') {
    flushTimer = requestAnimationFrame(flushPendingScans);
  } else {
    flushTimer = setTimeout(flushPendingScans, 16);
  }
}

scan();
new MutationObserver(records => {
  for (const record of records) {
    scheduleMutationScan(record.target);
    for (const node of record.addedNodes) {
      if (node.nodeType === Node.ELEMENT_NODE) scheduleMutationScan(node);
    }
  }
}).observe(document.documentElement, { childList: true, subtree: true });
