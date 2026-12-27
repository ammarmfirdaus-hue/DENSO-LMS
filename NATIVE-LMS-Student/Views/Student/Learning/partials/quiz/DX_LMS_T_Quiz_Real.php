<?php
/**
 * Real-course ExamBro evaluation partial (status banners, result summary,
 * locked notice, and active multi-question exam form + sidebar navigator).

 * @var string $evalLabel
 * @var ?string $quizError
 * @var string $backUrl
 * @var mixed $realQuiz
 * @var string|int $targetQuizId
 * @var string $coursePublicId
 * @var mixed $quizSession
 * @var mixed $submittedAnswers
 */
?>
<?php if (($_GET['auto_submitted'] ?? '') === '1') : ?>
<div class="eb-alert eb-alert-danger">
    <span class="material-symbols-outlined" style="color:#d71920;font-size:22px;flex-shrink:0;">gpp_maybe</span>
    <div>
        <strong style="display:block;margin-bottom:2px;"><?= e($evalLabel) ?> Dikirim Otomatis (Auto-Submit)</strong>
        Batas toleransi pelanggaran fokus / integritas evaluasi telah terlampaui atau Anda mengonfirmasi keluar, sehingga seluruh jawaban yang tersedia langsung dikirim otomatis ke server.
    </div>
</div>
<?php endif; ?>
<?php if (($quizError ?? '') !== '') : ?>
<div role="alert" class="eb-alert eb-alert-danger">
    <span class="material-symbols-outlined" style="color:#d71920;font-size:22px;flex-shrink:0;">error</span>
    <div><strong>Gagal Memproses <?= e($evalLabel) ?>:</strong> <?= e((string) $quizError) ?></div>
</div>
<?php endif; ?>

<?php if (empty($realQuiz['has_quiz'])) : ?>
<section class="eb-center-card">
    <span class="material-symbols-outlined" style="font-size:44px;color:#94a3b8;">assignment_late</span>
    <h3 style="margin:10px 0 4px;font-size:18px;font-weight:700;"><?= e($evalLabel) ?> belum tersedia</h3>
    <p style="margin:0;font-size:14px;color:#64748b;">Pengajar belum menerbitkan soal untuk evaluasi ini.</p>
    <div style="margin-top:20px;"><a href="<?= e($backUrl) ?>" class="eb-btn-primary">Kembali ke Course</a></div>
</section>
<?php elseif (!empty($realQuiz['attempt'])) : ?>
    <?php
    $attempt = $realQuiz['attempt'];
    $isScoreReleased = !empty($attempt['score_released']);
    $passed = $isScoreReleased && (float) ($attempt['score'] ?? 0) >= (float) ($realQuiz['passing_score'] ?? 75);
    ?>
<section class="eb-center-card">
    <?php if (!$isScoreReleased) : ?>
    <span class="material-symbols-outlined" style="font-size:52px;color:#d97706;" aria-hidden="true">hourglass_top</span>
    <h3 class="eb-result-title"><?= e($evalLabel) ?> Berhasil Dikirim</h3>
    <p style="margin:10px 0 0;">
        <span class="eb-result-badge eb-result-badge-pending">
            <span class="material-symbols-outlined" style="font-size:14px;" aria-hidden="true">schedule</span>
            Menunggu Koreksi &amp; Publikasi
        </span>
    </p>
    <div class="eb-result-stats">
        <div class="eb-result-stat-box">
            <span class="eb-result-stat-label">Jumlah Soal</span>
            <strong class="eb-result-stat-value"><?= (int) $attempt['total_questions'] ?> Soal</strong>
            <span class="eb-result-stat-sub">Jawaban tersimpan</span>
        </div>
        <div class="eb-result-stat-box">
            <span class="eb-result-stat-label">Waktu Pengiriman</span>
            <strong class="eb-result-stat-value"><?= e(date('d M Y, H:i', strtotime((string) $attempt['submitted_at']))) ?></strong>
            <span class="eb-result-stat-sub">Tercatat oleh sistem</span>
        </div>
    </div>
    <div class="eb-result-note">
        <span class="material-symbols-outlined" style="font-size:18px;color:#d97706;flex-shrink:0;margin-top:2px;" aria-hidden="true">notifications_active</span>
        <span>Jawaban Anda sudah diterima sistem. Nilai akan muncul dan diumumkan secara real-time melalui notifikasi setelah dikoreksi dan dipublikasikan oleh Teacher / Admin.</span>
    </div>
    <?php else : ?>
    <span class="material-symbols-outlined" style="font-size:54px;color:<?= $passed ? '#16a34a' : '#d71920' ?>;" aria-hidden="true"><?= $passed ? 'task_alt' : 'fact_check' ?></span>
    <p style="margin:8px 0 0;font-size:13px;font-weight:600;color:#666d75;">Nilai <?= e($evalLabel) ?> Telah Dipublikasikan</p>
    <p style="margin:6px 0 0;font-size:42px;font-weight:800;font-variant-numeric:tabular-nums;color:<?= $passed ? '#16a34a' : '#d71920' ?>;"><?= e(number_format((float) $attempt['score'], 2, ',', '.')) ?></p>
    <p style="margin:10px 0 0;">
        <span class="eb-result-badge <?= $passed ? 'eb-result-badge-pass' : 'eb-result-badge-fail' ?>">
            <?= $passed ? 'Memenuhi Nilai Kelulusan (KKM)' : 'Belum Mencapai KKM' ?>
        </span>
    </p>
    <div class="eb-result-stats">
        <div class="eb-result-stat-box">
            <span class="eb-result-stat-label">Batas Kelulusan</span>
            <strong class="eb-result-stat-value"><?= e((string) ($realQuiz['passing_score'] ?? 75)) ?></strong>
            <span class="eb-result-stat-sub">Nilai Kelulusan (KKM)</span>
        </div>
        <div class="eb-result-stat-box">
            <span class="eb-result-stat-label">Waktu Publikasi</span>
            <strong class="eb-result-stat-value"><?= e(date('d M Y, H:i', strtotime((string) ($attempt['released_at'] ?? $attempt['submitted_at'])))) ?></strong>
            <span class="eb-result-stat-sub">Diumumkan ke peserta</span>
        </div>
    </div>
        <?php if (!empty($attempt['grader_feedback'])) : ?>
    <div class="eb-result-feedback">
        <strong style="display:block;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;color:#8f8f8f;margin-bottom:4px;">Catatan Teacher / Admin</strong>
            <?= e((string) $attempt['grader_feedback']) ?>
    </div>
        <?php endif; ?>
    <?php endif; ?>
    <div class="eb-result-actions">
        <a href="<?= e($backUrl) ?>" class="eb-btn-primary">
            <span class="material-symbols-outlined" style="font-size:18px;" aria-hidden="true">arrow_back</span>
            <span>Kembali ke Course</span>
        </a>
        <a href="?route=/student/nilai" class="eb-btn-secondary">
            <span class="material-symbols-outlined" style="font-size:18px;" aria-hidden="true">grade</span>
            <span>Lihat Nilai &amp; Evaluasi</span>
        </a>
    </div>
</section>
<?php elseif (($realQuiz['status'] ?? 'terkunci') !== 'belum_dimulai') : ?>
<section class="eb-center-card">
    <span class="material-symbols-outlined" style="font-size:48px;color:#94a3b8;">lock</span>
    <h3 style="margin:10px 0 6px;font-size:18px;font-weight:700;"><?= in_array(($realQuiz['publication_status'] ?? ''), ['draft', 'inactive'], true) ? $evalLabel . ' belum dapat dikerjakan' : $evalLabel . ' masih terkunci' ?></h3>
    <p style="margin:0;font-size:14px;color:#64748b;line-height:1.6;"><?php if (in_array(($realQuiz['publication_status'] ?? ''), ['draft', 'inactive'], true)) :
        ?>Pengajar belum menerbitkan evaluasi ini.<?php
                                                                      else :
                                                                            ?>Selesaikan dan tandai seluruh <?= (int) ($realQuiz['total_materials'] ?? 0) ?> materi course sebagai selesai. Saat ini <?= (int) ($realQuiz['completed_materials'] ?? 0) ?> materi sudah selesai.<?php
                                                                      endif; ?></p>
    <div style="margin-top:22px;"><a href="<?= e($backUrl) ?>" class="eb-btn-primary">Kembali ke Materi</a></div>
</section>
<?php else : ?>
    <?php
    $apiBaseUrl = defined('SSO_API_URL')
    ? rtrim((string) SSO_API_URL, '/')
    : rtrim((string) (getenv('SSO_API_URL') ?: 'http://127.0.0.1:3001/api/v1'), '/');
    $quizIdQuery = !empty($targetQuizId) ? '&amp;quiz_id=' . (int) $targetQuizId : '';
    ?>
<form id="courseQuizForm" method="post" enctype="multipart/form-data" autocomplete="off" novalidate action="?route=/student/quiz&amp;id=<?= rawurlencode((string) $coursePublicId) ?>&amp;type=quiz<?= $quizIdQuery ?>" class="eb-grid">
    <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
    <input type="hidden" name="_quiz_session" value="<?= e((string) ($quizSession['session_token'] ?? '')) ?>">
    <input type="hidden" name="auto_submit" id="autoSubmitFlag" value="0">
    <?php if (!empty($targetQuizId)) : ?>
    <input type="hidden" name="quiz_id" value="<?= (int) $targetQuizId ?>">
    <?php endif; ?>

    <div class="eb-questions-col">
        <?php foreach ($realQuiz['questions'] as $index => $question) : ?>
            <?php
            $qId = (int) $question['id'];
            $qType = (string) ($question['type'] ?? 'pg');
            $rawImgPath = trim((string) ($question['image_path'] ?? ''));
            $qImgUrl = '';
            if ($rawImgPath !== '') {
                $qImgUrl = str_starts_with($rawImgPath, 'http://') || str_starts_with($rawImgPath, 'https://')
                ? $rawImgPath
                : $apiBaseUrl . (str_starts_with($rawImgPath, '/') ? $rawImgPath : '/' . $rawImgPath);
            }
            $qTypeCls = $qType === 'essay' ? 'eb-q-type-essay' : ($qType === 'file_upload' ? 'eb-q-type-file' : 'eb-q-type-pg');
            $qTypeLabel = $qType === 'essay' ? 'Essay' : ($qType === 'file_upload' ? 'Upload File' : 'Pilihan Ganda');
            ?>
        <fieldset id="question-card-<?= $index + 1 ?>" data-question-index="<?= $index + 1 ?>" data-question-type="<?= e($qType) ?>" class="eb-q-card<?= $index === 0 ? ' is-active' : '' ?>">
            <legend class="sr-only">Pertanyaan <?= $index + 1 ?></legend>
            <div class="eb-q-head">
                <span class="eb-q-num"><?= str_pad((string) ($index + 1), 2, '0', STR_PAD_LEFT) ?></span>
                <div style="min-width:0;flex:1;">
                    <span class="eb-q-type <?= $qTypeCls ?>"><?= $qTypeLabel ?></span>
                    <p class="eb-q-text"><?= e($question['question']) ?><span style="color:#d71920;margin-left:4px;">*</span></p>
                </div>
            </div>

            <?php if ($qImgUrl !== '') : ?>
            <div class="eb-q-body" style="margin-bottom:16px;">
                <img src="<?= e($qImgUrl) ?>" alt="Gambar soal <?= $index + 1 ?>" style="max-height:300px;max-width:100%;border-radius:12px;border:1px solid #e2e8f0;object-fit:contain;">
            </div>
            <?php endif; ?>

            <div class="eb-q-body">
                <?php if ($qType === 'pg') : ?>
                <div class="eb-opt-list">
                    <?php foreach ($question['options'] as $optionIndex => $option) : ?>
                        <?php $optLetter = chr(65 + (int) $optionIndex); ?>
                    <label class="eb-opt-item">
                        <input type="radio" name="answers[<?= $qId ?>]" value="<?= (int) $optionIndex ?>" required data-exam-input="<?= $index + 1 ?>" class="eb-opt-radio" <?= (string) ($submittedAnswers[(string) $qId] ?? '') === (string) $optionIndex ? 'checked' : '' ?>>
                        <span class="eb-opt-letter"><?= $optLetter ?></span>
                        <span class="eb-opt-text"><?= e($option) ?></span>
                    </label>
                    <?php endforeach; ?>
                </div>
                <?php elseif ($qType === 'essay') : ?>
                <div>
                    <label for="quiz_essay_<?= $qId ?>" class="sr-only">Jawaban essay soal <?= $qId ?></label>
                    <textarea
                        id="quiz_essay_<?= $qId ?>"
                        aria-label="Jawaban essay soal <?= $qId ?>"
                        name="answers[<?= $qId ?>]"
                        rows="5"
                        required
                        maxlength="10000"
                        data-exam-input="<?= $index + 1 ?>"
                        placeholder="Tuliskan jawaban essay Anda secara jelas dan lengkap di sini..."
                        class="eb-textarea"
                    ><?= e((string) ($submittedAnswers[(string) $qId] ?? '')) ?></textarea>
                    <p style="margin:6px 0 0;font-size:12px;color:#64748b;">Jawaban essay akan diperiksa dan dinilai oleh Admin / Teacher.</p>
                </div>
                <?php elseif ($qType === 'file_upload') : ?>
                <div>
                    <label class="eb-dropzone">
                        <span class="material-symbols-outlined" style="font-size:34px;color:#d71920;">cloud_upload</span>
                        <span style="font-size:14px;font-weight:700;color:#0f172a;">Pilih File Jawaban untuk Diunggah</span>
                        <span style="font-size:12px;color:#64748b;">Format didukung: PDF, JPG, PNG, WebP, DOC/DOCX, XLS/XLSX, PPT/PPTX (Maks. 10 MB)</span>
                        <input
                            type="file"
                            name="answer_files[<?= $qId ?>]"
                            required
                            accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                            data-exam-input="<?= $index + 1 ?>"
                            data-file-preview-target="file-preview-<?= $qId ?>"
                            class="sr-only"
                        >
                    </label>
                    <div id="file-preview-<?= $qId ?>" class="eb-file-preview" style="display:none;"></div>
                </div>
                <?php endif; ?>
                <div class="eb-q-actions" data-clear-wrap="<?= $index + 1 ?>">
                    <button type="button" class="eb-clear-btn" data-clear-question="<?= $index + 1 ?>">
                        <span class="material-symbols-outlined" style="font-size:16px;">delete_outline</span>
                        <span><?= $qType === 'file_upload' ? 'Hapus File Jawaban' : 'Hapus Jawaban' ?></span>
                    </button>
                </div>
            </div>
        </fieldset>
        <?php endforeach; ?>

        <div class="eb-submit-card">
            <button type="button" id="examPrevBtn" class="eb-btn-secondary" disabled>
                <span class="material-symbols-outlined" style="font-size:18px;">arrow_back</span>
                <span>Sebelumnya</span>
            </button>
            <span id="examStepIndicator" class="eb-step-indicator">Soal 1 dari <?= count($realQuiz['questions']) ?></span>
            <button type="button" id="examNextBtn" class="eb-btn-next" <?= count($realQuiz['questions']) <= 1 ? 'disabled' : '' ?>>
                <span>Selanjutnya</span>
                <span class="material-symbols-outlined" style="font-size:18px;">arrow_forward</span>
            </button>
        </div>
    </div>

    <aside class="eb-nav-aside">
        <div class="eb-nav-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;color:#64748b;">Navigasi Soal</span>
                <span id="examNavProgressText" style="font-size:12.5px;font-weight:700;color:#0f172a;">0 / <?= count($realQuiz['questions']) ?></span>
            </div>
            <div class="eb-progress-track">
                <div id="examProgressFill" class="eb-progress-fill"></div>
            </div>
            <div class="eb-nav-grid">
                <?php foreach ($realQuiz['questions'] as $navIdx => $navQ) : ?>
                <button type="button" data-exam-nav="<?= $navIdx + 1 ?>" class="eb-nav-btn<?= $navIdx === 0 ? ' is-current' : '' ?>"><?= $navIdx + 1 ?></button>
                <?php endforeach; ?>
            </div>
            <div class="eb-nav-legend" style="flex-wrap:wrap;gap:12px;">
                <span><span class="eb-legend-dot" style="background:#0f172a;"></span>Aktif</span>
                <span><span class="eb-legend-dot" style="background:#16a34a;"></span>Terjawab</span>
                <span><span class="eb-legend-dot" style="background:#f8fafc;border:1.5px solid #cbd5e1;"></span>Belum</span>
            </div>
            <button type="submit" class="eb-btn-primary" style="width:100%;margin-top:16px;">
                <span class="material-symbols-outlined" style="font-size:18px;">send</span>
                <span>Kirim Jawaban <?= e($evalLabel) ?></span>
            </button>
        </div>
    </aside>
</form>
<?php endif; ?>

