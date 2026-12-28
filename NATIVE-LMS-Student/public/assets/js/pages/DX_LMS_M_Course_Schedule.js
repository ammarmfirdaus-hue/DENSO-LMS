/**
 * Student Courses Schedule & Calendar modal controller: summary KPIs,
 * multi-day spanning calendar bars, timeline cards, and tab filters.
 */
(function () {
    'use strict';

    function readScheduleItems() {
        var el = document.getElementById('dlsCourseScheduleData');
        if (!el) return [];
        try {
            var parsed = JSON.parse(el.textContent || '[]');
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            // Ignore malformed schedule JSON and fall back to empty list.
            return [];
        }
    }

    function initScheduleModal() {
        var scheduleCourses = readScheduleItems();
        var modal = document.getElementById('courseScheduleModal');
        var openBtn = document.getElementById('btnOpenCourseSchedule');
        var closeBtn = document.getElementById('btnCloseCourseSchedule');
        var summaryStrip = document.getElementById('scheduleSummaryStrip');
        var monthLabel = document.getElementById('scheduleMonthLabel');
        var calGrid = document.getElementById('scheduleCalendarGrid');
        var listEl = document.getElementById('scheduleCourseList');
        var filterNote = document.getElementById('scheduleFilterNote');
        var resetDayBtn = document.getElementById('scheduleResetDay');
        var prevBtn = document.getElementById('schedulePrevMonth');
        var nextBtn = document.getElementById('scheduleNextMonth');
        var todayBtn = document.getElementById('scheduleTodayBtn');
        var btnViewCal = document.getElementById('btnViewCalendar');
        var btnViewTime = document.getElementById('btnViewTimeline');
        var calViewWrap = document.getElementById('scheduleCalendarView');
        var tabBtns = Array.from(document.querySelectorAll('.sched-tab'));

        if (!modal || !openBtn) return;

        var isEn = !!(window.DLS_I18N && window.DLS_I18N.locale === 'en');
        var MONTHS_ID = isEn
            ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
            : ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        var BAR_COLORS = ['#4f46e5', '#0d9488', '#d97706', '#d71920', '#d71920', '#059669', '#7c3aed'];
        var now = new Date();
        var todayIso = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
        var viewYear = now.getFullYear();
        var viewMonth = now.getMonth();
        var selectedDate = null;
        var selectedCourseId = null;
        var activeTab = 'all';

        function toIso(d) {
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        }

        function formatIdDate(iso) {
            if (!iso) return '—';
            var parts = String(iso).split('-').map(Number);
            if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
            var d = new Date(parts[0], parts[1] - 1, parts[2]);
            return d.toLocaleDateString(isEn ? 'en-US' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
        }

        function daysDiffFromToday(iso) {
            if (!iso) return null;
            var parts = String(iso).split('-').map(Number);
            var target = new Date(parts[0], parts[1] - 1, parts[2]);
            var base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            return Math.round((target - base) / 86400000);
        }

        function esc(str) {
            var div = document.createElement('div');
            div.textContent = String(str ?? '');
            return div.innerHTML;
        }

        function renderSummary() {
            var activeCount = scheduleCourses.filter(function (c) { return c.status === 'sedang_dipelajari'; }).length;
            var pendingCount = scheduleCourses.filter(function (c) { return c.status === 'belum_dimulai'; }).length;
            var doneCount = scheduleCourses.filter(function (c) { return c.status === 'selesai'; }).length;
            var upcoming = scheduleCourses
                .filter(function (c) { return c.status !== 'selesai' && c.deadline >= todayIso; })
                .sort(function (a, b) { return a.deadline.localeCompare(b.deadline); })[0];
            var emptyDeadlineText = isEn ? 'None' : 'Tidak ada';
            var nearestDeadlineText = upcoming ? esc(formatIdDate(upcoming.deadline)) : emptyDeadlineText;

            if (!summaryStrip) return;
            summaryStrip.innerHTML =
                '<div class="sched-stat-card"><p class="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">' + (isEn ? 'In Progress' : 'Sedang Berjalan') + '</p><p class="mt-0.5 text-base font-bold text-amber-600">' + activeCount + (isEn ? ' Courses' : ' Course') + '</p></div>' +
                '<div class="sched-stat-card"><p class="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">' + (isEn ? 'Not Started' : 'Belum Dimulai') + '</p><p class="mt-0.5 text-base font-bold">' + pendingCount + (isEn ? ' Courses' : ' Course') + '</p></div>' +
                '<div class="sched-stat-card"><p class="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">' + (isEn ? 'Completed' : 'Selesai') + '</p><p class="mt-0.5 text-base font-bold text-emerald-600">' + doneCount + (isEn ? ' Courses' : ' Course') + '</p></div>' +
                '<div class="sched-stat-card"><p class="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">' + (isEn ? 'Nearest Deadline' : 'Deadline Terdekat') + '</p><p class="mt-0.5 truncate text-xs font-bold text-[#d71920]">' + nearestDeadlineText + '</p></div>';
        }

        function renderCalendar() {
            if (!calGrid || !monthLabel) return;
            monthLabel.textContent = MONTHS_ID[viewMonth] + ' ' + viewYear;
            var firstOfMonth = new Date(viewYear, viewMonth, 1);
            var startGridDate = new Date(viewYear, viewMonth, 1 - firstOfMonth.getDay());
            var lastOfMonth = new Date(viewYear, viewMonth + 1, 0);
            var totalCells = Math.ceil((firstOfMonth.getDay() + lastOfMonth.getDate()) / 7) * 7;

            var visibleCourses = (activeTab === 'all'
                ? scheduleCourses
                : scheduleCourses.filter(function (c) { return c.status === activeTab; })
            ).map(function (c, idx) {
                return Object.assign({}, c, { barColor: BAR_COLORS[idx % BAR_COLORS.length] });
            });

            var html = '';
            for (var w = 0; w < totalCells; w += 7) {
                var weekDays = [];
                for (var d = 0; d < 7; d++) {
                    var cur = new Date(startGridDate.getFullYear(), startGridDate.getMonth(), startGridDate.getDate() + w + d);
                    weekDays.push({
                        iso: toIso(cur),
                        dayNum: cur.getDate(),
                        isOutside: cur.getMonth() !== viewMonth
                    });
                }
                var weekStart = weekDays[0].iso;
                var weekEnd = weekDays[6].iso;

                var bgHtml = weekDays.map(function (wd) {
                    var cls = [
                        'sched-day-cell',
                        wd.isOutside ? 'is-outside' : '',
                        wd.iso === todayIso ? 'is-today' : '',
                        wd.iso === selectedDate ? 'is-selected' : ''
                    ].filter(Boolean).join(' ');
                    return '<div class="' + cls + '" data-cal-date="' + wd.iso + '">' + wd.dayNum + '</div>';
                }).join('');

                var weekCourses = visibleCourses.filter(function (c) {
                    return c.start_date <= weekEnd && c.deadline >= weekStart;
                });
                var lanesHtml = weekCourses.slice(0, 3).map(function (c) {
                    var startIdx = Math.max(0, weekDays.findIndex(function (wd) { return wd.iso >= c.start_date; }));
                    var endIdx = 6;
                    for (var i = 6; i >= 0; i--) {
                        if (weekDays[i].iso <= c.deadline) { endIdx = i; break; }
                    }
                    var span = Math.max(1, endIdx - startIdx + 1);
                    var startsInWeek = c.start_date >= weekStart;
                    var endsInWeek = c.deadline <= weekEnd;
                    var radius = (startsInWeek ? '6px' : '0') + ' ' + (endsInWeek ? '6px' : '0') + ' ' + (endsInWeek ? '6px' : '0') + ' ' + (startsInWeek ? '6px' : '0');
                    var activeRing = selectedCourseId === c.id ? 'outline:2px solid #ffffff;outline-offset:-2px;' : '';
                    return '<div class="sched-event-lane">' +
                        '<button type="button" data-cal-course="' + esc(c.id) + '" data-dls-action-ignore="true" class="sched-event-bar" style="grid-column:' + (startIdx + 1) + ' / span ' + span + ';background:' + c.barColor + ';border-radius:' + radius + ';' + activeRing + '" title="' + esc(c.title) + ' (' + c.progress + '%)">' +
                            '<span style="overflow:hidden;text-overflow:ellipsis;">' + esc(c.title) + '</span>' +
                            '<span style="opacity:0.9;font-size:10px;shrink:0;">' + c.progress + '%</span>' +
                        '</button>' +
                    '</div>';
                }).join('');

                var extraCount = weekCourses.length > 3
                    ? '<div style="padding:0 8px;font-size:10px;font-weight:600;color:#64748b;">+' + (weekCourses.length - 3) + ' course lainnya</div>'
                    : '';

                html += '<div class="sched-week-row"><div class="sched-week-bg">' + bgHtml + '</div>' +
                    (weekCourses.length ? '<div class="sched-week-events">' + lanesHtml + extraCount + '</div>' : '') +
                    '</div>';
            }

            calGrid.innerHTML = html;

            calGrid.querySelectorAll('[data-cal-date]').forEach(function (cell) {
                cell.addEventListener('click', function () {
                    var dVal = cell.getAttribute('data-cal-date');
                    selectedCourseId = null;
                    selectedDate = selectedDate === dVal ? null : dVal;
                    renderCalendar();
                    renderCourses();
                });
            });

            calGrid.querySelectorAll('[data-cal-course]').forEach(function (bar) {
                bar.addEventListener('click', function (e) {
                    e.stopPropagation();
                    var cid = bar.getAttribute('data-cal-course');
                    selectedDate = null;
                    selectedCourseId = selectedCourseId === cid ? null : cid;
                    renderCalendar();
                    renderCourses();
                });
            });
        }

        function buildDeadlineBadge(c) {
            if (c.status === 'selesai') {
                return '<span style="border-radius:9999px;background:rgba(16,185,129,0.12);padding:2px 8px;font-size:10.5px;font-weight:600;color:#059669;">' + (isEn ? 'Done' : 'Tuntas') + '</span>';
            }
            var diff = daysDiffFromToday(c.deadline);
            if (diff === null) return '';
            if (diff < 0) {
                var overdueText = isEn ? (Math.abs(diff) + 'd overdue') : ('Lewat ' + Math.abs(diff) + ' hr');
                return '<span style="border-radius:9999px;background:rgba(225,29,72,0.1);padding:2px 8px;font-size:10.5px;font-weight:600;color:#b9141b;">' + overdueText + '</span>';
            }
            if (diff === 0) {
                return '<span style="border-radius:9999px;background:rgba(225,29,72,0.12);padding:2px 8px;font-size:10.5px;font-weight:600;color:#b9141b;">' + (isEn ? 'Today' : 'Hari Ini') + '</span>';
            }
            var countdownLabel = (isEn ? 'D-' : 'H-') + diff;
            if (diff <= 7) {
                return '<span style="border-radius:9999px;background:rgba(217,119,6,0.12);padding:2px 8px;font-size:10.5px;font-weight:600;color:#b45309;">' + countdownLabel + '</span>';
            }
            return '<span style="border-radius:9999px;background:rgba(148,163,184,0.14);padding:2px 8px;font-size:10.5px;font-weight:600;color:#64748b;">' + countdownLabel + '</span>';
        }

        function buildStatusBadge(status) {
            if (status === 'selesai') {
                return '<span style="border-radius:9999px;background:rgba(16,185,129,0.12);padding:2px 8px;font-size:10.5px;font-weight:600;color:#059669;">Selesai</span>';
            }
            if (status === 'sedang_dipelajari') {
                return '<span style="border-radius:9999px;background:rgba(217,119,6,0.12);padding:2px 8px;font-size:10.5px;font-weight:600;color:#b45309;">Sedang Dipelajari</span>';
            }
            return '<span style="border-radius:9999px;background:rgba(148,163,184,0.14);padding:2px 8px;font-size:10.5px;font-weight:600;color:#64748b;">Belum Dimulai</span>';
        }

        function resolveStep2Colors(step2Done, step2) {
            if (step2Done) return { fg: '#059669', bg: '#16a34a' };
            if (step2) return { fg: '#d97706', bg: '#d97706' };
            return { fg: '#94a3b8', bg: '#cbd5e1' };
        }

        function buildScheduleCourseCard(c) {
            var deadlineBadge = buildDeadlineBadge(c);
            var statusBadge = buildStatusBadge(c.status);
            var step1 = c.has_access;
            var step2 = c.progress > 0 || c.completed_sessions > 0;
            var step2Done = c.modules_count > 0 ? c.completed_sessions >= c.modules_count : c.progress >= 100;
            var step2Color = resolveStep2Colors(step2Done, step2);
            var step3 = c.quiz_status === 'selesai';
            var step4 = c.status === 'selesai';
            var clampedPct = Math.min(100, Math.max(0, c.progress));
            var progressBarColor = step4 ? '#16a34a' : '#d71920';

            return '<div class="sched-course-card">' +
                '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">' +
                    '<div class="min-w-0">' +
                        '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">' +
                            '<span style="border-radius:6px;background:rgba(148,163,184,0.14);padding:2px 6px;font-size:10px;font-weight:600;color:#64748b;">' + esc(c.category) + '</span>' +
                            statusBadge + deadlineBadge +
                        '</div>' +
                        '<h4 class="mt-1.5 text-[13.5px] font-bold leading-snug">' + esc(c.title) + '</h4>' +
                    '</div>' +
                    '<span style="font-size:12px;font-weight:700;color:' + (step4 ? '#059669' : '#334155') + ';">' + c.progress + '%</span>' +
                '</div>' +
                '<div style="margin-top:10px;height:6px;width:100%;overflow:hidden;border-radius:9999px;background:rgba(148,163,184,0.18);">' +
                    '<div style="height:100%;border-radius:9999px;background:' + progressBarColor + ';width:' + clampedPct + '%;transition:width 0.25s ease;"></div>' +
                '</div>' +
                '<div style="margin-top:10px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:#64748b;">' +
                    '<span>Mulai: <strong>' + esc(formatIdDate(c.start_date)) + '</strong></span>' +
                    '<span>' + (c.is_estimated_deadline ? 'Target' : 'Deadline') + ': <strong style="color:#d71920;">' + esc(formatIdDate(c.deadline)) + '</strong></span>' +
                '</div>' +
                '<div class="sched-steps">' +
                    '<div style="color:' + (step1 ? '#059669' : '#94a3b8') + ';"><span class="sched-step-bar" style="background:' + (step1 ? '#16a34a' : '#cbd5e1') + '"></span><span>Mulai</span></div>' +
                    '<div style="color:' + step2Color.fg + ';"><span class="sched-step-bar" style="background:' + step2Color.bg + '"></span><span>Materi (' + c.completed_sessions + '/' + c.modules_count + ')</span></div>' +
                    '<div style="color:' + (step3 ? '#059669' : '#94a3b8') + ';"><span class="sched-step-bar" style="background:' + (step3 ? '#16a34a' : '#cbd5e1') + '"></span><span>Quiz</span></div>' +
                    '<div style="color:' + (step4 ? '#059669' : '#94a3b8') + ';"><span class="sched-step-bar" style="background:' + (step4 ? '#16a34a' : '#cbd5e1') + '"></span><span>Selesai</span></div>' +
                '</div>' +
                '<div style="margin-top:10px;display:flex;justify-content:flex-end;">' +
                    '<a href="' + esc(c.url) + '" style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:#d71920;text-decoration:none;">' +
                        (step4 ? 'Lihat Detail' : 'Lanjutkan') +
                        '<span class="material-symbols-outlined text-[14px]" aria-hidden="true">arrow_forward</span>' +
                    '</a>' +
                '</div>' +
            '</div>';
        }

        function filterScheduleItems() {
            var items = activeTab === 'all'
                ? scheduleCourses.slice()
                : scheduleCourses.filter(function (c) { return c.status === activeTab; });
            if (selectedCourseId) {
                items = items.filter(function (c) { return c.id === selectedCourseId; });
                if (filterNote) filterNote.textContent = items[0] ? 'Detail progres: ' + items[0].title : 'Detail course';
                resetDayBtn?.classList.remove('hidden');
                return items;
            }
            if (selectedDate) {
                items = items.filter(function (c) {
                    return c.start_date === selectedDate || c.deadline === selectedDate || (c.start_date <= selectedDate && c.deadline >= selectedDate);
                });
                if (filterNote) filterNote.textContent = 'Jadwal pada ' + formatIdDate(selectedDate) + ' (' + items.length + ' course)';
                resetDayBtn?.classList.remove('hidden');
                return items;
            }
            if (filterNote) filterNote.textContent = 'Menampilkan ' + items.length + ' course yang Anda ikuti';
            resetDayBtn?.classList.add('hidden');
            return items;
        }

        function renderCourses() {
            if (!listEl) return;
            var items = filterScheduleItems();

            if (!items.length) {
                listEl.innerHTML = '<div class="sched-course-card" style="text-align:center;padding:24px 16px;color:#64748b;font-size:12.5px;">' +
                    (scheduleCourses.length === 0
                        ? 'Anda belum mengikuti course apa pun. Daftar course terlebih dahulu untuk melihat jadwal belajar Anda.'
                        : 'Tidak ada jadwal course pada tanggal atau filter ini.') +
                    '</div>';
                return;
            }

            listEl.innerHTML = items.map(buildScheduleCourseCard).join('');
        }

        function openModal() {
            renderSummary();
            renderCalendar();
            renderCourses();
            modal.classList.add('is-open');
            document.body.style.overflow = 'hidden';
        }

        function closeModal() {
            modal.classList.remove('is-open');
            document.body.style.overflow = '';
        }

        openBtn.addEventListener('click', openModal);
        closeBtn?.addEventListener('click', closeModal);
        modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal.classList.contains('is-open')) closeModal(); });

        prevBtn?.addEventListener('click', function () {
            viewMonth -= 1;
            if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
            renderCalendar();
        });
        nextBtn?.addEventListener('click', function () {
            viewMonth += 1;
            if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
            renderCalendar();
        });
        todayBtn?.addEventListener('click', function () {
            viewYear = now.getFullYear();
            viewMonth = now.getMonth();
            selectedDate = todayIso;
            renderCalendar();
            renderCourses();
        });
        resetDayBtn?.addEventListener('click', function () {
            selectedDate = null;
            selectedCourseId = null;
            renderCalendar();
            renderCourses();
        });

        function setViewMode(mode) {
            var isCal = mode === 'calendar';
            if (calViewWrap) calViewWrap.style.display = isCal ? 'block' : 'none';
            if (btnViewCal) {
                btnViewCal.style.background = isCal ? '#1f2937' : '';
                btnViewCal.style.color = isCal ? '#ffffff' : '';
            }
            if (btnViewTime) {
                btnViewTime.style.background = !isCal ? '#1f2937' : '';
                btnViewTime.style.color = !isCal ? '#ffffff' : '';
            }
        }
        btnViewCal?.addEventListener('click', function () { setViewMode('calendar'); });
        btnViewTime?.addEventListener('click', function () { setViewMode('timeline'); });

        tabBtns.forEach(function (btn) {
            btn.addEventListener('click', function () {
                activeTab = btn.getAttribute('data-sched-tab') || 'all';
                tabBtns.forEach(function (b) { b.classList.toggle('is-active', b === btn); });
                renderCalendar();
                renderCourses();
            });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initScheduleModal);
    } else {
        initScheduleModal();
    }
}());

