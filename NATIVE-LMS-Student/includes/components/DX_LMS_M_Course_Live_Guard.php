<?php

// Renders the live course publication status guard script when applicable.
function dlsRenderComponentDxLmsMCourseLiveGuard(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $guardCoursePublicId = (string) ($course['public_id'] ?? publicCourseId((string) ($course['id'] ?? '')));
    $guardCourseTitle = (string) ($course['title'] ?? 'Course');
    $guardCourseIsLive = !empty($course['is_live']);
    $guardCourseCompleted = (($course['status'] ?? '') === 'selesai');
    if (!$guardCourseIsLive || $guardCourseCompleted || $guardCoursePublicId === '') {
        return;
    }
    ?>
<script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">
(function () {
    'use strict';
    if (window.__dlsCourseLiveGuardActive) return;
    window.__dlsCourseLiveGuardActive = true;

    var coursePublicId = <?= json_encode($guardCoursePublicId, JSON_UNESCAPED_UNICODE) ?>;
    var defaultTitle = <?= json_encode($guardCourseTitle, JSON_UNESCAPED_UNICODE) ?>;
    var statusUrl = '?route=/student/course/status&id=' + encodeURIComponent(coursePublicId);
    var triggered = false;
    var pollTimer = null;

    function triggerUnpublishedNotice(title, message) {
        if (triggered) return;
        triggered = true;
        window.__dlsCourseUnpublished = true;
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
        // Disable submit buttons to prevent double-posts while course is unpublished
        document.querySelectorAll('form button[type="submit"], #markCompleteBtn').forEach(function (btn) {
            btn.disabled = true;
        });

        var courseLabel = title || defaultTitle;
        var text = message || (
            'Course "' + courseLabel + '" baru saja ditarik sementara dari publikasi oleh Admin/Trainer untuk pembaruan materi/soal. Progres belajar Anda tetap tersimpan aman.'
        );

        function showModal() {
            if (window.Swal && typeof window.Swal.fire === 'function') {
                window.Swal.fire({
                    icon: 'warning',
                    title: 'Course Sedang Diperbarui',
                    text: text,
                    confirmButtonText: 'Kembali ke My Course',
                    confirmButtonColor: '#d71920',
                    allowOutsideClick: false,
                    allowEscapeKey: false
                }).then(function () {
                    window.location.href = '?route=/student/courses';
                });
            } else if (window.DLS && typeof window.DLS.warning === 'function') {
                window.DLS.warning('Course Sedang Diperbarui', text, { confirmText: 'Kembali ke My Course' });
                setTimeout(function () {
                    window.location.href = '?route=/student/courses';
                }, 2500);
            } else {
                window.alert(text);
                window.location.href = '?route=/student/courses';
            }
        }

        if (window.Swal || window.DLS) {
            showModal();
        } else {
            window.addEventListener('DLSReady', showModal, { once: true });
            setTimeout(showModal, 1200);
        }
    }

    window.dlsHandleCourseUnpublished = triggerUnpublishedNotice;

    function checkStatus() {
        if (triggered || document.hidden) return;
        fetch(statusUrl, {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { 'Accept': 'application/json' }
        })
            .then(function (res) { return res.ok ? res.json() : null; })
            .then(function (data) {
                if (data && data.ok && data.published === false) {
                    triggerUnpublishedNotice(data.title, data.message);
                }
            })
            .catch(function () {});
    }

    pollTimer = setInterval(checkStatus, 8000);
    document.addEventListener('visibilitychange', function () {
        if (!document.hidden) checkStatus();
    });
    window.addEventListener('focus', checkStatus);
})();
</script>
    <?php
}
