(function () {
    function initCourseDetail() {
        if (typeof window.dlsInitSessionList === 'function') {
            window.dlsInitSessionList({
                searchId: 'courseMaterialSearch',
                countId: 'courseSessionMatchCount',
                emptyId: 'courseSessionEmpty',
                resetId: 'courseSessionResetBtn',
                cardSelector: '.course-session-card'
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initCourseDetail);
    } else {
        initCourseDetail();
    }

    // Modal peringatan terpadu sebelum masuk ke evaluasi (Pretest, Quiz Modul, Post Test)
    document.addEventListener('click', function (e) {
        var link = e.target.closest('a[data-eval-start-link="true"]');
        if (!link) return;
        e.preventDefault();
        var targetUrl = link.getAttribute('href');
        if (!targetUrl) return;
        var evalType = link.getAttribute('data-eval-type') || 'Evaluasi';
        var parsedMax = Number.parseInt(link.getAttribute('data-max-warnings') || '3', 10);
        var maxWarnings = Number.isFinite(parsedMax) && parsedMax >= 0 ? parsedMax : 3;
        var ruleViolationLine = maxWarnings > 0
            ? '<li>Toleransi pelanggaran maksimal <strong>' + maxWarnings + ' kali peringatan</strong>. Pada pelanggaran ke-<strong>' + (maxWarnings + 1) + '</strong>, <strong>jawaban akan langsung dikirim (auto-submit) secara otomatis</strong>.</li>'
            : '<li>Tanpa toleransi peringatan (0×): setiap pelanggaran fokus atau aktivitas terlarang <strong>langsung mengirim jawaban (auto-submit) secara otomatis</strong>.</li>';
        if (window.Swal) {
            window.Swal.fire({
                icon: 'warning',
                title: 'Perhatian Sebelum Memulai ' + evalType,
                html: '<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
                    + '<p style="margin-bottom:8px;">Mohon perhatikan aturan pengawasan ketat sebelum memulai <strong>' + evalType + '</strong>:</p>'
                    + '<ul style="padding-left:18px;margin:0;list-style:disc;">'
                    + '<li>Evaluasi hanya dapat dikerjakan <strong>1 kali</strong> dan seluruh urutan soal diacak per peserta.</li>'
                    + '<li><strong>Dilarang berpindah tab, membuka jendela/aplikasi lain, split-screen, membuka tab evaluasi ganda, Developer Tools / Inspect, Print/Screenshot, maupun menyalin soal.</strong></li>'
                    + ruleViolationLine
                    + '<li>Seluruh pelanggaran dicatat langsung oleh server. Pastikan koneksi internet stabil sebelum memulai.</li>'
                    + '</ul></div>',
                showCancelButton: true,
                confirmButtonText: 'Ya, Saya Mengerti & Mulai ' + evalType,
                cancelButtonText: 'Batal',
                confirmButtonColor: '#d71920',
                cancelButtonColor: '#64748B',
                reverseButtons: true
            }).then(function (result) {
                if (result.isConfirmed) {
                    window.location.href = targetUrl;
                }
            });
        } else if (window.confirm('Perhatian: ' + evalType + ' hanya dapat dikerjakan 1 kali (batas peringatan pindah tab: ' + maxWarnings + 'x). Lanjutkan memulai?')) {
            window.location.href = targetUrl;
        }
    });
})();
