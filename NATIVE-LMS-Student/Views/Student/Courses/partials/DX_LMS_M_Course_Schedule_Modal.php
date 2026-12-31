<?php

/**
 * Schedule & Calendar modal partial for the Student Courses workspace.
 */

// Renders the Study Schedule modal dialog and embedded JSON payload.
function dlsRenderPartialDxLmsMCourseScheduleModal(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $scheduleItems = $scheduleItems ?? [];
    $wdLabels = (class_exists('Lang') && Lang::locale() === 'en')
        ? ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
        : ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];
    ?>
<dialog id="courseScheduleModal" aria-modal="true" aria-labelledby="scheduleModalTitle">
    <div class="sched-dialog">
        <div class="sched-header">
            <div class="min-w-0">
                <h2 id="scheduleModalTitle" class="text-[17px] font-bold tracking-tight">Jadwal Belajar Saya</h2>
                <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Lihat tanggal mulai, target selesai, dan sudah sampai mana progres kursus yang Anda ikuti.</p>
            </div>
            <button
                type="button"
                id="btnCloseCourseSchedule"
                data-dls-action-ignore="true"
                aria-label="Tutup modal jadwal"
                class="sched-close-btn"
            >
                <span class="material-symbols-outlined text-[19px]" aria-hidden="true">close</span>
            </button>
        </div>

        <div id="scheduleSummaryStrip" class="sched-summary"></div>

        <div class="sched-body">
            <div class="sched-toolbar">
                <div id="scheduleStatusTabs" style="display:flex;flex-wrap:wrap;gap:6px;">
                    <button type="button" data-sched-tab="all" data-dls-action-ignore="true" class="sched-tab sched-tab-btn is-active">Semua</button>
                    <button type="button" data-sched-tab="sedang_dipelajari" data-dls-action-ignore="true" class="sched-tab sched-tab-btn">Berjalan</button>
                    <button type="button" data-sched-tab="belum_dimulai" data-dls-action-ignore="true" class="sched-tab sched-tab-btn">Belum Mulai</button>
                    <button type="button" data-sched-tab="selesai" data-dls-action-ignore="true" class="sched-tab sched-tab-btn">Selesai</button>
                </div>

                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                    <div style="display:flex;align-items:center;gap:4px;">
                        <button type="button" id="schedulePrevMonth" data-dls-action-ignore="true" class="sched-nav-btn" aria-label="Bulan sebelumnya">
                            <span class="material-symbols-outlined text-[17px]">chevron_left</span>
                        </button>
                        <span id="scheduleMonthLabel" style="min-width:110px;text-align:center;font-size:13px;font-weight:700;"></span>
                        <button type="button" id="scheduleNextMonth" data-dls-action-ignore="true" class="sched-nav-btn" aria-label="Bulan berikutnya">
                            <span class="material-symbols-outlined text-[17px]">chevron_right</span>
                        </button>
                        <button type="button" id="scheduleTodayBtn" data-dls-action-ignore="true" class="sched-nav-btn">Hari Ini</button>
                    </div>

                    <div style="display:inline-flex;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">
                        <button type="button" id="btnViewCalendar" data-dls-action-ignore="true" class="sched-nav-btn" style="border:none;border-radius:0;background:#1f2937;color:#ffffff;">Calendar View</button>
                        <button type="button" id="btnViewTimeline" data-dls-action-ignore="true" class="sched-nav-btn" style="border:none;border-radius:0;">Timeline View</button>
                    </div>
                </div>
            </div>

            <div id="scheduleCalendarView">
                <div class="sched-cal-wrap">
                    <div class="sched-weekdays">
                        <?php foreach ($wdLabels as $wdLbl) : ?>
                        <div><?= $wdLbl ?></div>
                        <?php endforeach; ?>
                    </div>
                    <div id="scheduleCalendarGrid"></div>
                </div>
            </div>

            <div id="scheduleDetailSection" class="sched-detail-strip">
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
                    <div>
                        <h3 class="text-sm font-bold">Progres Kursus Saya</h3>
                        <p id="scheduleFilterNote" class="text-[11.5px] text-slate-500 dark:text-slate-400">Klik baris course atau tanggal pada kalender untuk melihat detail progresnya</p>
                    </div>
                    <button type="button" id="scheduleResetDay" data-dls-action-ignore="true" class="hidden sched-nav-btn" style="height:26px;font-size:11px;">Tampilkan Semua</button>
                </div>
                <div id="scheduleCourseList" class="sched-list"></div>
            </div>
        </div>
    </div>
</dialog>
<script type="application/json" id="dlsCourseScheduleData"><?= json_encode($scheduleItems, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?></script>
    <?php
}
