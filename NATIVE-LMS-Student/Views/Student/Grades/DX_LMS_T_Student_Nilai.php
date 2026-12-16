<?php
$page_title = 'Nilai Saya - DENSO Learning';
$header_title = 'Nilai Saya';
$active_tab = 'nilai';
$notif_count = (int) ($stats['unread_notifs'] ?? 0);
$grades = is_array($grades ?? null) ? $grades : [];

$totalCourses = count($grades);
$completedCourses = 0;
$pendingGradingCourses = 0;
$publishedScoreSum = 0.0;
$publishedScoreCount = 0;

foreach ($grades as $g) {
    if (($g['enrollment_status'] ?? '') === 'completed') {
        $completedCourses++;
    }
    if ((int) ($g['pending_grading_count'] ?? 0) > 0) {
        $pendingGradingCourses++;
    }
    $pt = $g['posttest'] ?? null;
    if ($pt && !empty($pt['score_released']) && $pt['score'] !== null) {
        $publishedScoreSum += (float) $pt['score'];
        $publishedScoreCount++;
    } elseif (($g['quiz_score'] ?? null) !== null && empty($pt)) {
        $publishedScoreSum += (float) $g['quiz_score'];
        $publishedScoreCount++;
    }
}
$avgPublishedScore = $publishedScoreCount > 0 ? round($publishedScoreSum / $publishedScoreCount, 1) : null;
?>
<!doctype html>
<html lang="id">
<head>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php'; ?>
    <style>
        .sn-kpi-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
            margin-bottom: 18px;
        }
        @media (min-width: 1024px) {
            .sn-kpi-grid {
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 16px;
            }
        }
        .sn-kpi-card {
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 14px;
            padding: 16px 18px;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
        }
        .sn-kpi-label {
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: #64748b;
        }
        .sn-kpi-val {
            margin-top: 6px;
            font-size: 24px;
            font-weight: 800;
            color: #0f172a;
            font-variant-numeric: tabular-nums;
            line-height: 1.1;
        }
        .sn-kpi-sub {
            margin-top: 4px;
            font-size: 11.5px;
            color: #64748b;
        }
        .sn-toolbar {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 10px;
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 14px;
            padding: 12px 14px;
            margin-bottom: 16px;
        }
        .sn-filter-select {
            height: 38px;
            border-radius: 10px;
            border: 1px solid #cbd5e1;
            background: #ffffff;
            color: #0f172a;
            padding: 0 12px;
            font-size: 13px;
            font-weight: 600;
            outline: none;
        }
        .sn-filter-select:focus {
            border-color: #dc2626;
        }
        .sn-table-wrap {
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
            overflow: hidden;
            box-shadow: 0 1px 4px rgba(15, 23, 42, 0.05);
        }
        .sn-table-scroll {
            width: 100%;
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
        }
        .sn-table {
            width: 100%;
            min-width: 640px;
            border-collapse: collapse;
            text-align: left;
            font-size: 13px;
            table-layout: auto;
        }
        .sn-table thead tr {
            background: #f8fafc !important;
            border-bottom: 1px solid #e2e8f0;
        }
        .sn-table th {
            padding: 11px 10px;
            font-size: 11px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: #475569 !important;
            background: #f8fafc !important;
            white-space: nowrap;
        }
        .sn-table td {
            padding: 12px 10px;
            border-bottom: 1px solid #f1f5f9;
            vertical-align: middle;
            color: #0f172a;
        }
        .sn-table tbody tr:last-child td {
            border-bottom: none;
        }
        .sn-table tbody tr:hover {
            background: #f8fafc;
        }
        .sn-course-col {
            min-width: 165px;
            max-width: 260px;
        }
        .sn-course-title {
            margin: 0;
            font-size: 13.5px;
            font-weight: 700;
            color: #0f172a;
            line-height: 1.35;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }
        .sn-course-meta {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 6px;
            margin-top: 6px;
        }
        .sn-code-pill {
            display: inline-block;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 10.5px;
            font-weight: 700;
            color: #475569;
            background: #f1f5f9;
            padding: 2px 7px;
            border-radius: 6px;
            white-space: nowrap;
        }
        .sn-eval-list {
            display: flex;
            flex-direction: column;
            gap: 4px;
            min-width: 148px;
        }
        .sn-eval-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 11.5px;
            line-height: 1.25;
        }
        .sn-eval-name {
            color: #64748b;
            font-weight: 600;
            white-space: nowrap;
        }
        .sn-eval-val {
            font-weight: 700;
            white-space: nowrap;
            text-align: right;
        }
        .sn-badge {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 3px 9px;
            border-radius: 999px;
            font-size: 10.5px;
            font-weight: 700;
            white-space: nowrap;
            line-height: 1.2;
        }
        .sn-badge-wajib { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
        .sn-badge-pilihan { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
        .sn-badge-success { background: #dcfce7; color: #15803d; }
        .sn-badge-warn { background: #fef3c7; color: #92400e; }
        .sn-badge-danger { background: #fee2e2; color: #b91c1c; }
        .sn-badge-muted { background: #f1f5f9; color: #64748b; }
        .sn-score-num {
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 12.5px;
            font-weight: 800;
        }
        .sn-prog-wrap {
            display: flex;
            align-items: center;
            gap: 8px;
            white-space: nowrap;
        }
        .sn-prog-track {
            width: 56px;
            height: 7px;
            border-radius: 999px;
            background: #e2e8f0;
            overflow: hidden;
            flex-shrink: 0;
        }
        .sn-prog-fill {
            height: 100%;
            border-radius: 999px;
            background: #dc2626;
        }
        .sn-prog-fill.is-done {
            background: #16a34a;
        }
        .sn-prog-pct {
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 12px;
            font-weight: 800;
            color: #0f172a;
            white-space: nowrap;
        }
        .sn-action-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            padding: 6px 10px;
            border-radius: 9px;
            font-size: 11.5px;
            font-weight: 700;
            border: 1px solid #cbd5e1;
            background: #ffffff;
            color: #0f172a !important;
            cursor: pointer;
            text-decoration: none;
            white-space: nowrap;
            transition: all 0.15s ease;
        }
        .sn-action-btn:hover {
            border-color: #dc2626;
            color: #dc2626 !important;
        }
        .sn-action-btn-primary {
            background: #dc2626;
            border-color: #dc2626;
            color: #ffffff !important;
        }
        .sn-action-btn-primary:hover {
            background: #b91c1c;
            color: #ffffff !important;
        }
        /* Dark mode support */
        html.dark .sn-kpi-card,
        html.dark .sn-toolbar,
        html.dark .sn-table-wrap,
        html.dark .sn-modal-card {
            background: #0f172a;
            border-color: #1e293b;
        }
        html.dark .sn-kpi-val,
        html.dark .sn-course-title,
        html.dark .sn-prog-pct,
        html.dark .sn-table td {
            color: #f8fafc;
        }
        html.dark .sn-table thead tr,
        html.dark .sn-table th {
            background: #1e293b !important;
            color: #cbd5e1 !important;
            border-color: #334155;
        }
        html.dark .sn-table td {
            border-color: #1e293b;
        }
        html.dark .sn-table tbody tr:hover {
            background: rgba(30, 41, 59, 0.6);
        }
        html.dark .sn-filter-select,
        html.dark .sn-action-btn:not(.sn-action-btn-primary) {
            background: #1e293b;
            border-color: #334155;
            color: #f8fafc !important;
        }
        html.dark .sn-action-btn.sn-action-btn-primary {
            background: #d71920;
            border-color: #d71920;
            color: #ffffff !important;
        }
        html.dark .sn-action-btn.sn-action-btn-primary:hover {
            background: #b9141b;
        }
        html.dark .sn-code-pill {
            background: #1e293b;
            color: #cbd5e1;
        }
        /* Detail Modal — Unified Linear × Untitled UI Border-First Design */
        .sn-modal-backdrop {
            position: fixed;
            inset: 0;
            z-index: 10100;
            background: rgba(15, 23, 42, 0.36);
            backdrop-filter: blur(6px);
            -webkit-backdrop-filter: blur(6px);
            display: none;
            align-items: center;
            justify-content: center;
            padding: 16px;
        }
        html.dark .sn-modal-backdrop {
            background: rgba(2, 6, 23, 0.62);
        }
        .sn-modal-backdrop.is-open {
            display: flex;
            animation: dls-modal-backdrop-in 150ms ease-out both;
        }
        .sn-modal-card {
            width: 100%;
            max-width: 720px;
            max-height: 90dvh;
            background: #ffffff;
            border: 1px solid #e6e8ec;
            border-radius: 14px;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            box-shadow: 0 24px 60px -12px rgba(15, 23, 42, 0.22), 0 4px 20px rgba(15, 23, 42, 0.08);
            animation: dls-modal-panel-in 170ms cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .sn-modal-head {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 16px;
            padding: 20px 26px;
            background: #ffffff;
            color: #1e2329;
            border-bottom: 1px solid #ebecef;
        }
        html.dark .sn-modal-head {
            background: #0f172a;
            color: #f8fafc;
            border-bottom-color: #1e293b;
        }
        .sn-modal-code-pill {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 6px;
            background: #fef2f2;
            border: 1px solid #fecaca;
            color: #b91c1c;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.03em;
        }
        html.dark .sn-modal-code-pill {
            background: rgba(127, 29, 29, 0.35);
            border-color: rgba(185, 28, 28, 0.5);
            color: #fca5a5;
        }
        .sn-modal-close {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 32px;
            height: 32px;
            margin-right: -4px;
            border-radius: 8px;
            border: 0;
            background: transparent;
            color: #8c939f;
            cursor: pointer;
            flex-shrink: 0;
            transition: background 0.15s ease, color 0.15s ease;
        }
        .sn-modal-close:hover {
            background: #f3f4f6;
            color: #111827;
        }
        html.dark .sn-modal-close {
            color: #94a3b8;
        }
        html.dark .sn-modal-close:hover {
            background: #1e293b;
            color: #ffffff;
        }
        .sn-modal-body {
            padding: 22px 26px;
            overflow-y: auto;
            flex: 1;
        }
        .sn-modal-foot {
            padding: 15px 26px;
            border-top: 1px solid #ebecef;
            background: #fafbfd;
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 10px;
        }
        html.dark .sn-modal-foot {
            border-top-color: #1e293b;
            background: rgba(15, 23, 42, 0.9);
        }
        /* Inner detail cards — Light & Dark Mode parity */
        .sn-detail-stat {
            padding: 12px 14px;
            border-radius: 10px;
            background: #fafbfd;
            border: 1px solid #ebecef;
        }
        .sn-detail-stat-label {
            font-size: 11px;
            font-weight: 600;
            letter-spacing: 0.04em;
            color: #8c939f;
            text-transform: uppercase;
        }
        .sn-detail-stat-val {
            margin-top: 4px;
            font-size: 14px;
            font-weight: 700;
            color: #1e2329;
        }
        .sn-detail-stat-val.is-lg {
            font-size: 18px;
        }
        .sn-detail-section-title {
            margin: 0 0 10px;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            color: #8c939f;
        }
        .sn-detail-eval-card {
            padding: 14px 16px;
            border-radius: 10px;
            border: 1px solid #ebecef;
            background: #ffffff;
        }
        .sn-detail-eval-title {
            margin-top: 5px;
            font-weight: 600;
            font-size: 14px;
            color: #1e2329;
        }
        .sn-detail-eval-meta {
            margin-top: 2px;
            font-size: 11.5px;
            color: #6b7280;
        }
        .sn-detail-note {
            margin-top: 10px;
            padding: 9px 12px;
            border-radius: 8px;
            background: #fafbfd;
            border: 1px solid #ebecef;
            font-size: 12px;
            color: #334155;
        }
        .sn-detail-empty {
            padding: 20px;
            border-radius: 10px;
            border: 1px dashed #cbd5e1;
            text-align: center;
            color: #64748b;
            font-size: 13px;
        }
        html.dark .sn-detail-stat,
        html.dark .sn-detail-eval-card,
        html.dark .sn-detail-note {
            background: #1e293b;
            border-color: #334155;
            color: #e2e8f0;
        }
        html.dark .sn-detail-stat-val,
        html.dark .sn-detail-eval-title {
            color: #f8fafc;
        }
        html.dark .sn-detail-stat-label,
        html.dark .sn-detail-section-title,
        html.dark .sn-detail-eval-meta {
            color: #94a3b8;
        }
        html.dark .sn-detail-empty {
            border-color: #334155;
            color: #94a3b8;
        }
    </style>
</head>
<body class="dls-app-shell min-h-screen bg-surface text-on-surface antialiased">
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Header.php'; ?>
    <main class="dls-main min-w-0 px-4 pb-24 pt-20 lg:ml-[240px] lg:px-8 lg:pb-10">
        <div class="w-full min-w-0 max-w-none">
            <?php
            $topbar_title = 'Nilai Saya';
            $topbar_subtitle = 'Rincian nilai Pretest, Quiz Modul, Post Test, dan progres belajar Anda pada setiap course.';
            $topbar_search_id = 'nilaiQuickSearch';
            $topbar_search_placeholder = 'Cari judul atau kode course...';
            include APP_ROOT . '/includes/components/DX_LMS_M_Workspace_Topbar.php';
            ?>
            <div class="lg:hidden">
                <?php
                $page_eyebrow = 'CAPAIAN & EVALUASI';
                $page_title_heading = 'Nilai Saya';
                $page_description = 'Rincian nilai Pretest, Quiz Modul, Post Test, dan progres belajar Anda.';
                $page_actions_html = '<span class="inline-flex min-h-9 items-center rounded-full bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#DC2626]"><strong class="fd-mono mr-1 text-[#B91C1C]">' . $totalCourses . '</strong> course</span>';
                include APP_ROOT . '/includes/components/DX_LMS_M_Page_Header.php';
                ?>
            </div>

            <?php if (!empty($grade_error)): ?>
            <p role="alert" class="mb-4 rounded-[12px] bg-[#FEE2E2] p-4 text-sm font-medium text-[#B91C1C]"><?= e($grade_error) ?></p>
            <?php endif; ?>

            <!-- KPI Ringkasan -->
            <div class="sn-kpi-grid">
                <div class="sn-kpi-card">
                    <div class="sn-kpi-label">Total Course</div>
                    <div class="sn-kpi-val"><?= $totalCourses ?></div>
                    <div class="sn-kpi-sub">Course terdaftar</div>
                </div>
                <div class="sn-kpi-card">
                    <div class="sn-kpi-label">Rata-Rata Nilai</div>
                    <div class="sn-kpi-val" style="color:#dc2626;"><?= $avgPublishedScore !== null ? e(number_format($avgPublishedScore, 1, ',', '.')) : '—' ?></div>
                    <div class="sn-kpi-sub"><?= $publishedScoreCount ?> nilai terpublikasi</div>
                </div>
                <div class="sn-kpi-card">
                    <div class="sn-kpi-label">Course Selesai</div>
                    <div class="sn-kpi-val" style="color:#16a34a;"><?= $completedCourses ?></div>
                    <div class="sn-kpi-sub">Tuntas &amp; lulus KKM</div>
                </div>
                <div class="sn-kpi-card">
                    <div class="sn-kpi-label">Menunggu Penilaian</div>
                    <div class="sn-kpi-val" style="color:#d97706;"><?= $pendingGradingCourses ?></div>
                    <div class="sn-kpi-sub">Sedang dikoreksi Teacher/Admin</div>
                </div>
            </div>

            <!-- Filter Bar -->
            <div class="sn-toolbar">
                <input
                    type="search"
                    id="nilaiTableSearch"
                    placeholder="Cari nama course atau kode course..."
                    class="sn-filter-select"
                    style="flex:1;min-width:220px;font-weight:500;"
                >
                <select id="nilaiCategoryFilter" class="sn-filter-select" aria-label="Filter kategori">
                    <option value="all">Semua Kategori</option>
                    <option value="Wajib">Wajib (Mandatory)</option>
                    <option value="Pilihan">Pilihan (Opsional)</option>
                </select>
                <select id="nilaiStatusFilter" class="sn-filter-select" aria-label="Filter status">
                    <option value="all">Semua Status</option>
                    <option value="completed">Selesai / Lulus</option>
                    <option value="pending">Menunggu Penilaian</option>
                    <option value="in_progress">Belum Selesai</option>
                </select>
            </div>

            <!-- Tabel Nilai Detail (Proporsional & Tanpa Overflow di Workspace 3-Kolom) -->
            <div id="dlsNilaiTableSkeleton" data-dls-content-skeleton aria-hidden="true" class="grid grid-cols-1 gap-2.5">
                <?php for ($sk = 0; $sk < 4; $sk++): ?>
                <div class="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-2">
                    <div class="dls-skel-box h-4 w-2/5"></div>
                    <div class="dls-skel-box h-3.5 w-3/4"></div>
                </div>
                <?php endfor; ?>
            </div>
            <div data-dls-content-target class="sn-table-wrap">
                <div class="sn-table-scroll">
                    <table class="sn-table">
                        <thead>
                            <tr>
                                <th>Course</th>
                                <th>Nilai Evaluasi</th>
                                <th>Progres</th>
                                <th>Status</th>
                                <th style="text-align:right;">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                        <?php foreach ($grades as $gIdx => $grade): ?>
                            <?php
                            $isCompleted = ($grade['enrollment_status'] ?? '') === 'completed';
                            $pendingCount = (int) ($grade['pending_grading_count'] ?? 0);
                            $rowStatusKey = $isCompleted ? 'completed' : ($pendingCount > 0 ? 'pending' : 'in_progress');
                            $catNorm = ($grade['category'] ?? 'Wajib') === 'Pilihan' ? 'Pilihan' : 'Wajib';
                            $pre = $grade['pretest'] ?? null;
                            $pt = $grade['posttest'] ?? null;
                            $modQuizzes = $grade['module_quizzes'] ?? [];
                            $prog = (int) ($grade['progress'] ?? 0);
                            $totalMats = (int) ($grade['total_materials'] ?? 0);
                            $doneMats = (int) ($grade['completed_materials'] ?? 0);
                            $detailUrl = $isCompleted
                                ? '?route=/student/riwayat/detail&id=' . rawurlencode((string) ($grade['public_id'] ?? $grade['course_code'])) . '&tab=capaian'
                                : '?route=/student/course/detail&id=' . rawurlencode((string) ($grade['public_id'] ?? $grade['course_code']));

                            // Ringkasan Quiz Modul
                            $mqReleasedScores = [];
                            $mqPending = 0;
                            foreach ($modQuizzes as $mq) {
                                if (!empty($mq['score_released']) && $mq['score'] !== null) {
                                    $mqReleasedScores[] = (float) $mq['score'];
                                } elseif (!empty($mq['has_attempt'])) {
                                    $mqPending++;
                                }
                            }
                            $detailPayload = json_encode([
                                'course_title' => $grade['course_title'],
                                'course_code' => $grade['course_code'],
                                'category' => $catNorm,
                                'progress' => $prog,
                                'total_materials' => $totalMats,
                                'completed_materials' => $doneMats,
                                'enrollment_status' => $grade['enrollment_status'] ?? 'active',
                                'opened_at' => $grade['opened_at'] ?? null,
                                'completed_at' => $grade['completed_at'] ?? null,
                                'grade_feedback' => $grade['grade_feedback'] ?? null,
                                'detail_url' => $detailUrl,
                                'evaluations' => $grade['evaluations'] ?? [],
                            ], JSON_UNESCAPED_UNICODE);
                            ?>
                            <tr
                                class="grade-row"
                                data-category="<?= e($catNorm) ?>"
                                data-status="<?= e($rowStatusKey) ?>"
                                data-search="<?= e(mb_strtolower(($grade['course_title'] ?? '') . ' ' . ($grade['course_code'] ?? '') . ' ' . $catNorm)) ?>"
                            >
                                <td class="sn-course-col">
                                    <p class="sn-course-title" title="<?= e($grade['course_title']) ?>"><?= e($grade['course_title']) ?></p>
                                    <div class="sn-course-meta">
                                        <span class="sn-code-pill"><?= e($grade['course_code']) ?></span>
                                        <span class="sn-badge <?= $catNorm === 'Pilihan' ? 'sn-badge-pilihan' : 'sn-badge-wajib' ?>">
                                            <?= $catNorm === 'Pilihan' ? 'Pilihan' : 'Wajib' ?>
                                        </span>
                                    </div>
                                </td>
                                <td>
                                    <div class="sn-eval-list">
                                        <!-- Pretest -->
                                        <div class="sn-eval-row">
                                            <span class="sn-eval-name">Pretest</span>
                                            <span class="sn-eval-val">
                                                <?php if ($pre && !empty($pre['score_released']) && $pre['score'] !== null): ?>
                                                    <?php $prePass = (float) $pre['score'] >= (float) ($pre['passing_score'] ?? 75); ?>
                                                    <span class="sn-score-num" style="color:<?= $prePass ? '#16a34a' : '#dc2626' ?>;"><?= e(number_format((float) $pre['score'], 1, ',', '.')) ?></span>
                                                <?php elseif ($pre && !empty($pre['has_attempt'])): ?>
                                                    <span class="sn-badge sn-badge-warn">Menunggu</span>
                                                <?php else: ?>
                                                    <span style="color:#94a3b8;font-weight:500;">Belum</span>
                                                <?php endif; ?>
                                            </span>
                                        </div>
                                        <!-- Quiz Modul -->
                                        <div class="sn-eval-row">
                                            <span class="sn-eval-name">Quiz Modul</span>
                                            <span class="sn-eval-val">
                                                <?php if (count($mqReleasedScores) > 0): ?>
                                                    <?php $mqAvg = array_sum($mqReleasedScores) / count($mqReleasedScores); ?>
                                                    <span class="sn-score-num" style="color:<?= $mqAvg >= 75 ? '#16a34a' : '#0f172a' ?>;"><?= e(number_format($mqAvg, 1, ',', '.')) ?></span>
                                                <?php elseif ($mqPending > 0): ?>
                                                    <span class="sn-badge sn-badge-warn"><?= $mqPending ?> menunggu</span>
                                                <?php elseif (count($modQuizzes) > 0): ?>
                                                    <span style="color:#94a3b8;font-weight:500;">0/<?= count($modQuizzes) ?></span>
                                                <?php else: ?>
                                                    <span style="color:#94a3b8;font-weight:500;">—</span>
                                                <?php endif; ?>
                                            </span>
                                        </div>
                                        <!-- Post Test -->
                                        <div class="sn-eval-row">
                                            <span class="sn-eval-name">Post Test</span>
                                            <span class="sn-eval-val">
                                                <?php if ($pt && !empty($pt['score_released']) && $pt['score'] !== null): ?>
                                                    <?php $ptPass = (float) $pt['score'] >= (float) ($pt['passing_score'] ?? 75); ?>
                                                    <span class="sn-score-num" style="color:<?= $ptPass ? '#16a34a' : '#dc2626' ?>;"><?= e(number_format((float) $pt['score'], 1, ',', '.')) ?></span>
                                                <?php elseif ($pt && !empty($pt['has_attempt'])): ?>
                                                    <span class="sn-badge sn-badge-warn">Menunggu</span>
                                                <?php elseif (($grade['quiz_score'] ?? null) !== null && empty($pt)): ?>
                                                    <span class="sn-score-num" style="color:#dc2626;"><?= e(number_format((float) $grade['quiz_score'], 1, ',', '.')) ?></span>
                                                <?php else: ?>
                                                    <span style="color:#94a3b8;font-weight:500;">Belum</span>
                                                <?php endif; ?>
                                            </span>
                                        </div>
                                    </div>
                                </td>
                                <td style="white-space:nowrap;">
                                    <div class="sn-prog-wrap">
                                        <div class="sn-prog-track">
                                            <div class="sn-prog-fill <?= $prog >= 100 ? 'is-done' : '' ?>" style="width:<?= min(100, max(0, $prog)) ?>%;"></div>
                                        </div>
                                        <span class="sn-prog-pct"><?= $prog ?>%</span>
                                    </div>
                                    <?php if ($totalMats > 0): ?>
                                    <div style="margin-top:4px;font-size:11px;color:#64748b;"><?= $doneMats ?>/<?= $totalMats ?> materi</div>
                                    <?php endif; ?>
                                </td>
                                <td style="white-space:nowrap;">
                                    <?php if ($isCompleted): ?>
                                        <span class="sn-badge sn-badge-success">Selesai</span>
                                    <?php elseif ($pendingCount > 0): ?>
                                        <span class="sn-badge sn-badge-warn">Menunggu Nilai</span>
                                    <?php else: ?>
                                        <span class="sn-badge sn-badge-muted">Belum Selesai</span>
                                    <?php endif; ?>
                                </td>
                                <td style="text-align:right;white-space:nowrap;">
                                    <div style="display:inline-flex;align-items:center;gap:6px;">
                                        <button
                                            type="button"
                                            class="sn-action-btn"
                                            data-open-grade-detail="<?= e($detailPayload) ?>"
                                        >
                                            <span class="material-symbols-outlined" style="font-size:15px;">visibility</span>
                                            <span>Rincian</span>
                                        </button>
                                        <a href="<?= e($detailUrl) ?>" class="sn-action-btn sn-action-btn-primary">
                                            <span>Buka</span>
                                        </a>
                                    </div>
                                </td>
                            </tr>
                        <?php endforeach; ?>
                        </tbody>
                    </table>
                </div>
                <?php if (!$grades): ?>
                <p class="p-10 text-center text-sm text-on-surface-variant">Belum ada course atau nilai untuk ditampilkan.</p>
                <?php endif; ?>
            </div>

            <?php if (!empty($grades)): ?>
            <div data-dls-content-target class="mt-4">
                <?php include APP_ROOT . '/includes/components/DX_LMS_M_Pagination.php'; ?>
            </div>
            <?php endif; ?>
        </div>
    </main>

    <!-- Modal Rincian Nilai Course (Pretest, Quiz Modul & Post Test) -->
    <div id="gradeDetailModal" class="sn-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="gradeDetailTitle">
        <div class="sn-modal-card">
            <div class="sn-modal-head">
                <div style="min-width:0;">
                    <span id="gradeDetailCode" class="sn-modal-code-pill"></span>
                    <h3 id="gradeDetailTitle" style="margin:8px 0 0;font-size:18px;font-weight:600;letter-spacing:-0.015em;line-height:1.35;"></h3>
                </div>
                <button type="button" data-dls-action-ignore="true" id="gradeDetailCloseBtn" aria-label="Tutup" class="sn-modal-close">
                    <span class="material-symbols-outlined" style="font-size:19px;">close</span>
                </button>
            </div>
            <div id="gradeDetailBody" class="sn-modal-body"></div>
            <div class="sn-modal-foot">
                <button type="button" data-dls-action-ignore="true" id="gradeDetailCloseFootBtn" class="sn-action-btn" style="height:38px;border-radius:7px;padding:0 16px;font-weight:500;">Tutup</button>
                <a id="gradeDetailOpenLink" data-dls-action-ignore="true" href="#" class="sn-action-btn sn-action-btn-primary" style="height:38px;border-radius:7px;padding:0 18px;font-weight:600;">Buka Halaman Course</a>
            </div>
        </div>
    </div>

    <script>
        document.addEventListener('DOMContentLoaded', function () {
            const rows = Array.from(document.querySelectorAll('.grade-row'));
            const quickSearch = document.getElementById('nilaiQuickSearch');
            const tableSearch = document.getElementById('nilaiTableSearch');
            const catFilter = document.getElementById('nilaiCategoryFilter');
            const statusFilter = document.getElementById('nilaiStatusFilter');
            const pageSizeSelect = document.getElementById('pageSizeSelect');
            const pagContainer = document.getElementById('paginationContainer');
            const pageIndicator = document.getElementById('pageIndicator');
            const prevPageBtn = document.getElementById('prevPageBtn');
            const nextPageBtn = document.getElementById('nextPageBtn');
            let currentPage = 1;

            function getMatchedRows() {
                const q = ((tableSearch?.value || quickSearch?.value || '')).trim().toLocaleLowerCase('id');
                const cat = catFilter?.value || 'all';
                const st = statusFilter?.value || 'all';
                return rows.filter((r) => {
                    if (q && !(r.dataset.search || r.textContent.toLocaleLowerCase('id')).includes(q)) return false;
                    if (cat !== 'all' && r.dataset.category !== cat) return false;
                    if (st !== 'all' && r.dataset.status !== st) return false;
                    return true;
                });
            }

            function render() {
                if (!rows.length) return;
                const matched = getMatchedRows();
                const pageSize = Number(pageSizeSelect?.value) || 15;
                const totalPages = Math.ceil(matched.length / pageSize) || 1;
                if (currentPage > totalPages) currentPage = totalPages;
                if (currentPage < 1) currentPage = 1;
                const start = (currentPage - 1) * pageSize;
                const end = start + pageSize;
                rows.forEach((r) => { r.style.display = 'none'; });
                matched.slice(start, end).forEach((r) => { r.style.display = ''; });
                if (matched.length > pageSize) {
                    pagContainer?.classList.remove('hidden');
                    if (pageIndicator) pageIndicator.textContent = 'Halaman ' + currentPage + ' dari ' + totalPages;
                    if (prevPageBtn) prevPageBtn.disabled = (currentPage === 1);
                    if (nextPageBtn) nextPageBtn.disabled = (currentPage === totalPages);
                } else {
                    pagContainer?.classList.add('hidden');
                }
            }

            quickSearch?.addEventListener('input', () => {
                if (tableSearch) tableSearch.value = quickSearch.value;
                currentPage = 1;
                render();
            });
            tableSearch?.addEventListener('input', () => {
                if (quickSearch) quickSearch.value = tableSearch.value;
                currentPage = 1;
                render();
            });
            const triggerRender = () => {
                if (typeof window.dlsScheduleListSwap === 'function') {
                    window.dlsScheduleListSwap(render, 110);
                } else {
                    render();
                }
            };
            catFilter?.addEventListener('change', () => { currentPage = 1; triggerRender(); });
            statusFilter?.addEventListener('change', () => { currentPage = 1; triggerRender(); });
            pageSizeSelect?.addEventListener('change', () => { currentPage = 1; triggerRender(); });
            prevPageBtn?.addEventListener('click', () => { if (currentPage > 1) { currentPage--; triggerRender(); } });
            nextPageBtn?.addEventListener('click', () => {
                const matched = getMatchedRows();
                const pageSize = Number(pageSizeSelect?.value) || 15;
                const totalPages = Math.ceil(matched.length / pageSize) || 1;
                if (currentPage < totalPages) { currentPage++; triggerRender(); }
            });
            render();

            // Detail Modal
            const modal = document.getElementById('gradeDetailModal');
            const mTitle = document.getElementById('gradeDetailTitle');
            const mCode = document.getElementById('gradeDetailCode');
            const mBody = document.getElementById('gradeDetailBody');
            const mOpenLink = document.getElementById('gradeDetailOpenLink');

            function esc(str) {
                return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            }
            function fmtDate(val) {
                if (!val) return '—';
                const d = new Date(val.replace(' ', 'T') + (val.includes('Z') ? '' : 'Z'));
                if (Number.isNaN(d.getTime())) return val;
                return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
            }
            function closeModal() {
                modal?.classList.remove('is-open');
            }
            document.getElementById('gradeDetailCloseBtn')?.addEventListener('click', closeModal);
            document.getElementById('gradeDetailCloseFootBtn')?.addEventListener('click', closeModal);
            modal?.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

            document.querySelectorAll('[data-open-grade-detail]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    let info = null;
                    try { info = JSON.parse(btn.dataset.openGradeDetail || '{}'); } catch (_) {}
                    if (!info) return;
                    mCode.textContent = (info.course_code || '') + ' · ' + (info.category || 'Wajib');
                    mTitle.textContent = info.course_title || 'Detail Nilai Course';
                    mOpenLink.href = info.detail_url || '?route=/student/courses';

                    const evals = Array.isArray(info.evaluations) ? info.evaluations : [];
                    let evalHtml = '';
                    if (!evals.length) {
                        evalHtml = '<div class="sn-detail-empty">Belum ada evaluasi (Pretest, Quiz Modul, atau Post Test) pada course ini.</div>';
                    } else {
                        evalHtml = '<div style="display:flex;flex-direction:column;gap:10px;">' + evals.map((ev) => {
                            const released = Boolean(ev.score_released && ev.score !== null);
                            const passed = released && Number(ev.score) >= Number(ev.passing_score || 75);
                            const badgeStyle = ev.eval_type === 'Pretest'
                                ? 'background:#fef3c7;color:#92400e;'
                                : ev.eval_type === 'Quiz Modul'
                                    ? 'background:#dbeafe;color:#1d4ed8;'
                                    : 'background:#fee2e2;color:#b91c1c;';
                            const rightPart = released
                                ? `<div style="text-align:right;"><div style="font-family:ui-monospace,monospace;font-size:20px;font-weight:800;color:${passed ? '#16a34a' : '#dc2626'};">${Number(ev.score).toFixed(2).replace('.', ',')}</div><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;${passed ? 'background:#dcfce7;color:#15803d;' : 'background:#fee2e2;color:#b91c1c;'}">${passed ? 'Lulus KKM' : 'Belum KKM'}</span></div>`
                                : ev.has_attempt
                                    ? '<span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;background:#fef3c7;color:#92400e;">Menunggu Penilaian</span>'
                                    : '<span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;background:#f1f5f9;color:#64748b;">Belum Dikerjakan</span>';
                            const fbHtml = released && ev.grader_feedback
                                ? `<div class="sn-detail-note"><strong>Catatan Teacher/Admin:</strong> ${esc(ev.grader_feedback)}</div>`
                                : '';
                            return `<div class="sn-detail-eval-card">
                                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                                    <div style="min-width:0;flex:1;">
                                        <span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:10.5px;font-weight:800;${badgeStyle}">${esc(ev.eval_type)}</span>
                                        <div class="sn-detail-eval-title">${esc(ev.quiz_title)}</div>
                                        <div class="sn-detail-eval-meta">KKM: ${esc(ev.passing_score)}${ev.submitted_at ? ' · Dikirim: ' + esc(fmtDate(ev.submitted_at)) : ''}${ev.released_at ? ' · Dipublikasi: ' + esc(fmtDate(ev.released_at)) : ''}</div>
                                    </div>
                                    ${rightPart}
                                </div>
                                ${fbHtml}
                            </div>`;
                        }).join('') + '</div>';
                    }

                    mBody.innerHTML = `
                        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:16px;">
                            <div class="sn-detail-stat">
                                <div class="sn-detail-stat-label">Progres Materi</div>
                                <div class="sn-detail-stat-val is-lg">${Number(info.progress || 0)}% (${Number(info.completed_materials || 0)}/${Number(info.total_materials || 0)})</div>
                            </div>
                            <div class="sn-detail-stat">
                                <div class="sn-detail-stat-label">Mulai Dibuka</div>
                                <div class="sn-detail-stat-val">${esc(fmtDate(info.opened_at))}</div>
                            </div>
                            <div class="sn-detail-stat">
                                <div class="sn-detail-stat-label">Selesai Course</div>
                                <div class="sn-detail-stat-val">${esc(fmtDate(info.completed_at))}</div>
                            </div>
                        </div>
                        <h4 class="sn-detail-section-title">Rincian Nilai Evaluasi (Pretest, Quiz Modul &amp; Post Test)</h4>
                        ${evalHtml}
                    `;
                    modal?.classList.add('is-open');
                });
            });
        });
    </script>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>
</body>
</html>
