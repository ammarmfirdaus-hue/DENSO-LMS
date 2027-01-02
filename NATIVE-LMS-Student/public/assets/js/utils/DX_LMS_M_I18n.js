(function () {
  'use strict';

  var cfg = window.DLS_I18N;
  if (cfg?.locale !== 'en' || !cfg.dict) return;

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
    var pm = trimmed.match(/^([^:.?!…]{1,420})([:.?!…]{1,5})$/);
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

  var SKIP_TEXT_TAGS = {
    SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1,
    NOSCRIPT: 1, SVG: 1, MATH: 1
  };
  var SKIP_ATTR_TAGS = {
    SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1,
    NOSCRIPT: 1, SVG: 1, MATH: 1
  };
  var ATTRS = ['placeholder', 'title', 'aria-label'];

  function isSkippedContext(el) {
    if (el?.nodeType !== 1) return true;
    if (el.classList?.contains('material-symbols-outlined')) return true;
    if (el.closest?.('[data-no-i18n="true"], [contenteditable="true"], .tox-tinymce')) return true;
    return false;
  }

  function shouldSkipElement(el) {
    if (isSkippedContext(el)) return true;
    return !!SKIP_TEXT_TAGS[el.tagName];
  }

  function shouldSkipElementAttrs(el) {
    if (isSkippedContext(el)) return true;
    return !!SKIP_ATTR_TAGS[el.tagName];
  }

  var DOT_SEP = ' · ';
  var MONTH_EN = { mei: 'May', agu: 'Aug', okt: 'Oct', des: 'Dec' };
  var UNIT_EN = { data: 'entries', sesi: 'sessions', course: 'courses', kursus: 'courses', notifikasi: 'notifications', pengguna: 'users' };

  function fmtEnDate(s) {
    return s.replace(/\bMei\b/g, 'May').replace(/\bAgu\b/g, 'Aug').replace(/\bOkt\b/g, 'Oct').replace(/\bDes\b/g, 'Dec');
  }

  function pluralWord(n, singular, plural) {
    return Number(n) === 1 ? singular : plural;
  }

  function roleCategoryEn(word) {
    return word.toLowerCase() === 'wajib' ? 'Mandatory' : 'Optional';
  }

  function translatePostTestDetail(detail) {
    return detail
      .replace(/\bKKM\s+(\d+)/gi, 'Pass $1')
      .replace(/Menunggu Penilaian/i, 'Pending Grading')
      .replace(/Nilai:\s*/i, 'Score: ')
      .replace(/Belum Dikerjakan/i, 'Not Attempted')
      .replace(/Lulus/i, 'Passed');
  }

  // Ordered dynamic Indonesian pattern rules: [regex, formatter(match, trimmed)].
  var DYNAMIC_TEXT_RULES = [
    [/^Halo,\s?([^\n]{1,120})$/i, function (m) { return 'Hello, ' + m[1].trim(); }],
    [/^(\d+)\s*\/\s*hal$/i, function (m) { return m[1] + ' / page'; }],
    [/^(\d+)\s+Dokumen$/i, function (m) { return m[1] + pluralWord(m[1], ' Document', ' Documents'); }],
    [/^(\d+)\/(\d+)\s+modul\s+selesai$/i, function (m) { return m[1] + '/' + m[2] + ' modules completed'; }],
    [/^(\d+)\/(\d+)\s+modul\s*·\s*(\d+%)$/i, function (m) { return m[1] + '/' + m[2] + ' modules' + DOT_SEP + m[3]; }],
    [/^(Today:|Hari Ini:)\s*(\d+)\s+((?:Course|Kursus) Aktif|Active Courses)\s*·\s*(\d+\/\d+)\s+modul\s+selesai\.?$/i, function (m) {
      return 'Today: ' + m[2] + ' Active Courses' + DOT_SEP + m[4] + ' modules completed.';
    }],
    [/^(Wajib|Pilihan)\s*·\s*(\d+\/\d+)\s+modul\s+selesai$/i, function (m) {
      return roleCategoryEn(m[1]) + DOT_SEP + m[2] + ' modules completed';
    }],
    [/^([A-Z0-9-]+)\s*·\s*(Wajib|Pilihan)$/i, function (m) {
      return m[1] + DOT_SEP + roleCategoryEn(m[2]);
    }],
    [/^KKM\s+(\d+)$/i, function (m) { return 'Pass ' + m[1]; }],
    [/^(\d{1,2})\s+(Mei|Agu|Okt|Des)\s+(\d{4})(.*)$/i, function (m) {
      return m[1] + ' ' + (MONTH_EN[m[2].toLowerCase()] || m[2]) + ' ' + m[3] + m[4];
    }],
    [/^(Mei|Agu|Okt|Des)\s+(\d{4})$/i, function (m) {
      return (MONTH_EN[m[1].toLowerCase()] || m[1]) + ' ' + m[2];
    }],
    [/^KKM:\s?(\d+)\s?·\s?Dikirim:\s?([^·\n]{1,80}) · Dipublikasi:\s?([^\n]{1,80})$/i, function (m) {
      return 'Pass: ' + m[1] + ' · Submitted: ' + fmtEnDate(m[2].trim()) + ' · Released: ' + fmtEnDate(m[3].trim());
    }],
    [/^KKM:\s*(\d+)$/i, function (m) { return 'Pass: ' + m[1]; }],
    [/^Menampilkan\s+(\S{1,40})\s+dari\s+(\d{1,12})\s+(data|sesi|course|kursus|notifikasi|pengguna)$/i, function (m) {
      return 'Showing ' + m[1] + ' of ' + m[2] + ' ' + (UNIT_EN[m[3].toLowerCase()] || m[3]);
    }],
    [/^Menampilkan\s+(\d+)\s+(?:course|kursus)\s+tersedia$/i, function (m) { return 'Showing ' + m[1] + ' available courses'; }],
    [/^Menampilkan\s+(\d+)\s+(?:course|kursus)\s+yang\s+Anda\s+ikuti$/i, function (m) {
      return 'Showing ' + m[1] + ' courses you are enrolled in';
    }],
    [/^Pilih\s+(?:course|kursus)\s+tambahan\s+untuk\s+memperluas\s+keterampilanmu\s*\((\d+)\s+tersedia\)\.?$/i, function (m) {
      return 'Choose elective courses to expand your skills (' + m[1] + ' available).';
    }],
    [/^Fokus\s+selesaikan\s+(?:course|kursus)\s+wajib\s+dan\s+pilihan\s+yang\s+sedang\s+berjalan\s*\((\d+)\s+aktif\)\.?$/i, function (m) {
      return 'Focus on completing your ongoing mandatory and elective courses (' + m[1] + ' active).';
    }],
    [/^(\d+)\s+dari\s+(\d+)\s+modul\s+selesai$/i, function (m) { return m[1] + ' of ' + m[2] + ' modules completed'; }],
    [/^(\d+)\s+dari\s+(\d+)\s+materi\s+selesai$/i, function (m) { return m[1] + ' of ' + m[2] + ' lessons completed'; }],
    [/^(\d+)\s+(?:Course|Kursus)\s+Aktif$/i, function (m) { return m[1] + ' Active Courses'; }],
    [/^(\d+)\s+modul\s+tersedia$/i, function (m) { return m[1] + ' modules available'; }],
    [/^(\d+)\s+Modul$/i, function (m) { return m[1] + ' Modules'; }],
    [/^(\d+)\s+(?:Course|Kursus)$/i, function (m) { return m[1] + pluralWord(m[1], ' Course', ' Courses'); }],
    [/^(\d+)\s+(?:course|kursus)\s+yang\s+Anda\s+ikuti$/i, function (m) { return m[1] + ' courses you are enrolled in'; }],
    [/^\+(\d+)\s+(?:course|kursus)\s+lainnya$/i, function (m) { return '+' + m[1] + ' more courses'; }],
    [/^(\d+)\/(\d+)\s+modul$/i, function (m) { return m[1] + '/' + m[2] + ' modules'; }],
    [/^(\d+)\/(\d+)\s+materi$/i, function (m) { return m[1] + '/' + m[2] + ' lessons'; }],
    [/^Materi\s*\((\d+)\/(\d+)\)$/i, function (m) { return 'Lessons (' + m[1] + '/' + m[2] + ')'; }],
    [/^(\d+)\s+sesi$/i, function (m) { return m[1] + ' sessions'; }],
    [/^Sesi\s+(\d+)$/i, function (m) { return 'Session ' + m[1]; }],
    [/^Sesi\s+(\d+) · ([^\n]{1,160})$/i, function (m) { return 'Session ' + m[1] + DOT_SEP + m[2]; }],
    [/^(\d+)\s+Soal\s*·\s*KKM\s*(\d+)$/i, function (m) { return m[1] + ' Questions · Pass ' + m[2]; }],
    [/^(?:·|&middot;)?\s*(\d+\/\d+)\s+modul\s+selesai\.?$/i, function (m, trimmed) {
      return (trimmed.startsWith('·') ? '· ' : '') + m[1] + ' modules completed.';
    }],
    [/^(\d+)\s+Soal · ([^\n]{1,160})$/i, function (m) {
      return m[1] + ' Questions' + DOT_SEP + translatePostTestDetail(m[2]);
    }],
    [/^(\d+)\s+Soal/i, function (_m, trimmed) { return trimmed.replace(/Soal/i, 'Questions'); }],
    [/^(\d+)\s+baru$/i, function (m) { return m[1] + ' new'; }],
    [/^(\d+)\s+tersedia$/i, function (m) { return m[1] + ' available'; }],
    [/^(\d+)\s+aktif$/i, function (m) { return m[1] + ' active'; }],
    [/^(\d+)\s+percobaan\s+tersisa$/i, function (m) { return m[1] + ' attempts left'; }],
    [/^Percobaan\s+(\d+)$/i, function (m) { return 'Attempt ' + m[1]; }],
    [/^Terlalu\s+banyak\s+percobaan\s+gagal\s*\(Level\s+(\d+)\)\.\s*Coba\s+lagi\s+dalam$/i, function (m) {
      return 'Too many failed attempts (Level ' + m[1] + '). Try again in';
    }],
    [/^Post\s+Test:\s{0,4}([^\n]{1,160})$/i, function (m) {
      return 'Post Test: ' + m[1].replace(/Terkunci/i, 'Locked').replace(/Selesai/i, 'Completed').replace(/Siap/i, 'Ready');
    }],
    [/^Progres\s+saat\s+ini:\s*(\d+%?)$/i, function (m) { return 'Current progress: ' + m[1]; }],
    [/^Progres\s+tercapai:\s*(\d+%?)$/i, function (m) { return 'Achieved progress: ' + m[1]; }],
    [/^Progres\s+saat\s+ini\s+(\d+%)\s*·\s*(\d+)\s+Modul$/i, function (m) {
      return 'Current progress ' + m[1] + DOT_SEP + m[2] + ' Modules';
    }],
    [/^Lulus\s+Post\s+Test\s*\(Min\.\s*(Nilai|Skor)\s*(\d+)\)$/i, function (m) {
      return 'Pass Post Test (Min. Score ' + m[2] + ')';
    }],
    [/^Evaluasi\s+(?:Course|Kursus)\s*\(Min\.\s*(Nilai|Skor)\s*(\d+)\)$/i, function (m) {
      return 'Course Evaluation (Min. Score ' + m[2] + ')';
    }],
    [/^·\s*Menunggu\s+Penilaian$/i, function () { return '· Pending Grading'; }],
    [/^·\s?Nilai: ([^\n]{1,80})$/i, function (m) { return '· Score: ' + m[1]; }],
    [/^Nilai:\s{0,4}([^\n]{1,160})$/i, function (m) { return 'Score: ' + m[1]; }],
    [/^Skor Anda: ([^\n]{1,80})$/i, function (m) { return 'Your Score: ' + m[1]; }],
    [/^([^\n·]{1,120})\s*·\s*Akses\s+(?:Course|Kursus)$/i, function (m) { return m[1].trim() + ' · Course Access'; }],
    [/^Buka\s+(?:course|kursus)\s+([^\n]{1,160})$/i, function (m) { return 'Open course ' + m[1]; }],
    [/^Jadwal pada ([^\n]{1,120})$/i, function (m) { return 'Schedule on ' + m[1]; }],
    [/^Detail progres: ([^\n]{1,160})$/i, function (m) { return 'Progress detail: ' + m[1]; }],
    [/^(\d+)\s+Diskusi$/i, function (m) { return m[1] + pluralWord(m[1], ' Discussion', ' Discussions'); }],
    [/^(\d+)\s+Balasan$/i, function (m) { return m[1] + pluralWord(m[1], ' Reply', ' Replies'); }],
    [/^Balasan\s*\((\d+)\)$/i, function (m) { return 'Replies (' + m[1] + ')'; }],
    [/^(\d+)\s+Suka$/i, function (m) { return m[1] + pluralWord(m[1], ' Like', ' Likes'); }],
    [/^Tulis Balasan sebagai ([^\n]{1,120})$/i, function (m) { return 'Write a Reply as ' + m[1]; }],
    [/^Notifikasi\s+baru\s*·\s*(\d+)$/i, function (m) { return 'New notifications' + DOT_SEP + m[1]; }],
    [/^Notifikasi,\s*(\d+)\s+belum\s+dibaca$/i, function (m) { return 'Notifications, ' + m[1] + ' unread'; }],
    [/^(\d+)\s+notifikasi$/i, function (m) { return m[1] + pluralWord(m[1], ' notification', ' notifications'); }],
    [/^Dari ([^·\n]{1,120}) · ([^\n]{0,120})$/i, function (m) {
      return 'From ' + m[1].trim() + (m[2] ? DOT_SEP + m[2].trim() : '');
    }],
    [/^Hapus notifikasi(?: ([^\n]{1,120}))?$/i, function (m) {
      return 'Delete notification' + (m[1] ? ' ' + m[1] : '');
    }],
    [/^([^·\n]{1,160}) · (\d+)\s+disembunyikan\s+oleh\s+Preferensi$/i, function (m) {
      var leftTr = translateTextValue(m[1].trim()) || m[1].trim();
      return leftTr + DOT_SEP + m[2] + ' hidden by Preferences';
    }],
    [/^Menampilkan\s+(\d+)\s+sesi$/i, function (m) { return 'Showing ' + m[1] + ' sessions'; }],
    [/^Tampilkan\s+Semua\s*\((\d+)\s+lainnya\)$/i, function (m) { return 'Show All (' + m[1] + ' more)'; }],
    [/^Tampilkan\s+Semua\s*\((\d+)\)$/i, function (m) { return 'Show All (' + m[1] + ')'; }],
    [/^Halaman\s+(\d+)\s+dari\s+(\d+)$/i, function (m) { return 'Page ' + m[1] + ' of ' + m[2]; }],
    [/^Soal\s+(\d+)\s+dari\s+(\d+)$/i, function (m) { return 'Question ' + m[1] + ' of ' + m[2]; }],
    [/^Pertanyaan\s+(\d+)$/i, function (m) { return 'Question ' + m[1]; }],
    [/^Gambar\s+soal\s+(\d+)$/i, function (m) { return 'Question image ' + m[1]; }],
    [/^Jawaban\s+essay\s+soal\s+(\S+)$/i, function (m) { return 'Essay answer for question ' + m[1]; }],
    [/^(\d+)%\s+selesai$/i, function (m) { return m[1] + '% completed'; }],
    [/^(\d+)\s+menit\s+baca$/i, function (m) { return m[1] + ' min read'; }],
    [/^(\d+)\s+menit\s+tonton$/i, function (m) { return m[1] + ' min watch'; }],
    [/^(\d+)\s+mnt$/i, function (m) { return m[1] + ' min'; }],
    [/^Keluar\s+dari\s+([^\n]{1,160})$/i, function (m) { return 'Sign out of ' + m[1]; }],
    [/^Kirim\s+Ulang\s*\((\d+)s\)$/i, function (m) { return 'Resend (' + m[1] + 's)'; }],
    [/^Dikunci\s*\((.+)\)$/i, function (m) { return 'Locked (' + m[1] + ')'; }],
    [/^([^·\n]{1,160}) · Dikirim ([^\n]{1,80}) · KKM (\d+)$/i, function (m) {
      return m[1].trim() + ' · Submitted ' + fmtEnDate(m[2].trim()) + ' · Pass ' + m[3];
    }],
    [/^Masih\s+ada\s+(\d+)\s+soal\s+yang\s+belum\s+dijawab\s*\(nomor:\s?([^)\n]{1,80})\)\.\s+Sistem\s+mengarahkan\s+Anda\s+ke\s+Soal\s*#(\d+)\.?$/i, function (m) {
      return 'There are still ' + m[1] + ' unanswered questions (numbers: ' + m[2] + '). Redirecting you to Question #' + m[3] + '.';
    }],
    [/^Gagal\s+mengirim\s+pesan\s*\((\d+)\)\.?$/i, function (m) { return 'Failed to send message (' + m[1] + ').'; }],
    [/^DENSO\s+Learning\s+Management\s+System\s*·\s*Kode\s+Status\s+HTTP\s+(\d+)$/i, function (m) {
      return 'DENSO Learning Management System · HTTP Status Code ' + m[1];
    }]
  ];

  function translateTextValue(raw) {
    if (!raw) return null;
    var trimmed = raw.trim();
    if (!trimmed || trimmed.length > 500) return null;
    var direct = dictLookup(trimmed);
    if (direct !== null) {
      return raw.replace(trimmed, direct);
    }
    // Common dynamic Indonesian patterns (fast regex fallback).
    for (var rule of DYNAMIC_TEXT_RULES) {
      var m = rule[0].exec(trimmed);
      if (m) return raw.replace(trimmed, rule[1](m, trimmed));
    }
    return null;
  }

  function translateElementAttrs(el) {
    if (shouldSkipElementAttrs(el)) return;
    for (var attr of ATTRS) {
      if (!el.hasAttribute(attr)) continue;
      var val = el.getAttribute(attr);
      var tr = translateTextValue(val);
      if (tr !== null && tr !== val) el.setAttribute(attr, tr);
    }
  }

  function translateTextNode(node) {
    if (!node.parentElement || shouldSkipElement(node.parentElement)) return;
    var next = translateTextValue(node.nodeValue);
    if (next !== null) node.nodeValue = next;
  }

  function translateSubtree(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      translateTextNode(root);
      return;
    }
    if (root.nodeType !== 1 || shouldSkipElement(root)) return;
    translateElementAttrs(root);
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    var node = walker.nextNode();
    while (node) {
      if (node.nodeType === 1) {
        translateElementAttrs(node);
      } else {
        translateTextNode(node);
      }
      node = walker.nextNode();
    }
  }

  function boot() {
    if (document.title) {
      document.title = document.title
        .replaceAll('Detail Kursus', 'Course Detail')
        .replaceAll('Detail Course', 'Course Detail')
        .replaceAll('Kursus Saya', 'My Courses')
        .replaceAll('Course Saya', 'My Courses')
        .replaceAll('Katalog Kursus', 'Course Catalog')
        .replaceAll('Katalog Course', 'Course Catalog')
        .replaceAll('Akses Kursus', 'Course Access')
        .replaceAll('Akses Course', 'Course Access')
        .replaceAll('Beranda', 'Home')
        .replaceAll('Detail Riwayat', 'History Detail')
        .replaceAll('Riwayat Belajar', 'Learning History')
        .replaceAll('Forum Diskusi', 'Discussion Forum')
        .replaceAll('Diskusi Baru', 'New Discussion')
        .replace(/^Diskusi\b/g, 'Discussion')
        .replaceAll('Nilai Saya', 'My Grades')
        .replaceAll('Profil Saya', 'My Profile')
        .replaceAll('Pengaturan', 'Settings')
        .replaceAll('Notifikasi', 'Notifications')
        .replace(/\bRiwayat\b/g, 'History')
        .replace(/\bNilai\b/g, 'Grades')
        .replace(/\bProfil\b/g, 'Profile')
        .replaceAll('Pusat Bantuan', 'Help Center')
        .replace(/\bBantuan\b/g, 'Help')
        .replaceAll('Konfirmasi Keluar', 'Sign Out Confirmation')
        .replaceAll('Verifikasi Dua Langkah', 'Two-Factor Verification')
        .replaceAll('Portal Student', 'Student Portal');
    }
    translateSubtree(document.body);

    var queued = false;
    var pendingNodes = [];
    var observer = new MutationObserver(function (mutations) {
      for (var mut of mutations) {
        if (mut.type === 'characterData' && mut.target) {
          pendingNodes.push(mut.target);
        }
        var added = mut.addedNodes;
        for (var addedNode of added) {
          pendingNodes.push(addedNode);
        }
      }
      if (!queued && pendingNodes.length) {
        queued = true;
        requestAnimationFrame(function () {
          observer.disconnect();
          var batch = pendingNodes;
          pendingNodes = [];
          queued = false;
          for (var node of batch) translateSubtree(node);
          observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  // Expose helper for JS callers (Laravel-style __()).
  window.__ = function (key, replace) {
    var out = lookup.has(key) ? lookup.get(key) : (translateTextValue(key) || key);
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

