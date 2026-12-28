// Client-side exam deterrents on .dls-quiz-protected pages; emits 'dls:quiz-violation' events for server logging.
(function () {
  'use strict';
  var root = document.documentElement;
  var protectedPage = document.body.classList.contains('dls-quiz-protected');
  if (!protectedPage) return;

  function emitViolation(type, reason) {
    try {
      document.dispatchEvent(new CustomEvent('dls:quiz-violation', {
        detail: { type: type, reason: reason }
      }));
    } catch {
      // Ignore event dispatch errors on unsupported contexts.
    }
  }

  function isEditableElement(target) {
    if (!target?.tagName) return false;
    var tag = target.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA';
  }

  function block(event) {
    event.preventDefault();
    event.stopPropagation();
  }

  document.addEventListener('contextmenu', function (event) {
    block(event);
    if (!isEditableElement(event.target)) {
      emitViolation('context_menu', 'mengklik kanan pada halaman evaluasi');
    }
  }, true);

  ['copy', 'cut'].forEach(function (name) {
    document.addEventListener(name, function (event) {
      if (isEditableElement(event.target)) return;
      block(event);
      emitViolation('copy_attempt', 'mencoba menyalin atau memotong konten soal evaluasi');
    }, true);
  });

  ['dragstart', 'selectstart'].forEach(function (name) {
    document.addEventListener(name, function (event) {
      if (isEditableElement(event.target)) return;
      block(event);
    }, true);
  });

  var RESTRICTED_SHORTCUT_LABELS = {
    p: 'mencetak halaman',
    s: 'menyimpan halaman',
    u: 'melihat kode sumber halaman'
  };

  function isDevtoolsShortcut(key, ctrlOrCmd, event) {
    if (key === 'f12') return true;
    if (ctrlOrCmd && event.shiftKey && ['i', 'j', 'c', 'k'].includes(key)) return true;
    return Boolean(event.metaKey && event.altKey && ['i', 'j', 'c'].includes(key));
  }

  function clearClipboardIfAvailable() {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText('').catch(function () {});
    }
  }

  document.addEventListener('keydown', function (event) {
    var key = String(event.key || '').toLowerCase();
    var ctrlOrCmd = Boolean(event.ctrlKey || event.metaKey);

    if (isDevtoolsShortcut(key, ctrlOrCmd, event)) {
      block(event);
      emitViolation('devtools_shortcut', 'menekan pintasan Developer Tools / Inspect Element');
      return;
    }

    if (ctrlOrCmd && ['n', 't'].includes(key)) {
      block(event);
      emitViolation('new_window_shortcut', event.shiftKey ? 'mencoba membuka jendela incognito baru' : 'mencoba membuka tab atau jendela baru');
      return;
    }

    if (ctrlOrCmd && RESTRICTED_SHORTCUT_LABELS[key]) {
      block(event);
      emitViolation('restricted_shortcut', 'menekan pintasan terlarang (' + RESTRICTED_SHORTCUT_LABELS[key] + ')');
      return;
    }

    if (ctrlOrCmd && ['c', 'x'].includes(key) && !isEditableElement(event.target)) {
      block(event);
      emitViolation('copy_attempt', 'mencoba menyalin konten soal evaluasi');
      return;
    }

    if (key === 'printscreen') {
      block(event);
      clearClipboardIfAvailable();
      emitViolation('screenshot_key', 'menekan tombol tangkapan layar (PrintScreen)');
    }
  }, true);

  document.addEventListener('keyup', function (event) {
    var key = String(event.key || '').toLowerCase();
    if (key === 'printscreen') {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText('').catch(function () {});
      }
      emitViolation('screenshot_key', 'menekan tombol tangkapan layar (PrintScreen)');
    }
  }, true);

  document.addEventListener('visibilitychange', function () {
    var away = document.visibilityState === 'hidden';
    root.classList.toggle('dls-quiz-away', away);
    if (!away) window.setTimeout(function () { root.classList.remove('dls-quiz-away'); }, 250);
  });

  // Blurs content when switching tabs/apps and logs print attempts.
  window.addEventListener('beforeprint', function () {
    root.classList.add('dls-quiz-away');
    emitViolation('print_attempt', 'mencoba mencetak halaman evaluasi');
  });
  window.addEventListener('afterprint', function () { root.classList.remove('dls-quiz-away'); });
}());
