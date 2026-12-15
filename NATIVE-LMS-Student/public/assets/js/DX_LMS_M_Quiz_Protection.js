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
    } catch (_) {}
  }

  function isEditableElement(target) {
    if (!target || !target.tagName) return false;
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

  document.addEventListener('keydown', function (event) {
    var key = String(event.key || '').toLowerCase();
    var ctrlOrCmd = Boolean(event.ctrlKey || event.metaKey);

    if (key === 'f12' || (ctrlOrCmd && event.shiftKey && ['i', 'j', 'c', 'k'].includes(key)) || (event.metaKey && event.altKey && ['i', 'j', 'c'].includes(key))) {
      block(event);
      emitViolation('devtools_shortcut', 'menekan pintasan Developer Tools / Inspect Element');
      return;
    }

    if (ctrlOrCmd && ['n', 't'].includes(key)) {
      block(event);
      emitViolation('new_window_shortcut', event.shiftKey ? 'mencoba membuka jendela incognito baru' : 'mencoba membuka tab atau jendela baru');
      return;
    }

    if (ctrlOrCmd && ['u', 's', 'p'].includes(key)) {
      block(event);
      var actionLabel = key === 'p' ? 'mencetak halaman' : (key === 's' ? 'menyimpan halaman' : 'melihat kode sumber halaman');
      emitViolation('restricted_shortcut', 'menekan pintasan terlarang (' + actionLabel + ')');
      return;
    }

    if (ctrlOrCmd && ['c', 'x'].includes(key) && !isEditableElement(event.target)) {
      block(event);
      emitViolation('copy_attempt', 'mencoba menyalin konten soal evaluasi');
      return;
    }

    if (key === 'printscreen') {
      block(event);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('').catch(function () {});
        }
      } catch (_) {}
      emitViolation('screenshot_key', 'menekan tombol tangkapan layar (PrintScreen)');
    }
  }, true);

  document.addEventListener('keyup', function (event) {
    var key = String(event.key || '').toLowerCase();
    if (key === 'printscreen') {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('').catch(function () {});
        }
      } catch (_) {}
      emitViolation('screenshot_key', 'menekan tombol tangkapan layar (PrintScreen)');
    }
  }, true);

  document.addEventListener('visibilitychange', function () {
    var away = document.visibilityState === 'hidden';
    root.classList.toggle('dls-quiz-away', away);
    if (!away) window.setTimeout(function () { root.classList.remove('dls-quiz-away'); }, 250);
  });

  // Tidak menjamin anti-screen-capture, tetapi mencegah hasil quiz terbaca saat
  // pengguna berpindah tab/aplikasi dan mencatat percobaan cetak halaman.
  window.addEventListener('beforeprint', function () {
    root.classList.add('dls-quiz-away');
    emitViolation('print_attempt', 'mencoba mencetak halaman evaluasi');
  });
  window.addEventListener('afterprint', function () { root.classList.remove('dls-quiz-away'); });
}());
