/**
 * Student Dashboard Charts controller: renders the theme-aware course progress bar
 * chart, overall status doughnut chart, and sort switcher.
 */
(function () {
    'use strict';

    function readDashboardConfig() {
        var el = document.getElementById('dlsDashboardConfig');
        if (!el) return { courses: [], status: { completed: 0, inProgress: 0, notStarted: 0 } };
        try {
            var parsed = JSON.parse(el.textContent || '{}');
            return {
                courses: Array.isArray(parsed.courses) ? parsed.courses : [],
                status: parsed.status || { completed: 0, inProgress: 0, notStarted: 0 }
            };
        } catch (_) {
            return { courses: [], status: { completed: 0, inProgress: 0, notStarted: 0 } };
        }
    }

    function initDashboardCharts() {
        var cfg = readDashboardConfig();
        var courseData = cfg.courses;
        var statusData = cfg.status;
        var barChart = null;
        var donutChart = null;
        var currentSort = 'progress';

        function getSortedCourses() {
            var copy = courseData.slice();
            if (currentSort === 'alpha') {
                copy.sort(function (a, b) { return String(a.title || '').localeCompare(String(b.title || ''), 'id'); });
            } else {
                copy.sort(function (a, b) {
                    return (Number(b.progress) || 0) - (Number(a.progress) || 0)
                        || String(a.title || '').localeCompare(String(b.title || ''), 'id');
                });
            }
            return copy;
        }

        function getPalette() {
            var isDark = document.documentElement.classList.contains('dark');
            return {
                text: isDark ? '#b8b8b8' : '#475569',
                muted: isDark ? '#8f8f8f' : '#666d75',
                grid: isDark ? '#2a2a2a' : '#f0ede8',
                surface: isDark ? '#1a1a1a' : '#ffffff',
                tooltipBg: isDark ? '#202020' : '#ffffff',
                tooltipText: isDark ? '#ededed' : '#25292e',
                tooltipBorder: isDark ? '#3f3f3f' : '#e2dfda',
                blue: isDark ? '#5b8fd9' : '#2c5282',
                green: isDark ? '#22c55e' : '#15803d',
                neutral: isDark ? '#3f3f3f' : '#d6d3ce',
                barTrack: isDark ? '#262626' : '#f3f1ee'
            };
        }

        function initCharts() {
            if (typeof window.Chart !== 'function') return;
            var p = getPalette();

            var barCanvas = document.getElementById('dlsCourseProgressChart');
            var activeList = getSortedCourses();
            var isCompact = window.innerWidth < 640;
            function shortLbl(t) {
                var lim = isCompact ? 15 : 24;
                return t.length > lim ? t.slice(0, lim - 1) + '…' : t;
            }
            if (barCanvas && activeList.length) {
                if (barChart) barChart.destroy();
                barChart = new window.Chart(barCanvas, {
                    type: 'bar',
                    data: {
                        labels: activeList.map(function (c) { return shortLbl(String(c.title || '')); }),
                        datasets: [
                            {
                                label: 'Track',
                                data: activeList.map(function () { return 100; }),
                                backgroundColor: p.barTrack,
                                borderRadius: 6,
                                borderSkipped: false,
                                barThickness: isCompact ? 14 : 18,
                                grouped: false,
                                order: 2
                            },
                            {
                                label: 'Progres (%)',
                                data: activeList.map(function (c) { return c.progress; }),
                                backgroundColor: activeList.map(function (c) {
                                    return c.status === 'selesai' ? p.green : (c.progress > 0 ? p.blue : 'transparent');
                                }),
                                borderRadius: 6,
                                borderSkipped: false,
                                barThickness: isCompact ? 14 : 18,
                                grouped: false,
                                order: 1
                            }
                        ]
                    },
                    options: {
                        indexAxis: 'y',
                        responsive: true,
                        maintainAspectRatio: false,
                        onClick: function (_evt, elements) {
                            if (!elements || !elements.length) return;
                            var item = activeList[elements[0].index];
                            if (item && typeof window.dlsOpenStatModal === 'function') {
                                window.dlsOpenStatModal('course', item);
                            }
                        },
                        onHover: function (evt, elements) {
                            if (evt && evt.native && evt.native.target) {
                                evt.native.target.style.cursor = elements.length ? 'pointer' : 'default';
                            }
                        },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                backgroundColor: p.tooltipBg,
                                titleColor: p.tooltipText,
                                bodyColor: p.text,
                                borderColor: p.tooltipBorder,
                                borderWidth: 1,
                                padding: 10,
                                displayColors: false,
                                filter: function (ti) { return ti.datasetIndex === 1; },
                                callbacks: {
                                    title: function (items) {
                                        var idx = items[0] ? items[0].dataIndex : 0;
                                        return (activeList[idx] && activeList[idx].title) || '';
                                    },
                                    label: function (ctx) {
                                        var item = activeList[ctx.dataIndex];
                                        if (!item) return ctx.parsed.x + '%';
                                        return item.done + '/' + item.total + ' modul selesai (' + item.progress + '%)';
                                    }
                                }
                            }
                        },
                        scales: {
                            x: {
                                min: 0,
                                max: 100,
                                grid: { color: p.grid },
                                border: { display: false },
                                ticks: {
                                    color: p.muted,
                                    font: { size: 11 },
                                    stepSize: 25,
                                    callback: function (v) { return v + '%'; }
                                }
                            },
                            y: {
                                grid: { display: false },
                                border: { display: false },
                                ticks: {
                                    color: p.text,
                                    font: { size: 11.5, weight: '500' }
                                }
                            }
                        }
                    }
                });
            }

            var donutCanvas = document.getElementById('dlsStatusDoughnutChart');
            if (donutCanvas) {
                if (donutChart) donutChart.destroy();
                var total = (Number(statusData.completed) || 0) + (Number(statusData.inProgress) || 0) + (Number(statusData.notStarted) || 0);
                donutChart = new window.Chart(donutCanvas, {
                    type: 'doughnut',
                    data: {
                        labels: total > 0 ? ['Selesai', 'Sedang Berjalan', 'Belum Dimulai'] : ['Belum Ada Course'],
                        datasets: [{
                            data: total > 0
                                ? [statusData.completed, statusData.inProgress, statusData.notStarted]
                                : [1],
                            backgroundColor: total > 0
                                ? [p.green, p.blue, p.neutral]
                                : [p.neutral],
                            borderColor: p.surface,
                            borderWidth: 3,
                            hoverOffset: 4
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        cutout: '72%',
                        onClick: function (_evt, elements) {
                            if (!total || !elements || !elements.length) return;
                            var map = ['selesai', 'berjalan', 'belum'];
                            var targetStatus = map[elements[0].index];
                            if (targetStatus && typeof window.dlsOpenStatModal === 'function') {
                                window.dlsOpenStatModal('status_' + targetStatus);
                            }
                        },
                        onHover: function (evt, elements) {
                            if (evt && evt.native && evt.native.target) {
                                evt.native.target.style.cursor = (total && elements.length) ? 'pointer' : 'default';
                            }
                        },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                enabled: total > 0,
                                backgroundColor: p.tooltipBg,
                                titleColor: p.tooltipText,
                                bodyColor: p.text,
                                borderColor: p.tooltipBorder,
                                borderWidth: 1,
                                padding: 10,
                                callbacks: {
                                    label: function (ctx) {
                                        return ctx.label + ': ' + ctx.parsed + ' course';
                                    }
                                }
                            }
                        }
                    }
                });
            }
        }

        function bootCharts() {
            if (typeof window.Chart === 'function') {
                initCharts();
            } else {
                var tries = 0;
                var timer = setInterval(function () {
                    tries++;
                    if (typeof window.Chart === 'function') {
                        clearInterval(timer);
                        initCharts();
                    } else if (tries > 25) {
                        clearInterval(timer);
                    }
                }, 100);
            }
        }

        bootCharts();
        window.addEventListener('dls_theme_change', initCharts);

        document.querySelectorAll('[data-chart-sort]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                currentSort = btn.getAttribute('data-chart-sort') || 'progress';
                document.querySelectorAll('[data-chart-sort]').forEach(function (b) {
                    var active = b === btn;
                    b.classList.toggle('bg-white', active);
                    b.classList.toggle('dark:bg-[#1a1a1a]', active);
                    b.classList.toggle('text-[#25292e]', active);
                    b.classList.toggle('dark:text-[#ededed]', active);
                    b.classList.toggle('text-[#666d75]', !active);
                    b.classList.toggle('dark:text-[#8f8f8f]', !active);
                });
                initCharts();
            });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDashboardCharts);
    } else {
        initDashboardCharts();
    }
}());

