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

    // Unified warning modal shown before entering an assessment (Pretest, Module Quiz, Post Test).
    document.addEventListener('click', function (e) {
        var link = e.target.closest('a[data-eval-start-link="true"]');
        if (!link) return;
        e.preventDefault();
        var targetUrl = link.getAttribute('href');
        if (!targetUrl) return;
        var isEn = !!(window.DLS_I18N && window.DLS_I18N.locale === 'en');
        var evalType = link.getAttribute('data-eval-type') || (isEn ? 'Assessment' : 'Evaluasi');
        var parsedMax = Number.parseInt(link.getAttribute('data-max-warnings') || '3', 10);
        var maxWarnings = Number.isFinite(parsedMax) && parsedMax >= 0 ? parsedMax : 3;
        var ruleViolationLine = isEn
            ? (maxWarnings > 0
                ? '<li>Maximum violation tolerance is <strong>' + maxWarnings + ' warnings</strong>. On violation #<strong>' + (maxWarnings + 1) + '</strong>, <strong>your answers will be automatically submitted</strong>.</li>'
                : '<li>Zero warning tolerance (0×): any focus loss or prohibited action will <strong>automatically submit your answers immediately</strong>.</li>')
            : (maxWarnings > 0
                ? '<li>Toleransi pelanggaran maksimal <strong>' + maxWarnings + ' kali peringatan</strong>. Pada pelanggaran ke-<strong>' + (maxWarnings + 1) + '</strong>, <strong>jawaban akan langsung dikirim (auto-submit) secara otomatis</strong>.</li>'
                : '<li>Tanpa toleransi peringatan (0×): setiap pelanggaran fokus atau aktivitas terlarang <strong>langsung mengirim jawaban (auto-submit) secara otomatis</strong>.</li>');
        if (window.Swal) {
            window.Swal.fire({
                icon: 'warning',
                title: (isEn ? 'Notice Before Starting ' : 'Perhatian Sebelum Memulai ') + evalType,
                html: isEn
                    ? ('<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
                        + '<p style="margin-bottom:8px;">Please review the strict proctoring rules before starting <strong>' + evalType + '</strong>:</p>'
                        + '<ul style="padding-left:18px;margin:0;list-style:disc;">'
                        + '<li>This assessment can only be attempted <strong>once</strong> and question order is randomized per learner.</li>'
                        + '<li><strong>Do not switch tabs, open other windows/apps, use split-screen, open duplicate exam tabs, open Developer Tools / Inspect, print/screenshot, or copy questions.</strong></li>'
                        + ruleViolationLine
                        + '<li>All violations are logged directly on the server. Ensure your internet connection is stable before starting.</li>'
                        + '</ul></div>')
                    : ('<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
                        + '<p style="margin-bottom:8px;">Mohon perhatikan aturan pengawasan ketat sebelum memulai <strong>' + evalType + '</strong>:</p>'
                        + '<ul style="padding-left:18px;margin:0;list-style:disc;">'
                        + '<li>Evaluasi hanya dapat dikerjakan <strong>1 kali</strong> dan seluruh urutan soal diacak per peserta.</li>'
                        + '<li><strong>Dilarang berpindah tab, membuka jendela/aplikasi lain, split-screen, membuka tab evaluasi ganda, Developer Tools / Inspect, Print/Screenshot, maupun menyalin soal.</strong></li>'
                        + ruleViolationLine
                        + '<li>Seluruh pelanggaran dicatat langsung oleh server. Pastikan koneksi internet stabil sebelum memulai.</li>'
                        + '</ul></div>'),
                showCancelButton: true,
                confirmButtonText: (isEn ? 'Yes, I Understand & Start ' : 'Ya, Saya Mengerti & Mulai ') + evalType,
                cancelButtonText: isEn ? 'Cancel' : 'Batal',
                confirmButtonColor: '#d71920',
                cancelButtonColor: '#64748B',
                reverseButtons: true
            }).then(function (result) {
                if (result.isConfirmed) {
                    window.location.href = targetUrl;
                }
            });
        } else if (window.confirm(isEn
            ? ('Notice: ' + evalType + ' can only be taken once (tab-switch warning limit: ' + maxWarnings + 'x). Continue to start?')
            : ('Perhatian: ' + evalType + ' hanya dapat dikerjakan 1 kali (batas peringatan pindah tab: ' + maxWarnings + 'x). Lanjutkan memulai?'))) {
            window.location.href = targetUrl;
        }
    });
})();
