/**
 * Student Dashboard interaction controller: course status filter tabs,
 * live search, weekly schedule picker, and KPI stat detail modal.
 */
(function () {
    'use strict';

    function escHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function statusLabel(st) {
        if (st === 'selesai') {
            return {
                text: 'Selesai',
                cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400',
                bar: 'bg-[#15803d] dark:bg-[#22c55e]'
            };
        }
        if (st === 'berjalan') {
            return {
                text: 'Berjalan',
                cls: 'bg-[#e8eef5] text-[#2c5282] dark:bg-blue-950/40 dark:text-[#5b8fd9]',
                bar: 'bg-[#2c5282] dark:bg-[#5b8fd9]'
            };
        }
        return {
            text: 'Belum Mulai',
            cls: 'bg-[#f3f1ee] text-[#666d75] dark:bg-[#2a2a2a] dark:text-[#b8b8b8]',
            bar: 'bg-[#94a3b8]'
        };
    }

    function renderCourseRows(list, emptyMsg) {
        if (!list.length) {
            return '<div class="rounded-lg border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] p-6 text-center text-xs text-[#666d75] dark:text-[#8f8f8f]">' + escHtml(emptyMsg) + '</div>';
        }
        return '<div class="divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e] rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] overflow-hidden">' +
            list.map(function (c) {
                var sm = statusLabel(c.status);
                return '<a href="' + escHtml(c.url || '?route=/student/courses') + '" class="flex items-center gap-3 bg-white dark:bg-[#1a1a1a] p-3.5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">' +
                    '<div class="min-w-0 flex-1">' +
                        '<div class="flex items-center gap-2 mb-1">' +
                            '<span class="rounded px-1.5 py-0.5 text-[10px] font-semibold ' + sm.cls + '">' + escHtml(sm.text) + '</span>' +
                            '<span class="text-[10.5px] text-[#666d75] dark:text-[#8f8f8f]">' + escHtml(c.category || 'Wajib') + '</span>' +
                        '</div>' +
                        '<p class="truncate text-sm font-semibold text-[#25292e] dark:text-[#ededed]">' + escHtml(c.title) + '</p>' +
                        '<div class="mt-1.5 flex items-center gap-2">' +
                            '<div class="h-1.5 flex-1 rounded-full bg-[#f3f1ee] dark:bg-[#2e2e2e] overflow-hidden"><div class="h-full rounded-full ' + sm.bar + '" style="width:' + Number(c.progress || 0) + '%"></div></div>' +
                            '<span class="text-[11px] font-semibold tabular-nums text-[#25292e] dark:text-[#ededed]">' + Number(c.progress || 0) + '%</span>' +
                        '</div>' +
                    '</div>' +
                    '<span class="material-symbols-outlined text-[18px] text-[#666d75] dark:text-[#8f8f8f] shrink-0" aria-hidden="true">chevron_right</span>' +
                '</a>';
            }).join('') +
        '</div>';
    }

    function readConfig() {
        var el = document.getElementById('dlsDashboardConfig');
        if (!el) return { courses: [], summary: {} };
        try {
            var parsed = JSON.parse(el.textContent || '{}');
            return {
                courses: Array.isArray(parsed.courses) ? parsed.courses : [],
                summary: parsed.summary || {}
            };
        } catch {
            // Ignore malformed dashboard JSON config.
            return { courses: [], summary: {} };
        }
    }

    function initDashboardInteractions() {
        var cfg = readConfig();
        var courseData = cfg.courses;
        var summary = cfg.summary;

        var dashFilter = 'all';
        var dashSearch = document.getElementById('dashCourseSearch');
        var dashEmpty = document.getElementById('dashCourseEmpty');
        var dashRows = Array.prototype.slice.call(document.querySelectorAll('[data-dash-row]'));
        var dashTabs = Array.prototype.slice.call(document.querySelectorAll('[data-dash-filter]'));

        function applyDashFilter() {
            var q = (dashSearch ? dashSearch.value : '').trim().toLowerCase();
            var visible = 0;
            dashRows.forEach(function (row) {
                var okStatus = dashFilter === 'all' || row.getAttribute('data-status') === dashFilter;
                var okText = !q || (row.getAttribute('data-title') || '').indexOf(q) !== -1;
                var show = okStatus && okText;
                row.style.display = show ? '' : 'none';
                if (show) visible++;
            });
            if (dashEmpty) dashEmpty.classList.toggle('hidden', visible > 0 || !dashRows.length);
            dashTabs.forEach(function (tab) {
                var active = tab.getAttribute('data-dash-filter') === dashFilter;
                tab.setAttribute('aria-selected', active ? 'true' : 'false');
                tab.className = active
                    ? 'shrink-0 whitespace-nowrap rounded-lg bg-[#d71920] px-2.5 py-1.5 text-[11.5px] sm:text-xs font-semibold text-white cursor-pointer transition'
                    : 'shrink-0 whitespace-nowrap rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#222222] px-2.5 py-1.5 text-[11.5px] sm:text-xs font-semibold text-[#666d75] dark:text-[#b8b8b8] hover:text-[#25292e] dark:hover:text-[#ededed] cursor-pointer transition';
            });
        }

        window.dlsSetDashFilter = function (status, scrollToList) {
            dashFilter = status || 'all';
            applyDashFilter();
            if (scrollToList) {
                var sec = document.getElementById('dashCourseListSection');
                if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        };

        dashTabs.forEach(function (tab) {
            tab.addEventListener('click', function () {
                window.dlsSetDashFilter(tab.getAttribute('data-dash-filter') || 'all', false);
            });
        });
        if (dashSearch) dashSearch.addEventListener('input', applyDashFilter);
        var dashReset = document.getElementById('dashCourseResetBtn');
        if (dashReset) {
            dashReset.addEventListener('click', function () {
                if (dashSearch) dashSearch.value = '';
                window.dlsSetDashFilter('all', false);
            });
        }

        var dayBtns = Array.prototype.slice.call(document.querySelectorAll('#dashWeekPicker button'));
        var dayNote = document.getElementById('dashDayNote');
        dayBtns.forEach(function (btn) {
            btn.addEventListener('click', function () {
                dayBtns.forEach(function (b) {
                    var active = b === btn;
                    b.className = active
                        ? 'flex flex-col items-center rounded-lg py-2 cursor-pointer transition bg-[#d71920] text-white'
                        : 'flex flex-col items-center rounded-lg py-2 cursor-pointer transition bg-[#f8f7f5] dark:bg-[#242424] text-[#666d75] dark:text-slate-400 hover:border-[#d71920]';
                    var numSpan = b.querySelector('span:last-child');
                    if (numSpan) {
                        numSpan.className = active
                            ? 'mt-0.5 text-sm font-bold tabular-nums text-white'
                            : 'mt-0.5 text-sm font-bold tabular-nums text-[#25292e] dark:text-slate-200';
                    }
                });
                if (dayNote) {
                    var isToday = btn.getAttribute('data-day-today') === '1';
                    var lbl = btn.getAttribute('data-day-label') || '';
                    dayNote.innerHTML = isToday
                        ? 'Hari ini: <strong class="font-semibold text-[#25292e] dark:text-[#ededed]">' + Number(summary.activeCount || 0) + ' course aktif</strong> &middot; ' + Number(summary.doneModules || 0) + '/' + Number(summary.totalModules || 0) + ' modul selesai.'
                        : '<strong class="font-semibold text-[#25292e] dark:text-[#ededed]">' + escHtml(lbl) + '</strong> &middot; Progres total saat ini ' + Number(summary.overallPct || 0) + '%.';
                }
            });
        });

        var statModal = document.getElementById('dlsStatDetailModal');
        var statTitle = document.getElementById('dlsStatModalTitle');
        var statSub = document.getElementById('dlsStatModalSub');
        var statBody = document.getElementById('dlsStatModalBody');
        var statCta = document.getElementById('dlsStatModalCta');
        var statFilterBtn = document.getElementById('dlsStatModalFilterBtn');
        var statCloseBtn = document.getElementById('dlsStatModalClose');
        var activeCountVal = Number(summary.activeCount || 0);
        var completedCountVal = Number(summary.completedCount || 0);
        var avgScoreVal = String(summary.avgScore || '—');
        var certCountVal = Number(summary.certCount || 0);
        var pendingFilterStatus = '';

        function closeStatModal() {
            if (!statModal) return;
            statModal.classList.add('hidden');
            statModal.classList.remove('flex');
            statModal.setAttribute('aria-hidden', 'true');
            document.body.style.overflow = '';
        }

        function resolveCourseCtaText(payload) {
            if (payload.status === 'selesai') return 'Lihat Detail Course';
            return payload.progress > 0 ? 'Lanjutkan Belajar' : 'Mulai Course';
        }

        function buildCourseStatContent(payload) {
            var sm = statusLabel(payload.status);
            var pct = Number(payload.progress || 0);
            return {
                title: payload.title || 'Detail Course',
                sub: (payload.category || 'Wajib') + ' · Ringkasan progres belajar',
                body:
                    '<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] p-4 space-y-3">' +
                        '<div class="flex items-center justify-between gap-2">' +
                            '<span class="inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold ' + sm.cls + '">' + escHtml(sm.text) + '</span>' +
                            '<span class="text-2xl font-bold tabular-nums text-[#25292e] dark:text-[#ededed]">' + pct + '%</span>' +
                        '</div>' +
                        '<div class="h-2 w-full rounded-full bg-[#e2dfda] dark:bg-[#2e2e2e] overflow-hidden">' +
                            '<div class="h-full rounded-full ' + sm.bar + '" style="width:' + pct + '%"></div>' +
                        '</div>' +
                        '<p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">' + Number(payload.done || 0) + ' dari ' + Number(payload.total || 0) + ' modul selesai</p>' +
                    '</div>',
                ctaText: resolveCourseCtaText(payload),
                ctaHref: payload.url || '?route=/student/courses',
                filterStatus: ''
            };
        }

        function buildActiveStatContent(kind) {
            var activeList = kind === 'active'
                ? courseData.filter(function (c) { return c.status !== 'selesai'; })
                : courseData.filter(function (c) { return c.status === 'berjalan'; });
            return {
                title: kind === 'active' ? 'Course Aktif' : 'Sedang Berjalan',
                sub: (kind === 'active' ? activeCountVal : activeList.length) + ' course dalam daftar belajarmu',
                body: renderCourseRows(activeList, 'Tidak ada course yang sedang berjalan saat ini.'),
                ctaText: 'Buka Course Saya',
                ctaHref: '?route=/student/courses',
                filterStatus: 'berjalan'
            };
        }

        function buildAvgScoreStatContent() {
            var scoreNote = avgScoreVal === '—'
                ? 'Nilai akan terhitung otomatis setelah evaluasi dipublikasikan.'
                : 'Dihitung dari evaluasi yang telah dipublikasikan.';
            return {
                title: 'Rata-Rata Nilai',
                sub: 'Ringkasan capaian evaluasi & Post Test',
                body:
                    '<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] p-5 text-center space-y-1.5">' +
                        '<p class="text-xs font-medium text-[#666d75] dark:text-[#8f8f8f]">Skor Rata-Rata Saat Ini</p>' +
                        '<p class="text-3xl font-bold tabular-nums text-[#25292e] dark:text-[#ededed]">' + escHtml(avgScoreVal) + '</p>' +
                        '<p class="text-xs text-[#666d75] dark:text-[#8f8f8f]">' + scoreNote + '</p>' +
                    '</div>',
                ctaText: 'Buka Nilai & Evaluasi',
                ctaHref: '?route=/student/nilai',
                filterStatus: ''
            };
        }

        function buildCertificatesStatContent() {
            var certCourses = courseData.filter(function (c) { return c.status === 'selesai'; });
            var certBody = certCountVal > 0
                ? renderCourseRows(certCourses, 'Sertifikat dapat diunduh dari halaman Riwayat & Sertifikat.')
                : '<div class="rounded-lg border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] p-6 text-center text-xs text-[#666d75] dark:text-[#8f8f8f]">Belum ada sertifikat. Selesaikan course dan lulus Post Test untuk memperoleh sertifikat.</div>';
            return {
                title: 'Sertifikat Diperoleh',
                sub: certCountVal + ' sertifikat tersedia',
                body: certBody,
                ctaText: 'Buka Riwayat & Sertifikat',
                ctaHref: '?route=/student/riwayat',
                filterStatus: ''
            };
        }

        function buildStatModalContent(kind, payload) {
            if (kind === 'course' && payload) {
                return buildCourseStatContent(payload);
            }
            if (kind === 'status_selesai' || kind === 'completed') {
                var doneList = courseData.filter(function (c) { return c.status === 'selesai'; });
                return {
                    title: 'Course Selesai',
                    sub: completedCountVal + ' course telah tuntas',
                    body: renderCourseRows(doneList, 'Belum ada course yang selesai. Lanjutkan belajarmu untuk menuntaskan modul.'),
                    ctaText: 'Lihat Riwayat & Sertifikat',
                    ctaHref: '?route=/student/riwayat',
                    filterStatus: 'selesai'
                };
            }
            if (kind === 'status_berjalan' || kind === 'active') {
                return buildActiveStatContent(kind);
            }
            if (kind === 'status_belum') {
                var notStartedList = courseData.filter(function (c) { return c.status === 'belum'; });
                return {
                    title: 'Belum Dimulai',
                    sub: notStartedList.length + ' course siap untuk dimulai',
                    body: renderCourseRows(notStartedList, 'Semua course sudah kamu mulai.'),
                    ctaText: 'Buka Course Saya',
                    ctaHref: '?route=/student/courses',
                    filterStatus: 'belum'
                };
            }
            if (kind === 'avg_score') {
                return buildAvgScoreStatContent();
            }
            if (kind === 'certificates') {
                return buildCertificatesStatContent();
            }
            return null;
        }

        window.dlsOpenStatModal = function (kind, payload) {
            if (!statModal || !statTitle || !statSub || !statBody || !statCta || !statFilterBtn) return;
            var content = buildStatModalContent(kind, payload);
            pendingFilterStatus = content ? content.filterStatus : '';
            statFilterBtn.classList.toggle('hidden', !pendingFilterStatus);
            if (content) {
                statTitle.textContent = content.title;
                statSub.textContent = content.sub;
                statBody.innerHTML = content.body;
                statCta.textContent = content.ctaText;
                statCta.setAttribute('href', content.ctaHref);
            }

            statModal.classList.remove('hidden');
            statModal.classList.add('flex');
            statModal.setAttribute('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';
        };

        document.querySelectorAll('[data-stat-detail]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                window.dlsOpenStatModal(btn.getAttribute('data-stat-detail'));
            });
        });

        statCloseBtn?.addEventListener('click', closeStatModal);
        statModal?.addEventListener('click', function (e) {
            if (e.target === statModal) closeStatModal();
        });
        statFilterBtn?.addEventListener('click', function () {
            var st = pendingFilterStatus;
            closeStatModal();
            if (st && typeof window.dlsSetDashFilter === 'function') {
                window.dlsSetDashFilter(st, true);
            }
        });
        if (window.__dlsDashEscHandler) {
            document.removeEventListener('keydown', window.__dlsDashEscHandler);
        }
        window.__dlsDashEscHandler = function (e) {
            if (e.key === 'Escape' && statModal && !statModal.classList.contains('hidden')) {
                closeStatModal();
            }
        };
        document.addEventListener('keydown', window.__dlsDashEscHandler);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDashboardInteractions);
    } else {
        initDashboardInteractions();
    }
}());

