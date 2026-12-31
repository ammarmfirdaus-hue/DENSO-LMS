/**
 * Student Grades view controller: table search/filtering, pagination,
 * detail modal rendering, and evaluation score bar chart.
 */
(function () {
    'use strict';

    function esc(str) {
        return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function fmtDate(val) {
        if (!val) return '—';
        var d = new Date(val.replace(' ', 'T') + (val.includes('Z') ? '' : 'Z'));
        if (Number.isNaN(d.getTime())) return val;
        return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    function getEvalBadgeStyle(evalType) {
        if (evalType === 'Pretest') return 'background:#fef3c7;color:#92400e;';
        if (evalType === 'Quiz Modul') return 'background:#dbeafe;color:#b9141b;';
        return 'background:#fee2e2;color:#b9141b;';
    }

    function renderEvalRightPart(ev, released, passed, isPostTest) {
        if (released) {
            var formattedScore = Number(ev.score).toFixed(2).replace('.', ',');
            if (!isPostTest) {
                return '<div style="text-align:right;"><div style="font-family:ui-monospace,monospace;font-size:20px;font-weight:800;color:#2563eb;">'
                    + formattedScore
                    + '</div></div>';
            }
            var scoreColor = passed ? '#15803d' : '#d71920';
            var statusStyle = passed ? 'background:#dcfce7;color:#15803d;' : 'background:#fee2e2;color:#b9141b;';
            var statusLabel = passed ? 'Lulus KKM' : 'Belum KKM';
            return '<div style="text-align:right;"><div style="font-family:ui-monospace,monospace;font-size:20px;font-weight:800;color:' + scoreColor + ';">'
                + formattedScore
                + '</div><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;' + statusStyle + '">'
                + statusLabel + '</span></div>';
        }
        if (ev.has_attempt) {
            return '<span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;background:#fef3c7;color:#92400e;">Menunggu Penilaian</span>';
        }
        return '<span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;background:#f1f5f9;color:#64748b;">Belum Dikerjakan</span>';
    }

    function renderEvalCard(ev) {
        var released = Boolean(ev.score_released && ev.score !== null);
        var isPostTest = ev.eval_type !== 'Pretest' && ev.eval_type !== 'Quiz Modul';
        var passed = isPostTest && released && Number(ev.score) >= Number(ev.passing_score || 75);
        var badgeStyle = getEvalBadgeStyle(ev.eval_type);
        var rightPart = renderEvalRightPart(ev, released, passed, isPostTest);
        var fbHtml = released && ev.grader_feedback
            ? '<div class="sn-detail-note"><strong>Catatan Teacher/Admin:</strong> ' + esc(ev.grader_feedback) + '</div>'
            : '';
        var metaParts = [];
        if (isPostTest) metaParts.push('KKM: ' + esc(ev.passing_score));
        if (ev.submitted_at) metaParts.push('Dikirim: ' + esc(fmtDate(ev.submitted_at)));
        if (ev.released_at) metaParts.push('Dipublikasi: ' + esc(fmtDate(ev.released_at)));
        return '<div class="sn-detail-eval-card">'
            + '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">'
            + '<div style="min-width:0;flex:1;">'
            + '<span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:10.5px;font-weight:800;' + badgeStyle + '">' + esc(ev.eval_type) + '</span>'
            + '<div class="sn-detail-eval-title">' + esc(ev.quiz_title) + '</div>'
            + '<div class="sn-detail-eval-meta">' + metaParts.join(' · ') + '</div>'
            + '</div>'
            + rightPart
            + '</div>'
            + fbHtml
            + '</div>';
    }

    function renderEvaluationsHtml(evals) {
        if (!evals.length) {
            return '<div class="sn-detail-empty">Belum ada evaluasi (Pretest, Quiz Modul, atau Post Test) pada kursus ini.</div>';
        }
        return '<div style="display:flex;flex-direction:column;gap:10px;">' + evals.map(renderEvalCard).join('') + '</div>';
    }

    function initGradesTableAndModal() {
        var rows = Array.from(document.querySelectorAll('.grade-row'));
        var quickSearch = document.getElementById('nilaiQuickSearch');
        var tableSearch = document.getElementById('nilaiTableSearch');
        var catFilter = document.getElementById('nilaiCategoryFilter');
        var statusFilter = document.getElementById('nilaiStatusFilter');
        var pageSizeSelect = document.getElementById('pageSizeSelect');
        var pagContainer = document.getElementById('paginationContainer');
        var pageIndicator = document.getElementById('pageIndicator');
        var prevPageBtn = document.getElementById('prevPageBtn');
        var nextPageBtn = document.getElementById('nextPageBtn');
        var currentPage = 1;

        function getMatchedRows() {
            var q = (tableSearch?.value || quickSearch?.value || '').trim().toLocaleLowerCase('id');
            var cat = catFilter?.value || 'all';
            var st = statusFilter?.value || 'all';
            return rows.filter(function (r) {
                if (q && !(r.dataset.search || r.textContent.toLocaleLowerCase('id')).includes(q)) return false;
                if (cat !== 'all' && r.dataset.category !== cat) return false;
                if (st !== 'all' && r.dataset.status !== st) return false;
                return true;
            });
        }

        function render() {
            if (!rows.length) return;
            var matched = getMatchedRows();
            var emptyRow = document.getElementById('nilaiEmptyRow');
            var pageSize = Number(pageSizeSelect?.value) || 25;
            var totalPages = Math.ceil(matched.length / pageSize) || 1;
            if (currentPage > totalPages) currentPage = totalPages;
            if (currentPage < 1) currentPage = 1;
            var start = (currentPage - 1) * pageSize;
            var end = start + pageSize;
            rows.forEach(function (r) { r.style.display = 'none'; });
            matched.slice(start, end).forEach(function (r) { r.style.display = ''; });
            if (emptyRow) emptyRow.style.display = matched.length === 0 ? '' : 'none';
            if (matched.length > pageSize) {
                pagContainer?.classList.remove('hidden');
                if (pageIndicator) pageIndicator.textContent = 'Halaman ' + currentPage + ' dari ' + totalPages;
                if (prevPageBtn) prevPageBtn.disabled = currentPage === 1;
                if (nextPageBtn) nextPageBtn.disabled = currentPage === totalPages;
            } else {
                pagContainer?.classList.add('hidden');
            }
        }

        quickSearch?.addEventListener('input', function () {
            if (tableSearch) tableSearch.value = quickSearch.value;
            currentPage = 1;
            render();
        });
        tableSearch?.addEventListener('input', function () {
            if (quickSearch) quickSearch.value = tableSearch.value;
            currentPage = 1;
            render();
        });

        var triggerRender = function () {
            if (typeof window.dlsScheduleListSwap === 'function') {
                window.dlsScheduleListSwap(render, 110);
            } else {
                render();
            }
        };
        catFilter?.addEventListener('change', function () { currentPage = 1; triggerRender(); });
        statusFilter?.addEventListener('change', function () { currentPage = 1; triggerRender(); });
        pageSizeSelect?.addEventListener('change', function () { currentPage = 1; triggerRender(); });
        prevPageBtn?.addEventListener('click', function () {
            if (currentPage > 1) {
                currentPage--;
                triggerRender();
            }
        });
        nextPageBtn?.addEventListener('click', function () {
            var matched = getMatchedRows();
            var pageSize = Number(pageSizeSelect?.value) || 25;
            var totalPages = Math.ceil(matched.length / pageSize) || 1;
            if (currentPage < totalPages) {
                currentPage++;
                triggerRender();
            }
        });
        render();

        var modal = document.getElementById('gradeDetailModal');
        var mTitle = document.getElementById('gradeDetailTitle');
        var mCode = document.getElementById('gradeDetailCode');
        var mBody = document.getElementById('gradeDetailBody');
        var mOpenLink = document.getElementById('gradeDetailOpenLink');

        function closeModal() {
            modal?.classList.remove('is-open');
        }
        document.getElementById('gradeDetailCloseBtn')?.addEventListener('click', closeModal);
        document.getElementById('gradeDetailCloseFootBtn')?.addEventListener('click', closeModal);
        modal?.addEventListener('click', function (e) {
            if (e.target === modal) closeModal();
        });

        document.querySelectorAll('[data-open-grade-detail]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var info = null;
                try { info = JSON.parse(btn.dataset.openGradeDetail || '{}'); } catch { /* Ignore invalid JSON */ }
                if (!info) return;
                if (mCode) mCode.textContent = (info.course_code || '') + ' · ' + (info.category || 'Wajib');
                if (mTitle) mTitle.textContent = info.course_title || 'Detail Nilai Course';
                if (mOpenLink) mOpenLink.href = info.detail_url || '?route=/student/courses';

                var evals = Array.isArray(info.evaluations) ? info.evaluations : [];
                var evalHtml = renderEvaluationsHtml(evals);

                if (mBody) {
                    mBody.innerHTML =
                        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:16px;">' +
                            '<div class="sn-detail-stat">' +
                                '<div class="sn-detail-stat-label">Progres Materi</div>' +
                                '<div class="sn-detail-stat-val is-lg">' + Number(info.progress || 0) + '% (' + Number(info.completed_materials || 0) + '/' + Number(info.total_materials || 0) + ')</div>' +
                            '</div>' +
                            '<div class="sn-detail-stat">' +
                                '<div class="sn-detail-stat-label">Mulai Dibuka</div>' +
                                '<div class="sn-detail-stat-val">' + esc(fmtDate(info.opened_at)) + '</div>' +
                            '</div>' +
                            '<div class="sn-detail-stat">' +
                                '<div class="sn-detail-stat-label">Selesai Course</div>' +
                                '<div class="sn-detail-stat-val">' + esc(fmtDate(info.completed_at)) + '</div>' +
                            '</div>' +
                        '</div>' +
                        '<h4 class="sn-detail-section-title">Rincian Nilai Evaluasi (Pretest, Quiz Modul &amp; Post Test)</h4>' +
                        evalHtml;
                }
                modal?.classList.add('is-open');
            });
        });
    }

    function normalizeChartEntries(rawList) {
        if (!Array.isArray(rawList)) return [];
        return rawList.reduce(function (acc, item) {
            if (!item || typeof item !== 'object') return acc;
            var scoreNum = Number(item.score);
            if (!Number.isFinite(scoreNum)) return acc;
            var clampedScore = Math.round(Math.max(0, Math.min(100, scoreNum)) * 10) / 10;
            var rawKkm = item.kkm ?? item.passing_score ?? item.passing ?? 75;
            var kkmNum = Number(rawKkm);
            var safeKkm = (Number.isFinite(kkmNum) && kkmNum > 0 && kkmNum <= 100) ? Math.round(kkmNum * 10) / 10 : 75;
            var fullTitle = String(item.title || item.label || 'Evaluasi').trim();
            var shortLabel = String(item.label || fullTitle).trim();
            if (shortLabel.length > 22) shortLabel = shortLabel.slice(0, 20) + '…';
            acc.push({
                label: shortLabel,
                title: fullTitle,
                evalType: String(item.eval_type || '').trim(),
                score: clampedScore,
                kkm: safeKkm
            });
            return acc;
        }, []);
    }

    function fmtIdNumber(val) {
        return Number(val).toFixed(1).replace('.', ',');
    }

    function updateGradesChartSummary(entries) {
        var passed = 0;
        var below = 0;
        var sum = 0;
        var maxVal = null;
        entries.forEach(function (d) {
            if (d.score >= d.kkm) passed++;
            else below++;
            sum += d.score;
            if (maxVal === null || d.score > maxVal) maxVal = d.score;
        });
        var passedEl = document.querySelector('[data-chart-stat="passed"]');
        var belowEl = document.querySelector('[data-chart-stat="below"]');
        var avgEl = document.querySelector('[data-chart-stat="avg"]');
        var maxEl = document.querySelector('[data-chart-stat="max"]');
        if (passedEl) passedEl.textContent = String(passed);
        if (belowEl) belowEl.textContent = String(below);
        if (avgEl && entries.length) avgEl.textContent = fmtIdNumber(sum / entries.length);
        if (maxEl && maxVal !== null) maxEl.textContent = fmtIdNumber(maxVal);
    }

    function buildKkmThresholdPlugin(entries, isDark) {
        return {
            id: 'dlsKkmThresholdLine',
            afterDatasetsDraw: function (chart) {
                if (!entries.length || !chart.scales?.y || !chart.chartArea) return;
                var firstKkm = entries[0].kkm;
                var isUniform = entries.every(function (d) { return Math.abs(d.kkm - firstKkm) < 0.05; });
                if (!isUniform) return;
                var yPos = chart.scales.y.getPixelForValue(firstKkm);
                if (!Number.isFinite(yPos)) return;
                var ctx = chart.ctx;
                ctx.save();
                ctx.beginPath();
                ctx.setLineDash([5, 5]);
                ctx.lineWidth = 1.75;
                ctx.strokeStyle = isDark ? '#94a3b8' : '#64748b';
                ctx.moveTo(chart.chartArea.left, yPos);
                ctx.lineTo(chart.chartArea.right, yPos);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = isDark ? '#cbd5e1' : '#475569';
                ctx.font = '600 10px Inter, system-ui, sans-serif';
                ctx.textAlign = 'right';
                ctx.fillText('KKM ' + String(firstKkm).replace('.', ','), chart.chartArea.right - 4, yPos - 5);
                ctx.restore();
            }
        };
    }

    function initGradesChart() {
        var dataEl = document.getElementById('dlsGradesChartData');
        if (!dataEl) return;
        var parsed = null;
        try { parsed = JSON.parse(dataEl.textContent || '[]'); } catch { /* Ignore invalid chart JSON */ }
        var datasetsByMode = Array.isArray(parsed)
            ? { course: normalizeChartEntries(parsed), evaluation: [] }
            : {
                course: normalizeChartEntries(parsed?.course),
                evaluation: normalizeChartEntries(parsed?.evaluation)
            };
        var activeMode = datasetsByMode.course.length ? 'course' : 'evaluation';
        if (!datasetsByMode[activeMode].length) return;

        var gChart = null;
        function buildGradesChartDatasets(scoreData, isDark) {
            var green = isDark ? '#22c55e' : '#15803d';
            var amber = isDark ? '#d97706' : '#b45309';
            var hasUniformKkm = scoreData.every(function (d) { return Math.abs(d.kkm - scoreData[0].kkm) < 0.05; });
            var datasets = [
                {
                    label: 'Nilai',
                    data: scoreData.map(function (d) { return d.score; }),
                    backgroundColor: scoreData.map(function (d) { return d.score >= d.kkm ? green : amber; }),
                    borderRadius: 6,
                    maxBarThickness: 44
                }
            ];
            if (!hasUniformKkm) {
                var kkmColor = isDark ? '#94a3b8' : '#64748b';
                datasets.push({
                    type: 'line',
                    label: 'KKM',
                    data: scoreData.map(function (d) { return d.kkm; }),
                    borderColor: kkmColor,
                    borderWidth: 2,
                    borderDash: [5, 5],
                    pointRadius: 3,
                    pointBackgroundColor: kkmColor,
                    fill: false
                });
            }
            return datasets;
        }

        function buildGradesChartCallbacks(scoreData) {
            return {
                title: function (items) {
                    var i = items[0] ? items[0].dataIndex : 0;
                    var entry = scoreData[i];
                    if (!entry) return '';
                    return entry.evalType && activeMode === 'course'
                        ? entry.title + ' (' + entry.evalType + ')'
                        : entry.title;
                },
                label: function (ctx) {
                    var entry = scoreData[ctx.dataIndex];
                    if (!entry) return ctx.dataset.label + ': ' + ctx.parsed.y;
                    if (ctx.dataset.label === 'KKM') return 'Batas KKM: ' + fmtIdNumber(entry.kkm);
                    var diff = Math.round((entry.score - entry.kkm) * 10) / 10;
                    var sign = diff >= 0 ? '+' : '';
                    var status = entry.score >= entry.kkm ? 'Lulus KKM' : 'Di bawah KKM';
                    return [
                        'Nilai: ' + fmtIdNumber(entry.score),
                        'Batas KKM: ' + fmtIdNumber(entry.kkm) + ' (' + sign + fmtIdNumber(diff) + ' · ' + status + ')'
                    ];
                }
            };
        }

        function renderGradesChart() {
            if (typeof window.Chart !== 'function') return;
            var cv = document.getElementById('dlsGradesChart');
            if (!cv) return;
            var scoreData = datasetsByMode[activeMode];
            if (!scoreData.length) return;
            updateGradesChartSummary(scoreData);

            var isDark = document.documentElement.classList.contains('dark');
            var grid = isDark ? '#2a2a2a' : '#f0ede8';
            var muted = isDark ? '#8f8f8f' : '#666d75';
            var text = isDark ? '#ededed' : '#25292e';
            var chartDatasets = buildGradesChartDatasets(scoreData, isDark);

            if (gChart) gChart.destroy();
            var prevGradeChart = typeof window.Chart.getChart === 'function' ? window.Chart.getChart(cv) : null;
            if (prevGradeChart) prevGradeChart.destroy();
            gChart = new window.Chart(cv, {
                type: 'bar',
                data: {
                    labels: scoreData.map(function (d) { return d.label; }),
                    datasets: chartDatasets
                },
                plugins: [buildKkmThresholdPlugin(scoreData, isDark)],
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: isDark ? '#202020' : '#ffffff',
                            titleColor: text,
                            bodyColor: isDark ? '#b8b8b8' : '#475569',
                            borderColor: isDark ? '#3f3f3f' : '#e2dfda',
                            borderWidth: 1,
                            padding: 10,
                            callbacks: buildGradesChartCallbacks(scoreData)
                        }
                    },
                    scales: {
                        y: {
                            min: 0,
                            max: 100,
                            grid: { color: grid },
                            border: { display: false },
                            ticks: { color: muted, font: { size: 11 }, stepSize: 25 }
                        },
                        x: {
                            grid: { display: false },
                            border: { display: false },
                            ticks: { color: muted, font: { size: 11 } }
                        }
                    }
                }
            });
        }

        document.querySelectorAll('[data-grades-chart-mode]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var nextMode = btn.dataset.gradesChartMode;
                if (!nextMode || !datasetsByMode[nextMode]?.length || nextMode === activeMode) return;
                activeMode = nextMode;
                document.querySelectorAll('[data-grades-chart-mode]').forEach(function (b) {
                    var isActive = b.dataset.gradesChartMode === activeMode;
                    b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
                    b.className = isActive
                        ? 'rounded-md bg-white dark:bg-[#262626] px-2.5 py-1 text-[#25292e] dark:text-white shadow-2xs transition cursor-pointer'
                        : 'rounded-md px-2.5 py-1 text-[#666d75] dark:text-[#9ca3af] hover:text-[#25292e] dark:hover:text-white transition cursor-pointer';
                });
                renderGradesChart();
            });
        });

        if (typeof window.Chart === 'function') {
            renderGradesChart();
        } else {
            var tries = 0;
            if (window.__dlsGradesChartTimer) clearInterval(window.__dlsGradesChartTimer);
            window.__dlsGradesChartTimer = setInterval(function () {
                tries++;
                if (typeof window.Chart === 'function') {
                    clearInterval(window.__dlsGradesChartTimer);
                    window.__dlsGradesChartTimer = null;
                    renderGradesChart();
                } else if (tries > 100) {
                    clearInterval(window.__dlsGradesChartTimer);
                    window.__dlsGradesChartTimer = null;
                } else {
                    /* Continue waiting briefly for Chart bundle */
                }
            }, 100);
        }
        if (window.__dlsGradesThemeHandler) {
            window.removeEventListener('dls_theme_change', window.__dlsGradesThemeHandler);
        }
        window.__dlsGradesThemeHandler = renderGradesChart;
        window.addEventListener('dls_theme_change', renderGradesChart);
    }

    function boot() {
        initGradesTableAndModal();
        initGradesChart();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
}());

