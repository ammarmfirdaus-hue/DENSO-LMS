(function () {
  'use strict';

  var cfg = window.DLS_I18N;
  if (!cfg || cfg.locale !== 'en' || !cfg.dict) return;

  var dict = cfg.dict;
  var lookup = new Map();
  var lookupLower = new Map();
  Object.keys(dict).forEach(function (k) {
    var trimmed = k.trim();
    if (trimmed && dict[k] && dict[k] !== trimmed) {
      lookup.set(trimmed, dict[k]);
      var lk = trimmed.toLowerCase();
      if (!lookupLower.has(lk)) lookupLower.set(lk, dict[k]);
    }
  });

  function matchCase(src, tr) {
    if (src.length >= 3 && src === src.toUpperCase() && /[A-Z]/.test(src)) {
      return tr.toUpperCase();
    }
    return tr;
  }

  function dictLookup(trimmed) {
    if (lookup.has(trimmed)) return lookup.get(trimmed);
    var lk = trimmed.toLowerCase();
    if (lookupLower.has(lk)) return matchCase(trimmed, lookupLower.get(lk));
    var pm = trimmed.match(/^([^:.?!…]{1,200})([:.?!…]{1,5})$/);
    if (pm) {
      var base = pm[1].trim();
      var punct = pm[2];
      if (lookup.has(base)) return lookup.get(base) + punct;
      var bl = base.toLowerCase();
      if (lookupLower.has(bl)) return matchCase(base, lookupLower.get(bl)) + punct;
    }
    return null;
  }

  // Update <html lang="en"> immediately for accessibility & browser autofill.
  if (document.documentElement) {
    document.documentElement.setAttribute('lang', 'en');
  }

  var SKIP_TAGS = {
    SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1,
    NOSCRIPT: 1, SVG: 1, MATH: 1
  };
  var ATTRS = ['placeholder', 'title', 'aria-label'];

  function shouldSkipElement(el) {
    if (!el || el.nodeType !== 1) return true;
    if (SKIP_TAGS[el.tagName]) return true;
    if (el.classList && el.classList.contains('material-symbols-outlined')) return true;
    if (el.closest && el.closest('[data-no-i18n="true"], [contenteditable="true"]')) return true;
    return false;
  }

  function translateTextValue(raw) {
    if (!raw) return null;
    var trimmed = raw.trim();
    if (!trimmed || trimmed.length > 220) return null;
    var direct = dictLookup(trimmed);
    if (direct !== null) {
      return raw.replace(trimmed, direct);
    }
    // Common dynamic Indonesian patterns (fast regex fallback).
    var m;
    if ((m = trimmed.match(/^Menampilkan\s+(\S{1,40})\s+dari\s+(\d{1,12})\s+(data|sesi|course|notifikasi|pengguna)$/i))) {
      var unitMap = { data: 'entries', sesi: 'sessions', course: 'courses', notifikasi: 'notifications', pengguna: 'users' };
      return raw.replace(trimmed, 'Showing ' + m[1] + ' of ' + m[2] + ' ' + (unitMap[m[3].toLowerCase()] || m[3]));
    }
    if ((m = trimmed.match(/^(\d+)\s+dari\s+(\d+)\s+modul\s+selesai$/i))) {
      return raw.replace(trimmed, m[1] + ' of ' + m[2] + ' modules completed');
    }
    if ((m = trimmed.match(/^(\d+)\s+dari\s+(\d+)\s+materi\s+selesai$/i))) {
      return raw.replace(trimmed, m[1] + ' of ' + m[2] + ' lessons completed');
    }
    if ((m = trimmed.match(/^(\d+)\s+Course\s+Aktif$/i))) {
      return raw.replace(trimmed, m[1] + ' Active Courses');
    }
    if ((m = trimmed.match(/^(\d+)\s+modul\s+tersedia$/i))) {
      return raw.replace(trimmed, m[1] + ' modules available');
    }
    if ((m = trimmed.match(/^(\d+)\/(\d+)\s+modul$/i))) {
      return raw.replace(trimmed, m[1] + '/' + m[2] + ' modules');
    }
    if ((m = trimmed.match(/^(\d+)\/(\d+)\s+materi$/i))) {
      return raw.replace(trimmed, m[1] + '/' + m[2] + ' lessons');
    }
    if ((m = trimmed.match(/^(\d+)\s+sesi$/i))) {
      return raw.replace(trimmed, m[1] + ' sessions');
    }
    if ((m = trimmed.match(/^Sesi\s+(\d+)$/i))) {
      return raw.replace(trimmed, 'Session ' + m[1]);
    }
    if ((m = trimmed.match(/^(\d+)\s+Soal/i))) {
      return raw.replace(trimmed, trimmed.replace(/Soal/i, 'Questions'));
    }
    if ((m = trimmed.match(/^(\d+)\s+baru$/i))) {
      return raw.replace(trimmed, m[1] + ' new');
    }
    if ((m = trimmed.match(/^(\d+)\s+percobaan\s+tersisa$/i))) {
      return raw.replace(trimmed, m[1] + ' attempts left');
    }
    if ((m = trimmed.match(/^Post\s+Test:\s{0,4}([^\n]{1,160})$/i))) {
      return raw.replace(trimmed, 'Post Test: ' + m[1].replace(/Terkunci/i, 'Locked').replace(/Selesai/i, 'Completed').replace(/Siap/i, 'Ready'));
    }
    if ((m = trimmed.match(/^Nilai:\s{0,4}([^\n]{1,160})$/i))) {
      return raw.replace(trimmed, 'Score: ' + m[1]);
    }
    if ((m = trimmed.match(/^Menampilkan\s+(\d+)\s+sesi$/i))) {
      return raw.replace(trimmed, 'Showing ' + m[1] + ' sessions');
    }
    if ((m = trimmed.match(/^Tampilkan\s+Semua\s*\((\d+)\)$/i))) {
      return raw.replace(trimmed, 'Show All (' + m[1] + ')');
    }
    if ((m = trimmed.match(/^Halaman\s+(\d+)\s+dari\s+(\d+)$/i))) {
      return raw.replace(trimmed, 'Page ' + m[1] + ' of ' + m[2]);
    }
    if ((m = trimmed.match(/^Soal\s+(\d+)\s+dari\s+(\d+)$/i))) {
      return raw.replace(trimmed, 'Question ' + m[1] + ' of ' + m[2]);
    }
    if ((m = trimmed.match(/^(\d+)\s+menit\s+baca$/i))) {
      return raw.replace(trimmed, m[1] + ' min read');
    }
    if ((m = trimmed.match(/^(\d+)\s+mnt$/i))) {
      return raw.replace(trimmed, m[1] + ' min');
    }
    if ((m = trimmed.match(/^Keluar\s+dari\s+([^\n]{1,160})$/i))) {
      return raw.replace(trimmed, 'Sign out of ' + m[1]);
    }
    if ((m = trimmed.match(/^Kirim\s+Ulang\s*\((\d+)s\)$/i))) {
      return raw.replace(trimmed, 'Resend (' + m[1] + 's)');
    }
    if ((m = trimmed.match(/^Dikunci\s*\((.+)\)$/i))) {
      return raw.replace(trimmed, 'Locked (' + m[1] + ')');
    }
    return null;
  }

  function translateElementAttrs(el) {
    if (shouldSkipElement(el)) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var attr = ATTRS[i];
      if (!el.hasAttribute(attr)) continue;
      var val = el.getAttribute(attr);
      var tr = translateTextValue(val);
      if (tr !== null && tr !== val) el.setAttribute(attr, tr);
    }
  }

  function translateSubtree(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      if (root.parentElement && !shouldSkipElement(root.parentElement)) {
        var next = translateTextValue(root.nodeValue);
        if (next !== null) root.nodeValue = next;
      }
      return;
    }
    if (root.nodeType !== 1 || shouldSkipElement(root)) return;
    translateElementAttrs(root);
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === 1) {
        translateElementAttrs(node);
      } else if (node.nodeType === 3 && node.parentElement && !shouldSkipElement(node.parentElement)) {
        var replaced = translateTextValue(node.nodeValue);
        if (replaced !== null) node.nodeValue = replaced;
      }
    }
  }

  function boot() {
    if (document.title) {
      document.title = document.title
        .replace(/Detail Course/g, 'Course Detail')
        .replace(/Course Saya/g, 'My Courses')
        .replace(/Katalog Course/g, 'Course Catalog')
        .replace(/Pengaturan/g, 'Settings')
        .replace(/Notifikasi/g, 'Notifications')
        .replace(/Riwayat/g, 'History')
        .replace(/Nilai/g, 'Grades')
        .replace(/Profil/g, 'Profile')
        .replace(/Pusat Bantuan/g, 'Help Center')
        .replace(/Konfirmasi Keluar/g, 'Sign Out Confirmation')
        .replace(/Verifikasi Dua Langkah/g, 'Two-Factor Verification');
    }
    translateSubtree(document.body);

    var queued = false;
    var pendingNodes = [];
    var observer = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          pendingNodes.push(added[j]);
        }
      }
      if (!queued && pendingNodes.length) {
        queued = true;
        requestAnimationFrame(function () {
          observer.disconnect();
          var batch = pendingNodes;
          pendingNodes = [];
          queued = false;
          for (var k = 0; k < batch.length; k++) translateSubtree(batch[k]);
          observer.observe(document.body, { childList: true, subtree: true });
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // Expose helper for JS callers (Laravel-style __()).
  window.__ = function (key, replace) {
    var out = lookup.has(key) ? lookup.get(key) : key;
    if (replace && typeof replace === 'object') {
      Object.keys(replace).forEach(function (k) {
        out = out.replace(':' + k, String(replace[k]));
      });
    }
    return out;
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();

