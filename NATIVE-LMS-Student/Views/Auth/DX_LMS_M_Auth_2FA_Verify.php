<?php

/**
 * Two-Factor Authentication (2FA) verification screen supporting WebAuthn & Email OTP.
 */

// Emits the client script handling OTP verification, resend cooldown, and WebAuthn prompts.
function dlsRender2faClientScript(string $csrfToken, bool $isEmailOtp, int $remainingSeconds, int $resendCooldown, int $lockoutLevel): void
{
    ?>
    <script>
    (function () {
        var csrf = <?= json_encode($csrfToken) ?>;
        var isEmailOtp = <?= $isEmailOtp ? 'true' : 'false' ?>;
        var remaining = <?= $remainingSeconds ?>;
        var resendLeft = <?= $resendCooldown ?>;
        var timerId = null;
        var resendTimerId = null;

        var btn = document.getElementById('btnVerifyPrimary');
        var btnText = document.getElementById('btnVerifyText');
        var alertEl = document.getElementById('fpAlert');
        var attemptsEl = document.getElementById('fpAttemptsInfo');
        var iconBox = document.getElementById('fpIconBox');
        var otpInput = document.getElementById('otpCodeInput');
        var btnResend = document.getElementById('btnResendOtp');
        var btnResendText = document.getElementById('btnResendText');

        function fmtTime(sec) {
            var m = Math.floor(sec / 60);
            var s = sec % 60;
            return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
        }

        function setAlert(msg, kind) {
            alertEl.textContent = msg;
            if (kind === 'warn') {
                alertEl.className = 'mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300';
            } else if (kind === 'ok') {
                alertEl.className = 'mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300';
            } else {
                alertEl.className = 'mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300';
            }
        }

        function startResendCooldown(sec) {
            if (!btnResend || !btnResendText) return;
            resendLeft = Math.max(0, Number(sec) || 0);
            if (resendTimerId) clearInterval(resendTimerId);
            if (resendLeft <= 0) {
                btnResend.disabled = remaining > 0;
                btnResendText.textContent = 'Kirim Ulang Kode OTP';
                return;
            }
            btnResend.disabled = true;
            btnResendText.textContent = 'Kirim Ulang (' + resendLeft + 's)';
            resendTimerId = setInterval(function () {
                resendLeft -= 1;
                if (resendLeft <= 0) {
                    clearInterval(resendTimerId);
                    btnResend.disabled = remaining > 0;
                    btnResendText.textContent = 'Kirim Ulang Kode OTP';
                    return;
                }
                btnResendText.textContent = 'Kirim Ulang (' + resendLeft + 's)';
            }, 1000);
        }

        function startCountdown(seconds, level) {
            remaining = Math.max(0, Number(seconds) || 0);
            if (timerId) clearInterval(timerId);
            if (remaining <= 0) {
                btn.disabled = false;
                if (otpInput) otpInput.disabled = false;
                if (btnResend) btnResend.disabled = resendLeft > 0;
                btnText.textContent = isEmailOtp ? 'Verifikasi Kode OTP' : 'Pindai Sidik Jari Sekarang';
                attemptsEl.textContent = '3 percobaan tersisa';
                alertEl.classList.add('hidden');
                iconBox.innerHTML = '<span class="material-symbols-outlined" style="font-size: 42px;">' + (isEmailOtp ? 'mail_lock' : 'fingerprint') + '</span>';
                return;
            }
            btn.disabled = true;
            if (otpInput) otpInput.disabled = true;
            if (btnResend) btnResend.disabled = true;
            btnText.textContent = 'Dikunci (' + fmtTime(remaining) + ')';
            attemptsEl.textContent = 'Terkunci';
            iconBox.innerHTML = '<span class="material-symbols-outlined" style="font-size: 42px;">lock_clock</span>';
            alertEl.className = 'mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300';
            alertEl.innerHTML = 'Terlalu banyak percobaan gagal' + (level ? ' (Level ' + level + ')' : '') + '. Coba lagi dalam <strong class="tabular-nums font-bold">' + fmtTime(remaining) + '</strong>.';

            timerId = setInterval(function () {
                remaining -= 1;
                if (remaining <= 0) {
                    clearInterval(timerId);
                    startCountdown(0, 0);
                    return;
                }
                btnText.textContent = 'Dikunci (' + fmtTime(remaining) + ')';
                alertEl.innerHTML = 'Terlalu banyak percobaan gagal' + (level ? ' (Level ' + level + ')' : '') + '. Coba lagi dalam <strong class="tabular-nums font-bold">' + fmtTime(remaining) + '</strong>.';
            }, 1000);
        }

        if (remaining > 0) startCountdown(remaining, <?= $lockoutLevel ?>);
        if (resendLeft > 0) startResendCooldown(resendLeft);

        if (isEmailOtp) {
            var form = document.getElementById('otpForm');
            otpInput.addEventListener('input', function () {
                otpInput.value = otpInput.value.replace(/\D+/g, '').slice(0, 6);
            });
            form.addEventListener('submit', async function (e) {
                e.preventDefault();
                if (btn.disabled) return;
                var code = (otpInput.value || '').trim();
                if (!/^\d{6}$/.test(code)) {
                    setAlert('Masukkan 6 digit angka kode OTP.', 'err');
                    return;
                }
                btn.disabled = true;
                btnText.textContent = 'Memverifikasi...';
                try {
                    var res = await fetch('?route=/api/auth/2fa/email/verify', {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-Token': csrf },
                        body: JSON.stringify({ code: code })
                    });
                    var data = await res.json().catch(function () { return {}; });
                    if (data.expired) { window.location.replace('?route=/login&error=timeout'); return; }
                    if (!res.ok) {
                        if (data.lockout && data.lockout.locked) {
                            startCountdown(data.lockout.remaining_seconds, data.lockout.lockout_level);
                            return;
                        }
                        setAlert(data.error || 'Kode OTP tidak valid.', 'err');
                        if (data.lockout && typeof data.lockout.attempts_left === 'number') {
                            attemptsEl.textContent = data.lockout.attempts_left + ' percobaan tersisa';
                        }
                        btn.disabled = false;
                        btnText.textContent = 'Verifikasi Kode OTP';
                        otpInput.select();
                        return;
                    }
                    window.location.replace(data.redirect || '?route=/student');
                } catch (err) {
                    setAlert('Koneksi terputus. Silakan coba lagi.', 'err');
                    btn.disabled = false;
                    btnText.textContent = 'Verifikasi Kode OTP';
                }
            });

            btnResend.addEventListener('click', async function () {
                if (btnResend.disabled) return;
                btnResend.disabled = true;
                btnResendText.textContent = 'Mengirim...';
                try {
                    var res = await fetch('?route=/api/auth/2fa/email/resend', {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-Token': csrf },
                        body: '{}'
                    });
                    var data = await res.json().catch(function () { return {}; });
                    if (!res.ok) {
                        if (data.lockout && data.lockout.locked) {
                            startCountdown(data.lockout.remaining_seconds, data.lockout.lockout_level);
                            return;
                        }
                        setAlert(data.error || 'Gagal mengirim ulang OTP.', 'err');
                        startResendCooldown(data.cooldown_seconds || 0);
                        return;
                    }
                    setAlert('Kode OTP baru telah dikirim ke ' + (data.masked_email || 'email Anda') + '.', 'ok');
                    startResendCooldown(data.cooldown_seconds || 60);
                } catch (err) {
                    setAlert('Gagal menghubungi server.', 'err');
                    btnResend.disabled = false;
                    btnResendText.textContent = 'Kirim Ulang Kode OTP';
                }
            });
        } else {
            btn.addEventListener('click', async function () {
                if (btn.disabled) return;
                btn.disabled = true;
                btnText.textContent = 'Memindai sidik jari...';
                alertEl.classList.add('hidden');
                try {
                    var result = await window.DLSWebAuthn.verifyFingerprintLogin(csrf);
                    if (result && result.redirect) { window.location.replace(result.redirect); return; }
                } catch (err) {
                    if (err && err.expired) { window.location.replace('?route=/login&error=timeout'); return; }
                    if (err && err.lockout && err.lockout.locked) {
                        startCountdown(err.lockout.remaining_seconds, err.lockout.lockout_level);
                        return;
                    }
                    setAlert((err && err.message) || 'Verifikasi sidik jari gagal.', 'err');
                    if (err && err.lockout && typeof err.lockout.attempts_left === 'number') {
                        attemptsEl.textContent = err.lockout.attempts_left + ' percobaan tersisa';
                    }
                    btn.disabled = false;
                    btnText.textContent = 'Coba Lagi';
                }
            });
        }
    })();
    </script>
    <?php
}

// Renders either the Email OTP form or WebAuthn fingerprint trigger inside the 2FA card.
function dlsRender2faVerificationControls(bool $isLocked, bool $isEmailOtp, int $resendCooldown): void
{
    $verifyBtnLabel = $isLocked ? 'Menunggu Masa Kunci Selesai' : 'Verifikasi Kode OTP';
    $bioBtnLabel = $isLocked ? 'Menunggu Masa Kunci Selesai' : 'Pindai Sidik Jari Sekarang';
    $resendLabel = $resendCooldown > 0 ? ('Kirim Ulang (' . $resendCooldown . 's)') : 'Kirim Ulang Kode OTP';
    if ($isEmailOtp) :
        ?>
        <form id="otpForm" class="mt-4 space-y-3" autocomplete="off">
            <label for="otpCodeInput" class="sr-only">Kode OTP 6 digit</label>
            <input type="text" id="otpCodeInput" aria-label="Kode OTP 6 digit" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" <?= $isLocked ? 'disabled' : '' ?> class="h-12 w-full rounded-xl border border-[#e2dfda] dark:border-[#3f3f3f] bg-[#f8f7f5] dark:bg-[#121212] text-center text-2xl font-bold tracking-[0.35em] tabular-nums text-[#25292e] dark:text-[#ededed] outline-none focus:border-[#d71920]">
            <button type="submit" id="btnVerifyPrimary" <?= $isLocked ? 'disabled' : '' ?> class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#d71920] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#b8141a] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                <span class="material-symbols-outlined text-[18px]">verified_user</span>
                <span id="btnVerifyText"><?= $verifyBtnLabel ?></span>
            </button>
            <button type="button" id="btnResendOtp" <?= ($isLocked || $resendCooldown > 0) ? 'disabled' : '' ?> class="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#e2dfda] dark:border-[#3f3f3f] bg-transparent px-4 text-xs font-semibold text-[#25292e] dark:text-[#ededed] transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                <span class="material-symbols-outlined text-[16px]">refresh</span>
                <span id="btnResendText"><?= $resendLabel ?></span>
            </button>
        </form>
        <?php
    else :
        ?>
        <div class="mt-5">
            <button type="button" id="btnVerifyPrimary" <?= $isLocked ? 'disabled' : '' ?> class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#d71920] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#b8141a] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
                <span class="material-symbols-outlined text-[20px]">fingerprint</span>
                <span id="btnVerifyText"><?= $bioBtnLabel ?></span>
            </button>
        </div>
        <?php
    endif;
}

// Renders the OTP / Biometric verification card markup.
function dlsRender2faCardBody(array $ctx): void
{
    $isLocked = $ctx['is_locked'];
    $isEmailOtp = $ctx['is_email_otp'];
    $resendCooldown = $ctx['resend_cooldown'];
    $iconBoxCls = $isLocked
        ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-400'
        : 'border-[#e2dfda] bg-[#f8f7f5] text-[#d71920] dark:border-[#2e2e2e] dark:bg-[#242424] dark:text-[#ff5f63]';
    ?>
    <main class="w-full max-w-md rounded-2xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-6 sm:p-8 shadow-sm">
        <div class="mb-5 flex items-center gap-3">
            <img src="assets/img/icon/denso-vector-logo.png" alt="DENSO" class="size-10 object-contain dark:hidden">
            <img src="assets/img/icon/denso-vector-logo-dark.png" alt="DENSO" class="hidden size-10 object-contain dark:block">
            <div class="min-w-0">
                <p class="text-[11px] font-bold uppercase tracking-[0.14em] text-[#d71920]">Keamanan 2FA</p>
                <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] truncate"><?= e($ctx['student_name']) ?> (<?= e($ctx['student_npk']) ?>)</p>
            </div>
        </div>

        <div class="text-center py-2">
            <div id="fpIconBox" class="mx-auto mb-4 flex size-20 items-center justify-center rounded-2xl border <?= $iconBoxCls ?>">
                <span class="material-symbols-outlined" style="font-size: 42px;"><?= $ctx['fp_icon'] ?></span>
            </div>
            <h1 class="text-xl font-bold tracking-tight text-[#25292e] dark:text-[#ededed]">
                <?= $ctx['fp_heading'] ?>
            </h1>
            <p class="mt-2 text-xs leading-relaxed text-[#666d75] dark:text-[#8f8f8f]">
                <?php if ($isEmailOtp) : ?>
                    Masukkan 6 digit kode OTP yang telah dikirim ke <strong class="text-[#25292e] dark:text-[#ededed]"><?= e($ctx['masked_email']) ?></strong>.
                <?php else : ?>
                    Sentuh sensor sidik jari atau verifikasi biometrik perangkat Anda untuk menyelesaikan proses masuk.
                <?php endif; ?>
            </p>
        </div>

        <div id="fpAlert" class="mt-4 rounded-xl border px-4 py-3 text-xs font-medium <?= $ctx['fp_alert_cls'] ?>" role="alert">
            <?php if ($isLocked) : ?>
                Terlalu banyak percobaan gagal (Level <?= $ctx['lockout_level'] ?>). Coba lagi dalam <strong class="tabular-nums font-bold">--:--</strong>.
            <?php elseif ($ctx['initial_otp_err'] !== '') : ?>
                <?= e($ctx['initial_otp_err']) ?>
            <?php endif; ?>
        </div>

        <div class="mt-4 flex items-center justify-between rounded-lg bg-[#f8f7f5] dark:bg-[#242424] px-3.5 py-2.5 text-[11px] text-[#666d75] dark:text-[#8f8f8f]">
            <span>Batas gagal berturut-turut</span>
            <strong id="fpAttemptsInfo" class="tabular-nums text-[#25292e] dark:text-[#ededed]">
                <?= $isLocked ? 'Terkunci' : ($ctx['attempts_left'] . ' percobaan tersisa') ?>
            </strong>
        </div>

        <?php dlsRender2faVerificationControls($isLocked, $isEmailOtp, $resendCooldown); ?>

        <form method="POST" action="?route=/auth/2fa/cancel" class="mt-2.5">
            <input type="hidden" name="_csrf" value="<?= e($ctx['csrf_token']) ?>">
            <button type="submit" class="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#e2dfda] dark:border-[#3f3f3f] bg-transparent px-4 text-xs font-semibold text-[#666d75] dark:text-[#b8b8b8] transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424] cursor-pointer">
                <span class="material-symbols-outlined text-[16px]">arrow_back</span>
                <span>Ganti Akun / Batal</span>
            </button>
        </form>

        <p class="mt-5 text-center text-[11px] text-[#8f8f8f]">
            Kebijakan keamanan: 3× gagal mengunci 5 menit, lalu bertambah (10m, 20m, 40m, dst).
        </p>
    </main>
    <?php
}

// Renders the 2FA verification page.
function dlsRenderViewDxLmsMAuth2faVerify(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $pageTitle = 'Verifikasi Dua Langkah (2FA) - DENSO Learning';
    $activeMethod = ($method ?? 'webauthn') === 'email_otp' ? 'email_otp' : 'webauthn';
    $isEmailOtp = $activeMethod === 'email_otp';
    $lock = is_array($lockout ?? null) ? $lockout : ['locked' => false, 'remaining_seconds' => 0, 'lockout_level' => 0, 'failed_attempts' => 0, 'max_attempts' => 3];
    $isLocked = !empty($lock['locked']);
    $remainingSeconds = (int) ($lock['remaining_seconds'] ?? 0);
    $resendCooldown = max(0, (int) ($resend_cooldown ?? 0));
    $attemptsLeft = max(0, (int) ($lock['max_attempts'] ?? 3) - (int) ($lock['failed_attempts'] ?? 0));
    $initialOtpErr = trim((string) ($otp_error ?? ''));
    $csrfVal = (string) ($csrf_token ?? '');

    $unlockedIcon = $isEmailOtp ? 'mail_lock' : 'fingerprint';
    $unlockedHeading = $isEmailOtp ? 'Verifikasi OTP Email' : 'Verifikasi Sidik Jari';
    $unlockedAlertCls = $initialOtpErr !== ''
        ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
        : 'hidden border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300';
    $fpAlertCls = $isLocked
        ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300'
        : $unlockedAlertCls;
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'skip_head_title' => true]); ?>
    <?php if (!$isEmailOtp) : ?>
    <script src="assets/js/dls-webauthn.js" defer></script>
    <?php endif; ?>
</head>
<body class="min-h-screen bg-[#f8f7f5] dark:bg-[#121212] flex items-center justify-center p-4 text-[#25292e] dark:text-[#ededed]">
    <div class="fixed top-4 right-4 z-50">
        <?= class_exists('Lang') ? Lang::switcherHtml() : '' ?>
    </div>
    <?php
    dlsRender2faCardBody([
        'is_locked' => $isLocked,
        'is_email_otp' => $isEmailOtp,
        'resend_cooldown' => $resendCooldown,
        'fp_icon' => $isLocked ? 'lock_clock' : $unlockedIcon,
        'fp_heading' => $isLocked ? 'Verifikasi Dikunci Sementara' : $unlockedHeading,
        'fp_alert_cls' => $fpAlertCls,
        'lockout_level' => (int) ($lock['lockout_level'] ?? 0),
        'initial_otp_err' => $initialOtpErr,
        'attempts_left' => $attemptsLeft,
        'student_name' => (string) ($student_name ?? ''),
        'student_npk' => (string) ($student_npk ?? ''),
        'masked_email' => (string) ($masked_email ?? '***'),
        'csrf_token' => $csrfVal,
    ]);
    dlsRender2faClientScript($csrfVal, $isEmailOtp, $remainingSeconds, $resendCooldown, (int) ($lock['lockout_level'] ?? 0));
    ?>
</body>
</html>
    <?php
}
