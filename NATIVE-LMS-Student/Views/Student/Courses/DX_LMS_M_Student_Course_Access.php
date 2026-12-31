<?php

/**
 * Restricted Course Access & Request Approval page.
 */

// Renders the dark hero banner and 3-step access workflow for restricted courses.
function dlsRenderCourseAccessBanner(array $course, string $accessStatus): void
{
    $isPending = $accessStatus === 'pending';
    $isRejected = $accessStatus === 'rejected';
    $badgeCls = $isPending ? 'fd-chip-warning' : 'fd-chip-info';
    $badgeIcon = $isPending ? 'schedule' : 'lock';
    $badgeText = $isPending ? 'Menunggu persetujuan Admin' : 'Akses perlu disetujui';
    if ($isRejected) {
        $badgeCls = 'fd-chip-error';
        $badgeIcon = 'cancel';
        $badgeText = 'Permintaan ditolak';
    }
    $stepTwoTone = $isRejected ? 'bg-[#EF4444] text-white' : 'bg-[#E5E5E5] text-[#525252]';
    $stepTwoSub = $isRejected ? 'Perlu pengajuan ulang' : 'Verifikasi kelayakan';
    if ($isPending) {
        $stepTwoTone = 'bg-[#D97706] text-white';
        $stepTwoSub = 'Sedang ditinjau';
    }
    ?>
            <div
                class="fd-on-dark relative overflow-hidden bg-[#171717] px-[18px] py-[24px] text-white sm:px-[24px]"
                style="background-image: radial-gradient(circle at 88% 18%, rgba(220,38,38,0.28), transparent 52%),
                       linear-gradient(135deg, #262626 0%, #171717 100%);">
                <div class="flex flex-wrap items-center justify-between gap-[12px]">
                    <span class="dls-access-status-badge fd-chip <?= $badgeCls ?>">
                        <span class="material-symbols-outlined text-base" aria-hidden="true"><?= $badgeIcon ?></span>
                        <?= $badgeText ?>
                    </span>
                    <span class="fd-mono inline-flex items-center rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium text-white/85">Kode: <?= e((string) ($course['id'] ?? '')) ?></span>
                </div>
                <div class="mt-[18px] flex flex-col gap-[12px] sm:flex-row sm:items-start">
                    <?php if (!empty($course['thumbnail'])) : ?>
                    <img
                        data-src="<?= e((string) $course['thumbnail']) ?>"
                        alt="<?= e((string) ($course['title'] ?? 'Course')) ?>"
                        decoding="async"
                        data-fallback-next="1"
                        data-fallback-display="flex"
                        class="dls-lazy-img h-24 w-full shrink-0 rounded-[10px] border border-white/15 object-cover sm:h-24 sm:w-40">
                    <span class="fd-cover-icon-badge shrink-0" style="display:none">
                        <span class="material-symbols-outlined" style="font-size:28px; font-variation-settings:'FILL' 1;"><?= e((string) ($course['thumbnail_icon'] ?? 'school')) ?></span>
                    </span>
                    <?php else : ?>
                    <span class="fd-cover-icon-badge shrink-0">
                        <span class="material-symbols-outlined" style="font-size:28px; font-variation-settings:'FILL' 1;"><?= e((string) ($course['thumbnail_icon'] ?? 'school')) ?></span>
                    </span>
                    <?php endif; ?>
                    <div class="min-w-0 flex-1">
                        <p class="inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/80">
                            <?= e((string) ($course['category'] ?? 'Course')) ?> · Akses Course
                        </p>
                        <h1 class="fd-h1 mt-[8px] text-[24px] font-bold leading-[30px] text-white sm:text-[28px] sm:leading-[34px]" data-no-i18n="true"><?= e((string) ($course['title'] ?? 'Course')) ?></h1>
                        <?php if (!empty($course['description'])) : ?>
                        <p class="mt-[8px] max-w-none whitespace-pre-wrap text-[14px] leading-[22px] text-white/80" data-no-i18n="true"><?= e((string) $course['description']) ?></p>
                        <?php endif; ?>
                    </div>
                </div>
            </div>

            <div class="grid grid-cols-1 gap-[12px] border-b border-[#F5F5F5] bg-[#FAFAFA] px-[18px] py-[14px] sm:grid-cols-3 sm:px-[24px]">
                <div class="flex items-center gap-[10px]">
                    <span class="fd-mono inline-flex size-7 shrink-0 items-center justify-center rounded-full <?= $isPending ? 'bg-[#16A34A] text-white' : 'bg-[#d71920] text-white' ?> text-[12px] font-bold">1</span>
                    <div class="min-w-0">
                        <p class="text-[12px] font-semibold text-[#171717]">Ajukan Akses</p>
                        <p class="text-[11px] text-[#737373] truncate"><?= $isPending ? 'Sudah dikirim' : 'Kirim permintaan Anda' ?></p>
                    </div>
                </div>
                <div class="flex items-center gap-[10px]">
                    <span class="fd-mono inline-flex size-7 shrink-0 items-center justify-center rounded-full <?= $stepTwoTone ?> text-[12px] font-bold">2</span>
                    <div class="min-w-0">
                        <p class="text-[12px] font-semibold text-[#171717]">Tinjauan Admin</p>
                        <p class="text-[11px] text-[#737373] truncate"><?= $stepTwoSub ?></p>
                    </div>
                </div>
                <div class="flex items-center gap-[10px]">
                    <span class="fd-mono inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[#E5E5E5] text-[#525252] text-[12px] font-bold">3</span>
                    <div class="min-w-0">
                        <p class="text-[12px] font-semibold text-[#171717]">Mulai Belajar</p>
                        <p class="text-[11px] text-[#737373] truncate">Akses materi &amp; quiz terbuka</p>
                    </div>
                </div>
            </div>
    <?php
}

// Renders the pending/rejected/info status alert box inside Course Access view.
function dlsRenderCourseAccessStatusNote(array $courseData, bool $isPending, bool $isRejected): void
{
    if ($isPending) : ?>
                    <div class="dls-access-status-note dls-access-status-pending rounded-[12px] bg-[#FEF3C7] p-[18px] text-[14px] leading-[22px] text-[#92400E]">
                        <?php if (($courseData['request_type'] ?? '') === 'teacher_recommendation') : ?>
                            Teacher Anda telah merekomendasikan course ini. Materi baru terbuka setelah Admin menyetujui permintaan tersebut.
                        <?php else : ?>
                            Permintaan Anda sudah tercatat. Materi akan terbuka setelah Admin memberi persetujuan.
                        <?php endif; ?>
                        <?php if (!empty($courseData['request_note'])) : ?>
                        <p class="mt-[12px] border-t border-[#FDE68A] pt-[12px]"><strong>Catatan:</strong> <?= e((string) $courseData['request_note']) ?></p>
                        <?php endif; ?>
                    </div>
    <?php elseif ($isRejected) : ?>
                    <div class="dls-access-status-note dls-access-status-rejected rounded-[12px] bg-[#FEE2E2] p-[18px] text-[14px] leading-[22px] text-[#b9141b]">
                        <p>Permintaan akses sebelumnya ditolak Admin. Anda dapat mengirim permintaan baru setelah membaca alasannya.</p>
                        <?php if (!empty($courseData['decision_note'])) : ?>
                        <p class="mt-[12px] border-t border-[#FECACA] pt-[12px]"><strong>Alasan:</strong> <?= e((string) $courseData['decision_note']) ?></p>
                        <?php endif; ?>
                    </div>
    <?php else : ?>
                    <div class="dls-access-status-note dls-access-status-information rounded-[12px] bg-[#DBEAFE] p-[18px] text-[14px] leading-[22px] text-[#1E40AF]">
                        Course ini hanya dapat dipelajari setelah Admin menyetujui akses. Anda dapat meminta akses di bawah ini.
                    </div>
    <?php endif;
}

// Renders the restricted course access view.
function dlsRenderViewDxLmsMStudentCourseAccess(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $courseData = is_array($course ?? null) ? $course : [];
    $accessStatus = (string) ($courseData['access_status'] ?? 'not_requested');
    $isPending = $accessStatus === 'pending';
    $isRejected = $accessStatus === 'rejected';
    $requestErrorStr = (string) ($request_error ?? '');
    $csrfTokenStr = (string) ($csrf_token ?? '');
    $pageTitle = 'Akses Course - DENSO LMS';
    $notifCount = (int) ($stats['unread_notifs'] ?? 0);
    $courseAccessAction = '?route=/student/course/detail&amp;id='
        . rawurlencode((string) ($courseData['public_id'] ?? publicCourseId($courseData['id'] ?? '')));
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'skip_head_title' => true]); ?>
</head>
<body class="dls-app-shell min-h-screen bg-surface font-body-md text-on-surface antialiased">
    <?php dlsRenderComponent('DX_LMS_M_Header', [
        'header_title' => 'Persetujuan Course',
        'show_back' => true,
        'back_url' => '?route=/student/courses',
        'notif_count' => $notifCount,
    ]); ?>
    <main data-student-access-page class="dls-main-sub flex w-full min-w-0 flex-1 flex-col">
      <div class="dls-access-layout flex w-full max-w-none min-w-0 flex-col gap-[18px]">
       <article class="fd-card-elevated min-w-0 overflow-hidden rounded-[12px] bg-white shadow-[0_4px_12px_rgba(0,0,0,0.12)]">
            <?php dlsRenderCourseAccessBanner($courseData, $accessStatus); ?>
            <div class="space-y-[18px] p-[18px] sm:p-[24px]">
                <?php if ($requestErrorStr !== '') : ?>
                <p role="alert" class="rounded-[12px] bg-[#FEE2E2] p-[12px] text-[14px] font-medium text-[#EF4444]"><?= e($requestErrorStr) ?></p>
                <?php endif; ?>
                <?php dlsRenderCourseAccessStatusNote($courseData, $isPending, $isRejected); ?>

                <?php if (!$isPending) : ?>
                <form method="post" action="<?= $courseAccessAction ?>" class="space-y-[12px]">
                    <input type="hidden" name="_csrf" value="<?= e($csrfTokenStr) ?>">
                    <div>
                        <label for="access-request-note" class="fd-label">
                            Catatan permintaan <span class="font-normal text-[#737373]">(opsional)</span>
                        </label>
                        <textarea
                            id="access-request-note"
                            name="request_note"
                            maxlength="1000"
                            rows="3"
                            class="fd-textarea dls-access-note w-full resize-y"
                            placeholder="Jelaskan kebutuhan Anda mengikuti course ini."></textarea>
                    </div>
                    <div class="dls-access-form-actions flex min-w-0 flex-col items-stretch gap-[12px] pt-[6px] sm:flex-row sm:items-center">
                        <button type="submit" class="dls-course-access-submit fd-btn fd-btn-primary fd-btn-lg w-full sm:w-auto">
                            <span class="material-symbols-outlined" aria-hidden="true">send</span>
                            <span><?= $isRejected ? 'Ajukan Akses Kembali' : 'Minta Akses Course' ?></span>
                        </button>
                        <span id="access-request-count" class="fd-mono text-[12px] text-[#737373]" aria-live="polite">0/1000 karakter</span>
                    </div>
                </form>
                <?php endif; ?>
            </div>
        </article>
      </div>
    </main>
    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', ['active_tab' => 'course', 'notif_count' => $notifCount]); ?>
    <script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">
        (() => {
            const note = document.getElementById('access-request-note');
            const counter = document.getElementById('access-request-count');
            if (note && counter) {
                const updateCount = () => { counter.textContent = `${note.value.length}/1000 karakter`; };
                note.addEventListener('input', updateCount);
                updateCount();
            }
            const onDls = (fn) => {
                if (window.DLS) fn(window.DLS);
                else window.addEventListener('DLSReady', () => fn(window.DLS), { once: true });
            };
            <?php if ($requestErrorStr !== '') : ?>
            onDls((DLS) => { DLS.error('Permintaan Akses Gagal', <?= json_encode($requestErrorStr, JSON_UNESCAPED_UNICODE) ?>); });
            <?php elseif (($_GET['requested'] ?? '') === '1') : ?>
            onDls((DLS) => {
                DLS.success('Permintaan Akses Terkirim', 'Permintaan Anda sudah tercatat dan menunggu persetujuan Admin LMS.');
                try {
                    const url = new URL(window.location.href);
                    url.searchParams.delete('requested');
                    window.history.replaceState({}, '', url.toString());
                } catch (_) {}
            });
            <?php endif; ?>
        })();
    </script>
</body>
</html>
    <?php
}
