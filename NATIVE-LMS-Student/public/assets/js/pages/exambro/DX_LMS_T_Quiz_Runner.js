/**
 * ExamBro quiz stepper, confirmation dialogs, toast feedback,
 * topbar height sync, and legacy evaluation leave-guard controller.
 */
(function () {
    'use strict';

    function readConfig() {
        var el = document.getElementById('dlsQuizConfig');
        if (!el) return {};
        try {
            return JSON.parse(el.textContent || '{}') || {};
        } catch {
            return {};
        }
    }

    function onDlsReady(fn) {
        if (window.DLS) fn(window.DLS);
        else window.addEventListener('DLSReady', function () { fn(window.DLS); }, { once: true });
    }

    function syncTopbarHeight() {
        var bar = document.getElementById('ebTopbar');
        if (bar) {
            document.documentElement.style.setProperty('--eb-topbar-h', bar.offsetHeight + 'px');
        }
    }

    function isCardAnswered(fs) {
        var type = fs.dataset.questionType;
        if (type === 'pg') return Boolean(fs.querySelector('input[type="radio"]:checked'));
        if (type === 'essay') {
            var ta = fs.querySelector('textarea');
            return Boolean(ta && ta.value.trim().length > 0);
        }
        if (type === 'file_upload') {
            var fi = fs.querySelector('input[type="file"]');
            return Boolean(fi && fi.files && fi.files.length > 0);
        }
        return false;
    }

    function initCourseQuizForm(cfg) {
        var form = document.getElementById('courseQuizForm');
        if (!form || !window.DlsQuizDrafts) return;

        var drafts = window.DlsQuizDrafts.create(String(cfg.draftKey || 'denso_quiz_draft_v1'));
        var cards = Array.from(form.querySelectorAll('fieldset[data-question-index]'));
        var total = cards.length;
        var topBadge = document.getElementById('examAnsweredBadge');
        var navText = document.getElementById('examNavProgressText');
        var progressFill = document.getElementById('examProgressFill');
        var prevBtn = document.getElementById('examPrevBtn');
        var nextBtn = document.getElementById('examNextBtn');
        var stepIndicator = document.getElementById('examStepIndicator');
        var currentStep = 1;
        var proctorApi = null;

        function showQuestion(stepNum, shouldScroll) {
            if (total === 0) return;
            currentStep = Math.max(1, Math.min(total, Number(stepNum) || 1));
            cards.forEach(function (fs) {
                var idx = Number(fs.dataset.questionIndex || 0);
                fs.classList.toggle('is-active', idx === currentStep);
            });
            form.querySelectorAll('[data-exam-nav]').forEach(function (btn) {
                var idx = Number(btn.dataset.examNav || 0);
                btn.classList.toggle('is-current', idx === currentStep);
            });
            if (stepIndicator) stepIndicator.textContent = 'Soal ' + currentStep + ' dari ' + total;
            if (prevBtn) prevBtn.disabled = currentStep <= 1;
            if (nextBtn) nextBtn.disabled = currentStep >= total;
            drafts.saveTextDraft(cards, currentStep);
            if (shouldScroll) {
                var activeCard = cards[currentStep - 1];
                if (activeCard) {
                    var rect = activeCard.getBoundingClientRect();
                    if (rect.top < 80 || rect.top > window.innerHeight * 0.6) {
                        activeCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                }
            }
        }

        function updateProgress() {
            var answered = 0;
            cards.forEach(function (fs) {
                var idx = fs.dataset.questionIndex;
                var ok = isCardAnswered(fs);
                if (ok) answered += 1;
                var navBtn = form.querySelector('[data-exam-nav="' + idx + '"]');
                if (navBtn) navBtn.classList.toggle('is-answered', ok);
                var clearWrap = fs.querySelector('[data-clear-wrap="' + idx + '"]');
                if (clearWrap) clearWrap.classList.toggle('is-visible', ok);
            });
            if (topBadge) topBadge.textContent = answered + ' / ' + total + ' Terjawab';
            if (navText) navText.textContent = answered + ' / ' + total;
            if (progressFill) progressFill.style.width = (total > 0 ? Math.round((answered / total) * 100) : 0) + '%';
        }

        if (prevBtn) prevBtn.addEventListener('click', function () { showQuestion(currentStep - 1, true); });
        if (nextBtn) nextBtn.addEventListener('click', function () { showQuestion(currentStep + 1, true); });
        form.querySelectorAll('[data-exam-nav]').forEach(function (btn) {
            btn.addEventListener('click', function () { showQuestion(Number(btn.dataset.examNav || 1), true); });
        });

        var confirmedSubmit = false;
        form.addEventListener('submit', function (e) {
            var autoFlagEl = document.getElementById('autoSubmitFlag');
            if ((autoFlagEl && autoFlagEl.value === '1') || confirmedSubmit) return;

            var unanswered = [];
            cards.forEach(function (fs) {
                if (!isCardAnswered(fs)) unanswered.push(Number(fs.dataset.questionIndex || 0));
            });
            if (unanswered.length > 0) {
                e.preventDefault();
                var firstMissing = unanswered[0];
                showQuestion(firstMissing, true);
                var msg = 'Masih ada ' + unanswered.length + ' soal yang belum dijawab (nomor: ' + unanswered.join(', ') + '). Sistem mengarahkan Anda ke Soal #' + firstMissing + '.';
                if (window.Swal) {
                    void window.Swal.fire({
                        icon: 'warning',
                        title: 'Jawaban Belum Lengkap',
                        text: msg,
                        confirmButtonText: 'Lengkapi Soal #' + firstMissing,
                        confirmButtonColor: '#d71920'
                    });
                } else {
                    window.alert(msg);
                }
                return;
            }

            e.preventDefault();
            onDlsReady(function (DLS) {
                void DLS.confirm({
                    title: 'Kirim Jawaban ' + (cfg.evalLabel || 'Evaluasi') + '?',
                    text: 'Pastikan seluruh jawaban sudah diperiksa. ' + (cfg.evalLabel || 'Evaluasi') + ' hanya dapat dikerjakan satu kali.',
                    confirmText: 'Ya, Kirim Sekarang',
                    cancelText: 'Periksa Lagi',
                    icon: 'question'
                }).then(function (ok) {
                    if (ok) {
                        confirmedSubmit = true;
                        form.dataset.confirmedSubmit = '1';
                        if (typeof form.requestSubmit === 'function') form.requestSubmit();
                        else form.submit();
                    }
                });
            });
        });

        form.querySelectorAll('[data-clear-question]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var idx = btn.dataset.clearQuestion;
                var fs = form.querySelector('fieldset[data-question-index="' + idx + '"]');
                if (!fs) return;
                var type = fs.dataset.questionType;
                if (type === 'pg') {
                    fs.querySelectorAll('input[type="radio"]').forEach(function (r) { r.checked = false; });
                } else if (type === 'essay') {
                    var ta = fs.querySelector('textarea');
                    if (ta) ta.value = '';
                } else if (type === 'file_upload') {
                    var fi = fs.querySelector('input[type="file"]');
                    if (fi) {
                        fi.value = '';
                        drafts.renderFilePreview(fi, null);
                        void drafts.idbSetFile(fi.name, null);
                    }
                } else {
                    // Other question types do not hold clearable client inputs.
                }
                drafts.saveTextDraft(cards, currentStep);
                updateProgress();
            });
        });

        if (window.DlsQuizProctoring) {
            if (cfg.isStrictExam) {
                proctorApi = window.DlsQuizProctoring.initStrict(form, cfg);
            }
            window.DlsQuizProctoring.initCountdown(function () {
                if (proctorApi && typeof proctorApi.triggerAutoSubmit === 'function') {
                    proctorApi.triggerAutoSubmit();
                }
            });
        }

        form.addEventListener('change', function (e) {
            var target = e.target;
            if (target && target.type === 'file' && target.dataset.filePreviewTarget) {
                var file = target.files && target.files[0];
                drafts.renderFilePreview(target, file || null);
                void drafts.idbSetFile(target.name, file || null);
            }
            drafts.saveTextDraft(cards, currentStep);
            updateProgress();
        });
        form.addEventListener('input', function () {
            drafts.saveTextDraft(cards, currentStep);
            updateProgress();
        });

        if (cfg.quizError) {
            form.reset();
            form.querySelectorAll('input[type="radio"]').forEach(function (el) { el.checked = false; });
            form.querySelectorAll('textarea').forEach(function (el) { el.value = ''; });
            form.querySelectorAll('input[type="file"]').forEach(function (el) {
                el.value = '';
                drafts.renderFilePreview(el, null);
            });
            void drafts.clearAllDraftData();
            showQuestion(1, false);
            updateProgress();
        } else {
            void drafts.restoreDraft(form, cards, function (restoredStep) {
                showQuestion(restoredStep, false);
                updateProgress();
            });
        }

        window.addEventListener('pageshow', function (event) {
            if (event.persisted) window.location.reload();
        });
    }

    function initLegacyQuizGuard(cfg) {
        if (cfg.isHistoryMode || !document.getElementById('quizForm')) return;
        var formSubmitting = false;

        window.addEventListener('beforeunload', function (e) {
            var hasAnswers = document.querySelector('#quizForm input:checked, #quizForm textarea:not(:placeholder-shown)');
            if (!formSubmitting && hasAnswers) {
                e.preventDefault();
                e.returnValue = '';
            }
        });

        document.addEventListener('click', function (e) {
            var link = e.target && e.target.closest ? e.target.closest('a') : null;
            var hasAnswers = document.querySelector('#quizForm input:checked, #quizForm textarea:not(:placeholder-shown)');
            if (link && link.href && !link.href.includes('#') && link.target !== '_blank' && hasAnswers && !formSubmitting) {
                e.preventDefault();
                if (window.DLS && window.DLS.confirm) {
                    void window.DLS.confirm({
                        title: 'Yakin Ingin Meninggalkan Kuis?',
                        text: 'Jawaban yang belum disubmit akan hilang jika Anda meninggalkan halaman ini.',
                        icon: 'warning',
                        confirmText: 'Ya, Tinggalkan Kuis',
                        cancelText: 'Tetap Lanjutkan Kuis',
                        danger: true
                    }).then(function (confirmed) {
                        if (confirmed) {
                            formSubmitting = true;
                            window.location.href = link.href;
                        }
                    });
                } else if (window.Swal) {
                    void window.Swal.fire({
                        title: 'Yakin Ingin Keluar?',
                        text: 'Jawaban yang belum tersimpan akan hilang jika Anda meninggalkan halaman ini.',
                        icon: 'warning',
                        showCancelButton: true,
                        confirmButtonColor: '#d71920',
                        cancelButtonColor: '#64748b',
                        confirmButtonText: 'Ya, Keluar',
                        cancelButtonText: 'Tetap Disini'
                    }).then(function (result) {
                        if (result.isConfirmed) {
                            formSubmitting = true;
                            window.location.href = link.href;
                        }
                    });
                } else {
                    // No confirmation modal helper available; keep default click prevention.
                }
            }
        });

        window.submitQuiz = function (e) {
            e.preventDefault();
            if (window.DLS && window.DLS.info) {
                window.DLS.info(
                    'Pengiriman Kuis Tersimpan',
                    'Kuis Anda telah direkam. Seluruh hasil evaluasi akan diproses dan sinkron ke dashboard kemajuan belajar Anda.'
                );
            } else if (window.Swal) {
                void window.Swal.fire({
                    icon: 'info',
                    title: 'Pengiriman Kuis Diproses',
                    text: 'Jawaban kuis Anda telah dicatat dalam sesi pembelajaran ini.',
                    confirmButtonColor: '#d71920'
                });
            } else {
                // No dialog library loaded; ignore visual confirmation.
            }
        };
    }

    function initNotifications(cfg) {
        if (cfg.hasAttempt && window.DlsQuizDrafts) {
            window.DlsQuizDrafts.create(String(cfg.draftKey || '')).clearCompletedAttemptDrafts();
        }
        if (cfg.quizError) {
            onDlsReady(function (DLS) {
                DLS.error('Gagal Memproses Quiz', String(cfg.quizError));
            });
        } else if (cfg.submittedToast && cfg.hasAttempt) {
            onDlsReady(function (DLS) {
                if (cfg.attemptReleased) {
                    if (cfg.isPostTest === false) {
                        DLS.info(
                            (cfg.evalLabel || 'Evaluasi') + ' Berhasil Dikirim',
                            'Skor Anda: ' + String(cfg.scoreFormatted || '') + '.'
                        );
                    } else {
                        var fn = cfg.attemptPassed ? 'success' : 'info';
                        DLS[fn](
                            cfg.attemptPassed ? 'Selamat! ' + (cfg.evalLabel || 'Evaluasi') + ' Lulus' : (cfg.evalLabel || 'Evaluasi') + ' Berhasil Dikirim',
                            'Skor Anda: ' + String(cfg.scoreFormatted || '') + '. ' + (cfg.attemptPassed ? 'Nilai memenuhi standar kelulusan.' : 'Belum mencapai nilai kelulusan.')
                        );
                    }
                } else {
                    DLS.success(
                        (cfg.evalLabel || 'Evaluasi') + ' Berhasil Dikirim',
                        'Jawaban Anda telah tersimpan dan sedang menunggu koreksi serta publikasi nilai oleh Teacher / Admin.'
                    );
                }
                try {
                    var url = new URL(window.location.href);
                    url.searchParams.delete('submitted');
                    window.history.replaceState({}, '', url.toString());
                } catch {
                    // Ignore URL history replacement errors.
                }
            });
        } else {
            // No quiz error or submission toast to show on load.
        }
    }

    function boot() {
        syncTopbarHeight();
        var cfg = readConfig();
        initCourseQuizForm(cfg);
        initLegacyQuizGuard(cfg);
        initNotifications(cfg);
    }

    window.addEventListener('resize', syncTopbarHeight);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
}());

