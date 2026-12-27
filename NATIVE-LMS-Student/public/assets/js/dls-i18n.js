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
    if (!el || el.nodeType !== 1) return true;
    if (el.classList && el.classList.contains('material-symbols-outlined')) return true;
    if (el.closest && el.closest('[data-no-i18n="true"], [contenteditable="true"], .tox-tinymce')) return true;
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

  function translateTextValue(raw) {
    if (!raw) return null;
    var trimmed = raw.trim();
    if (!trimmed || trimmed.length > 500) return null;
    var direct = dictLookup(trimmed);
    if (direct !== null) {
      return raw.replace(trimmed, direct);
    }
    // Common dynamic Indonesian patterns (fast regex fallback).
    var m;
    if ((m = trimmed.match(/^Halo,\s?([^\n]{1,120})$/i))) {
      return raw.replace(trimmed, 'Hello, ' + m[1].trim());
    }
    if ((m = trimmed.match(/^(\d+)\s*\/\s*hal$/i))) {
      return raw.replace(trimmed, m[1] + ' / page');
    }
    if ((m = trimmed.match(/^(\d+)\s+Dokumen$/i))) {
      return raw.replace(trimmed, m[1] + (Number(m[1]) === 1 ? ' Document' : ' Documents'));
    }
    if ((m = trimmed.match(/^(\d+)\/(\d+)\s+modul\s+selesai$/i))) {
      return raw.replace(trimmed, m[1] + '/' + m[2] + ' modules completed');
    }
    if ((m = trimmed.match(/^(\d+)\/(\d+)\s+modul\s*·\s*(\d+%)$/i))) {
      return raw.replace(trimmed, m[1] + '/' + m[2] + ' modules · ' + m[3]);
    }
    if ((m = trimmed.match(/^(Today:|Hari Ini:)\s*(\d+)\s+(Course Aktif|Active Courses)\s*·\s*(\d+\/\d+)\s+modul\s+selesai\.?$/i))) {
      return raw.replace(trimmed, 'Today: ' + m[2] + ' Active Courses · ' + m[4] + ' modules completed.');
    }
    if ((m = trimmed.match(/^(Wajib|Pilihan)\s*·\s*(\d+\/\d+)\s+modul\s+selesai$/i))) {
      return raw.replace(trimmed, (m[1].toLowerCase() === 'wajib' ? 'Mandatory' : 'Optional') + ' · ' + m[2] + ' modules completed');
    }
    if ((m = trimmed.match(/^([A-Z0-9-]+)\s*·\s*(Wajib|Pilihan)$/i))) {
      return raw.replace(trimmed, m[1] + ' · ' + (m[2].toLowerCase() === 'wajib' ? 'Mandatory' : 'Optional'));
    }
    if ((m = trimmed.match(/^KKM\s+(\d+)$/i))) {
      return raw.replace(trimmed, 'Pass ' + m[1]);
    }
    if ((m = trimmed.match(/^(\d{1,2})\s+(Mei|Agu|Okt|Des)\s+(\d{4})(.*)$/i))) {
      var monMap = { mei: 'May', agu: 'Aug', okt: 'Oct', des: 'Dec' };
      return raw.replace(trimmed, m[1] + ' ' + (monMap[m[2].toLowerCase()] || m[2]) + ' ' + m[3] + m[4]);
    }
    if ((m = trimmed.match(/^(Mei|Agu|Okt|Des)\s+(\d{4})$/i))) {
      var monMap2 = { mei: 'May', agu: 'Aug', okt: 'Oct', des: 'Dec' };
      return raw.replace(trimmed, (monMap2[m[1].toLowerCase()] || m[1]) + ' ' + m[2]);
    }
    if ((m = trimmed.match(/^KKM:\s?(\d+)\s?·\s?Dikirim:\s?([^·\n]{1,80}) · Dipublikasi:\s?([^\n]{1,80})$/i))) {
      var fmtEnDate = function (s) {
        return s.replace(/\bMei\b/g, 'May').replace(/\bAgu\b/g, 'Aug').replace(/\bOkt\b/g, 'Oct').replace(/\bDes\b/g, 'Dec');
      };
      return raw.replace(trimmed, 'Pass: ' + m[1] + ' · Submitted: ' + fmtEnDate(m[2].trim()) + ' · Released: ' + fmtEnDate(m[3].trim()));
    }
    if ((m = trimmed.match(/^KKM:\s*(\d+)$/i))) {
      return raw.replace(trimmed, 'Pass: ' + m[1]);
    }
    if ((m = trimmed.match(/^Menampilkan\s+(\S{1,40})\s+dari\s+(\d{1,12})\s+(data|sesi|course|notifikasi|pengguna)$/i))) {
      var unitMap = { data: 'entries', sesi: 'sessions', course: 'courses', notifikasi: 'notifications', pengguna: 'users' };
      return raw.replace(trimmed, 'Showing ' + m[1] + ' of ' + m[2] + ' ' + (unitMap[m[3].toLowerCase()] || m[3]));
    }
    if ((m = trimmed.match(/^Menampilkan\s+(\d+)\s+course\s+tersedia$/i))) {
      return raw.replace(trimmed, 'Showing ' + m[1] + ' available courses');
    }
    if ((m = trimmed.match(/^Menampilkan\s+(\d+)\s+course\s+yang\s+Anda\s+ikuti$/i))) {
      return raw.replace(trimmed, 'Showing ' + m[1] + ' courses you are enrolled in');
    }
    if ((m = trimmed.match(/^Pilih\s+course\s+tambahan\s+untuk\s+memperluas\s+keterampilanmu\s*\((\d+)\s+tersedia\)\.?$/i))) {
      return raw.replace(trimmed, 'Choose elective courses to expand your skills (' + m[1] + ' available).');
    }
    if ((m = trimmed.match(/^Fokus\s+selesaikan\s+course\s+wajib\s+dan\s+pilihan\s+yang\s+sedang\s+berjalan\s*\((\d+)\s+aktif\)\.?$/i))) {
      return raw.replace(trimmed, 'Focus on completing your ongoing mandatory and elective courses (' + m[1] + ' active).');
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
    if ((m = trimmed.match(/^(\d+)\s+Modul$/i))) {
      return raw.replace(trimmed, m[1] + ' Modules');
    }
    if ((m = trimmed.match(/^(\d+)\s+Course$/i))) {
      return raw.replace(trimmed, m[1] + (Number(m[1]) === 1 ? ' Course' : ' Courses'));
    }
    if ((m = trimmed.match(/^(\d+)\s+course\s+yang\s+Anda\s+ikuti$/i))) {
      return raw.replace(trimmed, m[1] + ' courses you are enrolled in');
    }
    if ((m = trimmed.match(/^\+(\d+)\s+course\s+lainnya$/i))) {
      return raw.replace(trimmed, '+' + m[1] + ' more courses');
    }
    if ((m = trimmed.match(/^(\d+)\/(\d+)\s+modul$/i))) {
      return raw.replace(trimmed, m[1] + '/' + m[2] + ' modules');
    }
    if ((m = trimmed.match(/^(\d+)\/(\d+)\s+materi$/i))) {
      return raw.replace(trimmed, m[1] + '/' + m[2] + ' lessons');
    }
    if ((m = trimmed.match(/^Materi\s*\((\d+)\/(\d+)\)$/i))) {
      return raw.replace(trimmed, 'Lessons (' + m[1] + '/' + m[2] + ')');
    }
    if ((m = trimmed.match(/^(\d+)\s+sesi$/i))) {
      return raw.replace(trimmed, m[1] + ' sessions');
    }
    if ((m = trimmed.match(/^Sesi\s+(\d+)$/i))) {
      return raw.replace(trimmed, 'Session ' + m[1]);
    }
    if ((m = trimmed.match(/^Sesi\s+(\d+) · ([^\n]{1,160})$/i))) {
      return raw.replace(trimmed, 'Session ' + m[1] + ' · ' + m[2]);
    }
    if ((m = trimmed.match(/^(\d+)\s+Soal\s*·\s*KKM\s*(\d+)$/i))) {
      return raw.replace(trimmed, m[1] + ' Questions · Pass ' + m[2]);
    }
    if ((m = trimmed.match(/^(?:·|&middot;)?\s*(\d+\/\d+)\s+modul\s+selesai\.?$/i))) {
      return raw.replace(trimmed, (trimmed.startsWith('·') ? '· ' : '') + m[1] + ' modules completed.');
    }
    if ((m = trimmed.match(/^(\d+)\s+Soal · ([^\n]{1,160})$/i))) {
      var ptStatus = m[2]
        .replace(/\bKKM\s+(\d+)/gi, 'Pass $1')
        .replace(/Menunggu Penilaian/i, 'Pending Grading')
        .replace(/Nilai:\s*/i, 'Score: ')
        .replace(/Belum Dikerjakan/i, 'Not Attempted')
        .replace(/Lulus/i, 'Passed');
      return raw.replace(trimmed, m[1] + ' Questions · ' + ptStatus);
    }
    if ((m = trimmed.match(/^(\d+)\s+Soal/i))) {
      return raw.replace(trimmed, trimmed.replace(/Soal/i, 'Questions'));
    }
    if ((m = trimmed.match(/^(\d+)\s+baru$/i))) {
      return raw.replace(trimmed, m[1] + ' new');
    }
    if ((m = trimmed.match(/^(\d+)\s+tersedia$/i))) {
      return raw.replace(trimmed, m[1] + ' available');
    }
    if ((m = trimmed.match(/^(\d+)\s+aktif$/i))) {
      return raw.replace(trimmed, m[1] + ' active');
    }
    if ((m = trimmed.match(/^(\d+)\s+percobaan\s+tersisa$/i))) {
      return raw.replace(trimmed, m[1] + ' attempts left');
    }
    if ((m = trimmed.match(/^Percobaan\s+(\d+)$/i))) {
      return raw.replace(trimmed, 'Attempt ' + m[1]);
    }
    if ((m = trimmed.match(/^Terlalu\s+banyak\s+percobaan\s+gagal\s*\(Level\s+(\d+)\)\.\s*Coba\s+lagi\s+dalam$/i))) {
      return raw.replace(trimmed, 'Too many failed attempts (Level ' + m[1] + '). Try again in');
    }
    if ((m = trimmed.match(/^Post\s+Test:\s{0,4}([^\n]{1,160})$/i))) {
      return raw.replace(trimmed, 'Post Test: ' + m[1].replace(/Terkunci/i, 'Locked').replace(/Selesai/i, 'Completed').replace(/Siap/i, 'Ready'));
    }
    if ((m = trimmed.match(/^Progres\s+saat\s+ini:\s*(\d+%?)$/i))) {
      return raw.replace(trimmed, 'Current progress: ' + m[1]);
    }
    if ((m = trimmed.match(/^Progres\s+tercapai:\s*(\d+%?)$/i))) {
      return raw.replace(trimmed, 'Achieved progress: ' + m[1]);
    }
    if ((m = trimmed.match(/^Progres\s+saat\s+ini\s+(\d+%)\s*·\s*(\d+)\s+Modul$/i))) {
      return raw.replace(trimmed, 'Current progress ' + m[1] + ' · ' + m[2] + ' Modules');
    }
    if ((m = trimmed.match(/^Lulus\s+Post\s+Test\s*\(Min\.\s*(Nilai|Skor)\s*(\d+)\)$/i))) {
      return raw.replace(trimmed, 'Pass Post Test (Min. Score ' + m[2] + ')');
    }
    if ((m = trimmed.match(/^Evaluasi\s+Course\s*\(Min\.\s*(Nilai|Skor)\s*(\d+)\)$/i))) {
      return raw.replace(trimmed, 'Course Evaluation (Min. Score ' + m[2] + ')');
    }
    if ((m = trimmed.match(/^·\s*Menunggu\s+Penilaian$/i))) {
      return raw.replace(trimmed, '· Pending Grading');
    }
    if ((m = trimmed.match(/^·\s?Nilai: ([^\n]{1,80})$/i))) {
      return raw.replace(trimmed, '· Score: ' + m[1]);
    }
    if ((m = trimmed.match(/^Nilai:\s{0,4}([^\n]{1,160})$/i))) {
      return raw.replace(trimmed, 'Score: ' + m[1]);
    }
    if ((m = trimmed.match(/^Skor Anda: ([^\n]{1,80})$/i))) {
      return raw.replace(trimmed, 'Your Score: ' + m[1]);
    }
    if ((m = trimmed.match(/^([^\n·]{1,120})\s*·\s*Akses\s+Course$/i))) {
      return raw.replace(trimmed, m[1] + ' · Course Access');
    }
    if ((m = trimmed.match(/^Buka\s+course\s+([^\n]{1,160})$/i))) {
      return raw.replace(trimmed, 'Open course ' + m[1]);
    }
    if ((m = trimmed.match(/^Jadwal pada ([^\n]{1,120})$/i))) {
      return raw.replace(trimmed, 'Schedule on ' + m[1]);
    }
    if ((m = trimmed.match(/^Detail progres: ([^\n]{1,160})$/i))) {
      return raw.replace(trimmed, 'Progress detail: ' + m[1]);
    }
    if ((m = trimmed.match(/^(\d+)\s+Diskusi$/i))) {
      return raw.replace(trimmed, m[1] + (Number(m[1]) === 1 ? ' Discussion' : ' Discussions'));
    }
    if ((m = trimmed.match(/^(\d+)\s+Balasan$/i))) {
      return raw.replace(trimmed, m[1] + (Number(m[1]) === 1 ? ' Reply' : ' Replies'));
    }
    if ((m = trimmed.match(/^Balasan\s*\((\d+)\)$/i))) {
      return raw.replace(trimmed, 'Replies (' + m[1] + ')');
    }
    if ((m = trimmed.match(/^(\d+)\s+Suka$/i))) {
      return raw.replace(trimmed, m[1] + (Number(m[1]) === 1 ? ' Like' : ' Likes'));
    }
    if ((m = trimmed.match(/^Tulis Balasan sebagai ([^\n]{1,120})$/i))) {
      return raw.replace(trimmed, 'Write a Reply as ' + m[1]);
    }
    if ((m = trimmed.match(/^Notifikasi\s+baru\s*·\s*(\d+)$/i))) {
      return raw.replace(trimmed, 'New notifications · ' + m[1]);
    }
    if ((m = trimmed.match(/^Notifikasi,\s*(\d+)\s+belum\s+dibaca$/i))) {
      return raw.replace(trimmed, 'Notifications, ' + m[1] + ' unread');
    }
    if ((m = trimmed.match(/^(\d+)\s+notifikasi$/i))) {
      return raw.replace(trimmed, m[1] + (Number(m[1]) === 1 ? ' notification' : ' notifications'));
    }
    if ((m = trimmed.match(/^Dari ([^·\n]{1,120}) · ([^\n]{0,120})$/i))) {
      return raw.replace(trimmed, 'From ' + m[1].trim() + (m[2] ? ' · ' + m[2].trim() : ''));
    }
    if ((m = trimmed.match(/^Hapus notifikasi(?: ([^\n]{1,120}))?$/i))) {
      return raw.replace(trimmed, 'Delete notification' + (m[1] ? ' ' + m[1] : ''));
    }
    if ((m = trimmed.match(/^([^·\n]{1,160}) · (\d+)\s+disembunyikan\s+oleh\s+Preferensi$/i))) {
      var leftTr = translateTextValue(m[1].trim()) || m[1].trim();
      return raw.replace(trimmed, leftTr + ' · ' + m[2] + ' hidden by Preferences');
    }
    if ((m = trimmed.match(/^Menampilkan\s+(\d+)\s+sesi$/i))) {
      return raw.replace(trimmed, 'Showing ' + m[1] + ' sessions');
    }
    if ((m = trimmed.match(/^Tampilkan\s+Semua\s*\((\d+)\s+lainnya\)$/i))) {
      return raw.replace(trimmed, 'Show All (' + m[1] + ' more)');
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
    if ((m = trimmed.match(/^Pertanyaan\s+(\d+)$/i))) {
      return raw.replace(trimmed, 'Question ' + m[1]);
    }
    if ((m = trimmed.match(/^Gambar\s+soal\s+(\d+)$/i))) {
      return raw.replace(trimmed, 'Question image ' + m[1]);
    }
    if ((m = trimmed.match(/^Jawaban\s+essay\s+soal\s+(\S+)$/i))) {
      return raw.replace(trimmed, 'Essay answer for question ' + m[1]);
    }
    if ((m = trimmed.match(/^(\d+)%\s+selesai$/i))) {
      return raw.replace(trimmed, m[1] + '% completed');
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
    if ((m = trimmed.match(/^([^·\n]{1,160}) · Dikirim ([^\n]{1,80}) · KKM (\d+)$/i))) {
      return raw.replace(trimmed, m[1].trim() + ' · Submitted ' + m[2].trim() + ' · Pass ' + m[3]);
    }
    if ((m = trimmed.match(/^Masih\s+ada\s+(\d+)\s+soal\s+yang\s+belum\s+dijawab\s*\(nomor:\s?([^)\n]{1,80})\)\.\s+Sistem\s+mengarahkan\s+Anda\s+ke\s+Soal\s*#(\d+)\.?$/i))) {
      return raw.replace(trimmed, 'There are still ' + m[1] + ' unanswered questions (numbers: ' + m[2] + '). Redirecting you to Question #' + m[3] + '.');
    }
    if ((m = trimmed.match(/^Gagal\s+mengirim\s+pesan\s*\((\d+)\)\.?$/i))) {
      return raw.replace(trimmed, 'Failed to send message (' + m[1] + ').');
    }
    if ((m = trimmed.match(/^DENSO\s+Learning\s+Management\s+System\s*·\s*Kode\s+Status\s+HTTP\s+(\d+)$/i))) {
      return raw.replace(trimmed, 'DENSO Learning Management System · HTTP Status Code ' + m[1]);
    }
    return null;
  }

  function translateElementAttrs(el) {
    if (shouldSkipElementAttrs(el)) return;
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
        .replace(/Akses Course/g, 'Course Access')
        .replace(/Detail Riwayat/g, 'History Detail')
        .replace(/Riwayat Belajar/g, 'Learning History')
        .replace(/Forum Diskusi/g, 'Discussion Forum')
        .replace(/Diskusi Baru/g, 'New Discussion')
        .replace(/^Diskusi\b/g, 'Discussion')
        .replace(/Nilai Saya/g, 'My Grades')
        .replace(/Profil Saya/g, 'My Profile')
        .replace(/Pengaturan/g, 'Settings')
        .replace(/Notifikasi/g, 'Notifications')
        .replace(/\bRiwayat\b/g, 'History')
        .replace(/\bNilai\b/g, 'Grades')
        .replace(/\bProfil\b/g, 'Profile')
        .replace(/Pusat Bantuan/g, 'Help Center')
        .replace(/\bBantuan\b/g, 'Help')
        .replace(/Konfirmasi Keluar/g, 'Sign Out Confirmation')
        .replace(/Verifikasi Dua Langkah/g, 'Two-Factor Verification')
        .replace(/Portal Student/g, 'Student Portal');
    }
    translateSubtree(document.body);

    var queued = false;
    var pendingNodes = [];
    var observer = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var mut = mutations[i];
        if (mut.type === 'characterData' && mut.target) {
          pendingNodes.push(mut.target);
        }
        var added = mut.addedNodes;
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

