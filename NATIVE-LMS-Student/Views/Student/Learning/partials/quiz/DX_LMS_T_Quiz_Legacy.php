<?php
/**
 * Legacy / History evaluation fallback view partial.

 * @var bool $isHistoryMode
 * @var mixed $historyAttempt
 * @var int $totalQuestions
 * @var mixed $type
 * @var mixed $questions
 * @var string $backUrl
 */
?>
<?php if ($isHistoryMode) : ?>
<div class="bg-surface rounded-2xl p-6 shadow-sm border border-outline-variant/30 mb-6">
    <div class="flex items-center gap-4">
        <div class="size-16 rounded-full <?= ($historyAttempt['score'] ?? 0) >= 75
            ? 'bg-green-100 text-green-700'
            : 'bg-red-100 text-red-700' ?> flex items-center justify-center shrink-0">
            <span class="font-headline-md font-bold"><?= e($historyAttempt['score'] ?? 0) ?></span>
        </div>
        <div class="flex-1">
            <h2 class="font-headline-md text-headline-md text-on-surface font-bold">Hasil Evaluasi</h2>
            <p class="font-label-md text-on-surface-variant mt-1">
                Percobaan ke-<?= e($historyAttempt['attempt']) ?> &bull; <?= e($historyAttempt['date'] ?? '') ?>
            </p>
        </div>
    </div>
    <?php if (isset($historyAttempt['review_status']) && $historyAttempt['review_status'] === 'under_review') : ?>
    <div class="mt-4 bg-orange-50 border border-orange-200 text-orange-800 p-3 rounded-lg font-body-sm flex items-start gap-2">
        <span class="material-symbols-outlined text-[18px] shrink-0 mt-0.5">pending_actions</span>
        <p><strong>Menunggu Penilaian:</strong> Beberapa soal essay dalam ujian ini masih menunggu penilaian (review) dari instruktur. Nilai akhir mungkin berubah.</p>
    </div>
    <?php endif; ?>
</div>
<?php elseif ($totalQuestions > 0) : ?>
<div class="fd-card-elevated bg-white rounded-[12px] p-[18px] sm:p-[24px] shadow-[0_4px_12px_rgba(0,0,0,0.12)] mb-[24px]">
    <div class="flex items-center gap-[12px] mb-[18px]">
        <div class="size-12 rounded-[12px] <?= $type === 'final_assessment'
            ? 'bg-[#DCFCE7] text-[#16A34A]'
            : 'bg-[#fff1f2] text-[#d71920]' ?> flex shrink-0 items-center justify-center">
            <span class="material-symbols-outlined text-[24px]" style="font-variation-settings: 'FILL' 1;">
                <?= $type === 'final_assessment' ? 'military_tech' : 'assignment' ?>
            </span>
        </div>
        <div>
            <h2 class="fd-h2 text-[#171717]">Kerjakan Ujian</h2>
            <p class="fd-mono text-[13px] text-[#525252] mt-[3px]">Total <?= $totalQuestions ?> Pertanyaan &bull; Bobot Maks: 100</p>
        </div>
    </div>
    <div class="bg-[#DBEAFE] border-l-[3px] border-[#d71920] p-[12px] sm:p-[18px] rounded-r-[12px] text-[14px] leading-[22px] text-[#0F2744]">
        <?php if ($type === 'final_assessment') : ?>
        <p>Pilih atau tuliskan jawaban yang paling tepat untuk setiap pertanyaan. Nilai minimal 75 diwajibkan untuk lulus dari course ini. Selamat mengerjakan dan semoga sukses!</p>
        <?php else : ?>
        <p>Pilih atau tuliskan jawaban yang paling tepat untuk setiap pertanyaan. Ujian ini dirancang khusus untuk mengukur tingkat pemahaman Anda terhadap materi. Selamat mengerjakan!</p>
        <?php endif; ?>
    </div>
</div>
<?php else : ?>
<div class="dls-feature-note mb-6" role="status">Belum ada soal yang tersedia untuk evaluasi ini. Silakan kembali ke detail course atau hubungi Admin LMS.</div>
<?php endif; ?>

<?php if ($isHistoryMode || $totalQuestions > 0) : ?>
<form id="quizForm" class="space-y-6" onsubmit="submitQuiz(event)">
    <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
    <?php foreach ($questions as $index => $q) : ?>
        <?php
        $qId = $q['id'];
        $userAnswer = $isHistoryMode && isset($historyAttempt['user_answers'][$qId]) ? $historyAttempt['user_answers'][$qId] : null;
        $isPg = in_array($q['type'], ['pg', 'pg_image', 'pg_options_image'], true);
        $isEssay = in_array($q['type'], ['essay', 'essay_image'], true);
        $hasImage = in_array($q['type'], ['pg_image', 'essay_image'], true);
        $isCorrect = $isHistoryMode && $isPg && $userAnswer === $q['correct_answer'];
        ?>
    <div class="fd-card bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] <?= $isHistoryMode && $isPg ? ($isCorrect ? 'ring-1 ring-[#16A34A]/40' : 'ring-1 ring-[#EF4444]/40') : '' ?>">
        <div class="flex justify-between items-center mb-[12px] gap-[12px]">
            <div class="flex gap-[6px] items-center flex-wrap">
                <span class="fd-mono bg-[#F5F5F5] text-[#171717] text-[12px] font-semibold px-[10px] py-[4px] rounded-[6px]">Soal <?= $index + 1 ?></span>
                <?php if ($isPg) : ?>
                <span class="fd-chip fd-chip-info">Pilihan Ganda</span>
                <?php else : ?>
                <span class="fd-chip fd-chip-purple">Essay</span>
                <?php endif; ?>
            </div>
            <div class="fd-mono text-[#525252] text-[12px] font-semibold px-[10px] py-[4px] rounded-[6px] bg-[#FAFAFA]">
                Bobot: <?= $q['weight'] ?>
            </div>
        </div>

        <p class="fd-h3 text-[16px] leading-[24px] text-[#171717] mb-[18px]"><?= e($q['question']) ?></p>

        <?php if ($hasImage && !empty($q['image_url'])) : ?>
        <div class="mb-[18px] rounded-[12px] overflow-hidden bg-[#FAFAFA]">
            <img src="<?= e($q['image_url']) ?>" alt="Ilustrasi Soal" class="w-full h-auto object-cover max-h-[300px]">
        </div>
        <?php endif; ?>

        <?php if ($isPg && !empty($q['options'])) : ?>
        <div class="flex flex-col gap-[12px]">
            <?php foreach ($q['options'] as $optKey => $option) : ?>
                <?php
                $checked = $userAnswer === $optKey;
                $radioClass = 'radio-custom';
                if ($isHistoryMode) {
                    if ($optKey === $q['correct_answer']) {
                        $radioClass = 'radio-correct';
                    } elseif ($checked && !$isCorrect) {
                        $radioClass = 'radio-wrong';
                    }
                }
                $isImageOption = $q['type'] === 'pg_options_image';
                ?>
            <label class="relative flex cursor-pointer group <?= $isHistoryMode ? 'pointer-events-none' : '' ?>">
                <input type="radio" name="q_<?= e($qId) ?>" value="<?= e($optKey) ?>" class="peer sr-only <?= $radioClass ?>" <?= $checked ? 'checked' : '' ?> <?= $isHistoryMode ? 'disabled' : 'required' ?>>
                <div class="w-full flex <?= $isImageOption ? 'flex-col items-start gap-[12px]' : 'items-center' ?> p-[14px] bg-white border border-[#E5E5E5] rounded-[12px] transition-all duration-150 <?= !$isHistoryMode ? 'hover:bg-[#FAFAFA] hover:border-[#A3A3A3]' : '' ?>">
                    <div class="flex items-center w-full gap-[8px]">
                        <div class="radio-outer w-[20px] h-[20px] rounded-full border-2 border-[#D4D4D4] bg-white flex items-center justify-center shrink-0 transition-colors">
                            <div class="radio-inner w-[12px] h-[12px] rounded-full bg-transparent transform scale-0 transition-transform duration-150"></div>
                        </div>
                        <span class="fd-body text-[#171717] <?= $isImageOption ? '' : 'flex-1' ?>">
                            <span class="font-semibold mr-[6px]"><?= e($optKey) ?>.</span>
                            <?php if (!$isImageOption) :
                                ?><?= e($option) ?><?php
                            endif; ?>
                        </span>
                        <?php if ($isHistoryMode && $optKey === $q['correct_answer']) : ?>
                        <span class="material-symbols-outlined text-[#16A34A] shrink-0 ml-auto">check_circle</span>
                        <?php elseif ($isHistoryMode && $checked && !$isCorrect) : ?>
                        <span class="material-symbols-outlined text-[#EF4444] shrink-0 ml-auto">cancel</span>
                        <?php endif; ?>
                    </div>
                    <?php if ($isImageOption) : ?>
                    <div class="pl-[28px] w-full mt-[6px]">
                        <img src="<?= e($option) ?>" alt="Opsi <?= e($optKey) ?>" class="w-full max-w-[200px] h-auto object-cover rounded-[8px] shadow-sm transition-transform duration-200 <?= !$isHistoryMode ? 'group-hover:scale-[1.02]' : '' ?>">
                    </div>
                    <?php endif; ?>
                </div>
            </label>
            <?php endforeach; ?>
        </div>
        <?php endif; ?>

        <?php if ($isEssay) : ?>
        <div class="mt-[6px]">
            <label for="quiz_q_<?= e($qId) ?>" class="sr-only">Jawaban essay</label>
            <textarea id="quiz_q_<?= e($qId) ?>" aria-label="Jawaban essay" name="q_<?= e($qId) ?>" rows="4" class="fd-textarea w-full resize-y" placeholder="Ketik jawaban essay Anda di sini..." <?= $isHistoryMode ? 'disabled' : 'required' ?>><?= e($userAnswer ?? '') ?></textarea>
            <?php if ($isHistoryMode && isset($historyAttempt['review_status'])) : ?>
            <div class="mt-[12px]">
                <span class="fd-chip <?= $historyAttempt['review_status'] === 'under_review' ? 'fd-chip-warning' : 'fd-chip-success' ?>">
                    <span class="material-symbols-outlined text-[16px]"><?= $historyAttempt['review_status'] === 'under_review' ? 'schedule' : 'verified' ?></span>
                    <span>Status: <?= $historyAttempt['review_status'] === 'under_review' ? 'Menunggu Penilaian (Under Review)' : 'Sudah Dinilai' ?></span>
                </span>
            </div>
            <?php endif; ?>
        </div>
        <?php endif; ?>
    </div>
    <?php endforeach; ?>

    <?php if (!$isHistoryMode) : ?>
    <div class="pt-[12px] pb-[24px]">
        <p class="dls-feature-note rounded-[12px] bg-[#FEF3C7] p-[14px] text-[13px] font-medium text-[#92400E]" role="status">Pengiriman dan penyimpanan jawaban belum tersedia. Jawaban pada halaman ini tidak akan tersimpan.</p>
    </div>
    <?php else : ?>
    <div class="pt-[12px] pb-[24px] flex justify-center">
        <a href="<?= $backUrl ?>" class="fd-btn fd-btn-secondary fd-btn-lg rounded-full">
            <span class="material-symbols-outlined text-[20px]">arrow_back</span>
            <span>Kembali ke Riwayat</span>
        </a>
    </div>
    <?php endif; ?>
</form>
<?php endif; ?>

