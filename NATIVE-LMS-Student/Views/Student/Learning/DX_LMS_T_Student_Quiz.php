<?php
/** Pengaturan properti basis evaluasi diturunkan oleh Pengontrol (Controller). */

$evalLabel = 'Post Test';
if (!empty($realQuiz['quiz_type']) && $realQuiz['quiz_type'] === 'module_quiz') {
    $evalLabel = 'Quiz / Evaluasi';
    foreach (($course['sessions'] ?? []) as $cs) {
        if ((int) ($cs['session_quiz']['quiz_id'] ?? 0) === (int) ($realQuiz['quiz_id'] ?? 0)) {
            $evalLabel = ($cs['session_category'] ?? '') === 'pretest' ? 'Pretest' : 'Quiz Modul';
            break;
        }
    }
}
$serverViolationCount = max(0, (int) ($quizSession['violation_count'] ?? 0));
$isPostTest = $evalLabel === 'Post Test';
$isStrictExam = $isRealCourseQuiz && empty($realQuiz['attempt']) && (($realQuiz['status'] ?? '') === 'belum_dimulai');
$maxTabViolations = max(0, (int) ($realQuiz['max_tab_violations'] ?? 3));
$title = $evalLabel . ': ' . ($realQuiz['title'] ?? $course['title']);

$questions = $quizData['full_questions'] ?? [];
$totalQuestions = count($questions);
$totalBobot = 0;
foreach ($questions as $q) {
    $totalBobot += $q['weight'] ?? 0;
}
$quizProtectionEnabled = $isStrictExam;
$coursePublicId = $course['public_id'] ?? publicCourseId($course['id'] ?? '');

$backUrl =
    $course['status'] === 'selesai'
        ? '?route=/student/riwayat/detail&id=' . urlencode($coursePublicId)
        : '?route=/student/course/detail&id=' . urlencode($coursePublicId);

if ($isHistoryMode) $title = 'Riwayat ' . $title;
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = 'LMS - ' . e($title);
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
    <style>
        /* =========================================================
           DENSO LMS — FULL-SCREEN EXAMBRO MODE (Self-Contained CSS)
           Zero sidebar offset, zero footer, zero floating widgets.
           ========================================================= */
        * { box-sizing: border-box; }
        :root { --eb-topbar-h: 72px; }
        html, body.eb-body {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            min-height: 100dvh;
            background: #eef2f6 !important;
            color: #0f172a;
            font-family: 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif;
            overflow-x: clip !important;
        }
        html.dark body.eb-body {
            background: #0b1120 !important;
            color: #f1f5f9;
        }

        /* Top ExamBro Chrome Bar (Fixed always on top) */
        .eb-topbar {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            z-index: 80;
            width: 100%;
            background: #0f172a;
            color: #ffffff;
            border-bottom: 2px solid #dc2626;
            box-shadow: 0 4px 16px rgba(15, 23, 42, 0.25);
        }
        .eb-topbar-inner {
            max-width: 1440px;
            margin: 0 auto;
            padding: 12px 16px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 14px;
        }
        @media (min-width: 1024px) {
            .eb-topbar-inner { padding: 14px 32px; }
        }
        .eb-topbar-left {
            display: flex;
            align-items: center;
            gap: 14px;
            min-width: 0;
            flex: 1;
        }
        .eb-exit-btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 8px 14px;
            border-radius: 10px;
            border: 1px solid rgba(255, 255, 255, 0.2);
            background: rgba(255, 255, 255, 0.08);
            color: #ffffff !important;
            font-size: 13px;
            font-weight: 600;
            text-decoration: none;
            white-space: nowrap;
            transition: background 0.15s ease, border-color 0.15s ease;
            cursor: pointer;
        }
        .eb-exit-btn:hover {
            background: #dc2626;
            border-color: #dc2626;
        }
        .eb-title-wrap { min-width: 0; flex: 1; }
        .eb-badges-row {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }
        .eb-type-badge {
            display: inline-flex;
            align-items: center;
            padding: 3px 10px;
            border-radius: 6px;
            background: #dc2626;
            color: #ffffff;
            font-size: 10.5px;
            font-weight: 800;
            letter-spacing: 0.08em;
            text-transform: uppercase;
        }
        .eb-course-name {
            font-size: 12px;
            color: #cbd5e1;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .eb-quiz-title {
            margin: 3px 0 0;
            font-size: 16px;
            font-weight: 700;
            color: #ffffff;
            line-height: 1.3;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .eb-topbar-right {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-shrink: 0;
        }
        .eb-pill {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 6px 12px;
            border-radius: 999px;
            font-size: 12px;
            font-weight: 700;
            white-space: nowrap;
            font-variant-numeric: tabular-nums;
        }
        .eb-pill-progress {
            background: rgba(255, 255, 255, 0.12);
            border: 1px solid rgba(255, 255, 255, 0.18);
            color: #ffffff;
        }
        .eb-pill-timer {
            background: rgba(16, 185, 129, 0.18);
            border: 1px solid rgba(52, 211, 153, 0.45);
            color: #a7f3d0;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        }
        .eb-pill-timer.is-urgent {
            background: rgba(220, 38, 38, 0.28);
            border-color: rgba(248, 113, 113, 0.65);
            color: #fecaca;
        }
        .eb-pill-strict {
            display: none;
            background: rgba(220, 38, 38, 0.25);
            border: 1px solid rgba(248, 113, 113, 0.55);
            color: #fecaca;
            font-size: 11px;
        }
        @media (min-width: 900px) {
            .eb-pill-strict { display: inline-flex; }
        }
        .eb-dot-pulse {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: #f87171;
            animation: ebPulse 1.4s infinite;
        }
        @keyframes ebPulse {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.4; transform: scale(0.8); }
        }

        /* Main Full-Screen Workspace */
        .eb-main {
            flex: 1;
            width: 100%;
            max-width: 1440px;
            margin: 0 auto;
            padding: calc(var(--eb-topbar-h, 72px) + 20px) 16px 40px;
        }
        @media (min-width: 1024px) {
            .eb-main { padding: calc(var(--eb-topbar-h, 72px) + 26px) 32px 48px; }
        }

        /* Exam Info Banner Card */
        .eb-info-card {
            background: #ffffff;
            border: 1px solid #cbd5e1;
            border-radius: 16px;
            padding: 20px 24px;
            margin-bottom: 20px;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
        }
        html.dark .eb-info-card {
            background: #171e29;
            border-color: #334155;
        }
        .eb-info-top {
            display: flex;
            align-items: flex-start;
            gap: 14px;
        }
        .eb-info-icon {
            width: 46px;
            height: 46px;
            border-radius: 12px;
            background: #fef2f2;
            color: #dc2626;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }
        html.dark .eb-info-icon { background: rgba(220, 38, 38, 0.18); }
        .eb-info-meta {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 12px 24px;
            margin-top: 16px;
            padding-top: 14px;
            border-top: 1px solid #e2e8f0;
            font-size: 13px;
            color: #475569;
        }
        html.dark .eb-info-meta {
            border-top-color: #334155;
            color: #94a3b8;
        }
        .eb-info-meta strong {
            color: #0f172a;
            font-weight: 700;
        }
        html.dark .eb-info-meta strong { color: #f8fafc; }

        /* Alert Banners */
        .eb-alert {
            display: flex;
            align-items: flex-start;
            gap: 12px;
            padding: 14px 18px;
            border-radius: 14px;
            margin-bottom: 18px;
            font-size: 13.5px;
            line-height: 1.55;
        }
        .eb-alert-warn {
            background: #fffbeb;
            border: 1px solid #fcd34d;
            color: #78350f;
        }
        .eb-alert-danger {
            background: #fef2f2;
            border: 1px solid #fca5a5;
            color: #991b1b;
        }

        /* 2-Column ExamBro Grid */
        .eb-grid {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 22px;
            align-items: start;
        }
        @media (min-width: 1024px) {
            .eb-grid {
                grid-template-columns: minmax(0, 1fr) 310px;
                gap: 26px;
            }
        }
        .eb-questions-col {
            display: flex;
            flex-direction: column;
            gap: 18px;
            min-width: 0;
        }

        /* Question Card */
        .eb-q-card {
            background: #ffffff;
            border: 1px solid #cbd5e1;
            border-radius: 16px;
            padding: 20px;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
            scroll-margin-top: 86px;
        }
        @media (min-width: 640px) {
            .eb-q-card { padding: 24px 28px; }
        }
        html.dark .eb-q-card {
            background: #171e29;
            border-color: #334155;
        }
        .eb-q-head {
            display: flex;
            align-items: flex-start;
            gap: 14px;
            margin-bottom: 16px;
        }
        .eb-q-num {
            width: 36px;
            height: 36px;
            border-radius: 10px;
            background: #fef2f2;
            color: #dc2626;
            border: 1px solid #fecaca;
            display: flex;
            align-items: center;
            justify-content: center;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 13px;
            font-weight: 800;
            flex-shrink: 0;
        }
        html.dark .eb-q-num {
            background: rgba(220, 38, 38, 0.2);
            border-color: rgba(248, 113, 113, 0.4);
            color: #fca5a5;
        }
        .eb-q-type {
            display: inline-block;
            padding: 3px 10px;
            border-radius: 999px;
            font-size: 10.5px;
            font-weight: 800;
            letter-spacing: 0.05em;
            text-transform: uppercase;
            margin-bottom: 6px;
        }
        .eb-q-type-pg { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
        .eb-q-type-essay { background: #faf5ff; color: #7e22ce; border: 1px solid #e9d5ff; }
        .eb-q-type-file { background: #fffbeb; color: #b45309; border: 1px solid #fde68a; }
        .eb-q-text {
            margin: 0;
            font-size: 15.5px;
            font-weight: 600;
            line-height: 1.6;
            color: #0f172a;
        }
        html.dark .eb-q-text { color: #f8fafc; }
        .eb-q-body { padding-left: 0; }
        @media (min-width: 640px) {
            .eb-q-body { padding-left: 50px; }
        }

        /* PG Options */
        .eb-opt-list {
            display: flex;
            flex-direction: column;
            gap: 10px;
        }
        .eb-opt-item {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 13px 16px;
            border-radius: 12px;
            border: 1.5px solid #cbd5e1;
            background: #f8fafc;
            cursor: pointer;
            transition: all 0.15s ease;
        }
        .eb-opt-item:hover {
            border-color: #94a3b8;
            background: #ffffff;
        }
        .eb-opt-item:has(input:checked) {
            border-color: #dc2626;
            background: #fef2f2;
            box-shadow: 0 0 0 2px rgba(220, 38, 38, 0.12);
        }
        html.dark .eb-opt-item {
            background: #0f172a;
            border-color: #334155;
            color: #e2e8f0;
        }
        html.dark .eb-opt-item:has(input:checked) {
            border-color: #ef4444;
            background: rgba(220, 38, 38, 0.18);
        }
        .eb-opt-letter {
            width: 28px;
            height: 28px;
            border-radius: 8px;
            background: #e2e8f0;
            color: #334155;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 12px;
            font-weight: 800;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }
        .eb-opt-item:has(input:checked) .eb-opt-letter {
            background: #dc2626;
            color: #ffffff;
        }
        .eb-opt-radio {
            position: absolute;
            opacity: 0;
            width: 1px;
            height: 1px;
            pointer-events: none;
        }
        .eb-opt-text {
            font-size: 14.5px;
            line-height: 1.5;
            color: #1e293b;
        }
        html.dark .eb-opt-text { color: #f1f5f9; }

        /* Essay Textarea */
        .eb-textarea {
            width: 100%;
            min-height: 140px;
            padding: 14px 16px;
            border-radius: 12px;
            border: 1.5px solid #cbd5e1;
            background: #ffffff;
            color: #0f172a;
            font-size: 14.5px;
            line-height: 1.6;
            outline: none;
            resize: vertical;
            transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .eb-textarea:focus {
            border-color: #dc2626;
            box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.12);
        }
        html.dark .eb-textarea {
            background: #0f172a;
            border-color: #334155;
            color: #f8fafc;
        }

        /* File Upload Dropzone */
        .eb-dropzone {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 28px 18px;
            border-radius: 14px;
            border: 2px dashed #cbd5e1;
            background: #f8fafc;
            text-align: center;
            cursor: pointer;
            transition: all 0.15s ease;
        }
        .eb-dropzone:hover {
            border-color: #dc2626;
            background: #fef2f2;
        }
        html.dark .eb-dropzone {
            background: #0f172a;
            border-color: #475569;
        }
        .eb-file-preview {
            margin-top: 12px;
            padding: 12px 14px;
            border-radius: 12px;
            border: 1px solid #86efac;
            background: #f0fdf4;
            color: #14532d;
            font-size: 13px;
        }
        html.dark .eb-file-preview {
            background: rgba(22, 163, 74, 0.14);
            border-color: rgba(74, 222, 128, 0.35);
            color: #bbf7d0;
        }
        .eb-q-actions {
            display: none;
            justify-content: flex-end;
            margin-top: 14px;
            padding-top: 12px;
            border-top: 1px dashed #e2e8f0;
        }
        html.dark .eb-q-actions {
            border-top-color: #334155;
        }
        .eb-q-actions.is-visible {
            display: flex;
        }
        .eb-clear-btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 7px 14px;
            border-radius: 10px;
            border: 1px solid #fecaca;
            background: #fef2f2;
            color: #dc2626;
            font-size: 12.5px;
            font-weight: 700;
            cursor: pointer;
            transition: all 0.15s ease;
        }
        .eb-clear-btn:hover {
            background: #fee2e2;
            border-color: #f87171;
        }
        html.dark .eb-clear-btn {
            background: rgba(220, 38, 38, 0.15);
            border-color: rgba(248, 113, 113, 0.4);
            color: #fca5a5;
        }

        /* Single-question ExamBro step display */
        .eb-q-card {
            display: none;
        }
        .eb-q-card.is-active {
            display: block;
            animation: ebFadeIn 0.16s ease-out;
        }
        @keyframes ebFadeIn {
            from { opacity: 0; transform: translateY(4px); }
            to { opacity: 1; transform: translateY(0); }
        }

        /* Pager / Submit Card */
        .eb-submit-card {
            background: #ffffff;
            border: 1px solid #cbd5e1;
            border-radius: 16px;
            padding: 16px 20px;
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
        }
        html.dark .eb-submit-card {
            background: #171e29;
            border-color: #334155;
        }
        .eb-step-indicator {
            font-size: 13px;
            font-weight: 700;
            color: #475569;
            font-variant-numeric: tabular-nums;
        }
        html.dark .eb-step-indicator {
            color: #cbd5e1;
        }
        .eb-btn-primary,
        .eb-btn-primary:visited {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 11px 22px;
            border-radius: 12px;
            border: none;
            background: #dc2626;
            color: #ffffff !important;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
            text-decoration: none !important;
            transition: background 0.15s ease, transform 0.1s ease;
        }
        .eb-btn-primary:hover,
        .eb-btn-primary:focus {
            background: #b91c1c;
            color: #ffffff !important;
            text-decoration: none !important;
        }
        .eb-btn-primary:active { transform: scale(0.98); }
        .eb-btn-next {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 11px 22px;
            border-radius: 12px;
            border: none;
            background: #0f172a;
            color: #ffffff;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
            transition: background 0.15s ease, transform 0.1s ease;
        }
        .eb-btn-next:hover:not(:disabled) { background: #1e293b; }
        .eb-btn-next:active:not(:disabled) { transform: scale(0.98); }
        .eb-btn-next:disabled {
            opacity: 0.45;
            cursor: not-allowed;
        }
        html.dark .eb-btn-next {
            background: #334155;
            color: #f8fafc;
        }
        html.dark .eb-btn-next:hover:not(:disabled) { background: #475569; }
        .eb-btn-secondary {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 11px 18px;
            border-radius: 12px;
            border: 1.5px solid #cbd5e1;
            background: #ffffff;
            color: #334155;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
            transition: all 0.15s ease;
        }
        .eb-btn-secondary:hover:not(:disabled) {
            border-color: #94a3b8;
            background: #f8fafc;
        }
        .eb-btn-secondary:disabled {
            opacity: 0.45;
            cursor: not-allowed;
        }
        html.dark .eb-btn-secondary {
            background: #0f172a;
            border-color: #334155;
            color: #e2e8f0;
        }

        /* Right Sticky Navigator Sidebar */
        .eb-nav-aside {
            position: sticky;
            top: calc(var(--eb-topbar-h, 72px) + 18px);
        }
        .eb-nav-card {
            background: #ffffff;
            border: 1px solid #cbd5e1;
            border-radius: 16px;
            padding: 20px;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
        }
        html.dark .eb-nav-card {
            background: #171e29;
            border-color: #334155;
        }
        .eb-progress-track {
            width: 100%;
            height: 8px;
            border-radius: 999px;
            background: #e2e8f0;
            overflow: hidden;
            margin-top: 10px;
        }
        .eb-progress-fill {
            height: 100%;
            width: 0%;
            background: #16a34a;
            border-radius: 999px;
            transition: width 0.25s ease;
        }
        .eb-nav-grid {
            display: grid;
            grid-template-columns: repeat(5, minmax(0, 1fr));
            gap: 8px;
            margin-top: 16px;
        }
        .eb-nav-btn {
            display: flex;
            align-items: center;
            justify-content: center;
            height: 38px;
            border-radius: 10px;
            border: 1.5px solid #cbd5e1;
            background: #f8fafc;
            color: #334155;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 13px;
            font-weight: 700;
            text-decoration: none;
            cursor: pointer;
            padding: 0;
            transition: all 0.15s ease;
        }
        .eb-nav-btn:hover {
            border-color: #dc2626;
            color: #dc2626;
        }
        .eb-nav-btn.is-answered {
            background: #16a34a;
            border-color: #16a34a;
            color: #ffffff;
        }
        .eb-nav-btn.is-current {
            border-color: #0f172a;
            background: #0f172a;
            color: #ffffff;
            box-shadow: 0 0 0 3px rgba(15, 23, 42, 0.18);
        }
        .eb-nav-btn.is-answered.is-current {
            background: #15803d;
            border-color: #0f172a;
            box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.28);
        }
        .eb-nav-legend {
            display: flex;
            align-items: center;
            gap: 16px;
            margin-top: 16px;
            padding-top: 14px;
            border-top: 1px solid #e2e8f0;
            font-size: 11.5px;
            color: #64748b;
        }
        .eb-legend-dot {
            display: inline-block;
            width: 12px;
            height: 12px;
            border-radius: 4px;
            margin-right: 6px;
            vertical-align: middle;
        }

        /* Result & Locked Cards */
        .eb-center-card {
            max-width: 680px;
            margin: 24px auto;
            background: #ffffff;
            border: 1px solid #cbd5e1;
            border-radius: 20px;
            padding: 36px 28px;
            text-align: center;
            box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
        }
        html.dark .eb-center-card {
            background: #171e29;
            border-color: #334155;
        }
        .eb-result-stats {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 14px;
            margin-top: 24px;
            padding-top: 20px;
            border-top: 1px solid #e2e8f0;
        }
        .eb-result-stat-box {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            padding: 14px;
        }
    </style>
</head>

<?php
$studentDisplayName = (string) ($_SESSION['student_name'] ?? ($_SESSION['user_name'] ?? 'Student'));
$studentNpkDisplay = (string) ($_SESSION['student_npk'] ?? '');
$expiresTimestamp = !empty($quizSession['expires_at']) ? strtotime((string) $quizSession['expires_at'] . ' UTC') : 0;
?>
<body class="eb-body <?= $quizProtectionEnabled ? 'dls-quiz-protected' : '' ?>">
    <!-- Evaluation Top Bar -->
    <header id="ebTopbar" class="eb-topbar">
        <div class="eb-topbar-inner">
            <div class="eb-topbar-left">
                <a id="examBackLink" href="<?= e($backUrl) ?>" class="eb-exit-btn">
                    <span class="material-symbols-outlined" style="font-size:18px;">arrow_back</span>
                    <span>Keluar</span>
                </a>
                <div class="eb-title-wrap">
                    <div class="eb-badges-row">
                        <span class="eb-type-badge"><?= e($evalLabel) ?></span>
                        <span class="eb-course-name"><?= e($course['title']) ?></span>
                    </div>
                    <h1 class="eb-quiz-title"><?= e($realQuiz['title'] ?? $title) ?></h1>
                </div>
            </div>
            <div class="eb-topbar-right">
                <?php if ($isStrictExam && $expiresTimestamp > 0): ?>
                <span id="examCountdownPill" class="eb-pill eb-pill-timer" data-expires="<?= (int) $expiresTimestamp ?>">
                    <span class="material-symbols-outlined" style="font-size:16px;">timer</span>
                    <span id="examCountdownText">--:--</span>
                </span>
                <?php endif; ?>
                <?php if ($isRealCourseQuiz && !empty($realQuiz['questions'])): ?>
                <span id="examAnsweredBadge" class="eb-pill eb-pill-progress">
                    0 / <?= count($realQuiz['questions']) ?> Terjawab
                </span>
                <?php endif; ?>
            </div>
        </div>
    </header>

    <main class="eb-main">
        <div>
            <?php if ($isRealCourseQuiz): ?>
            <div class="eb-info-card">
                <div class="eb-info-top">
                    <div class="eb-info-icon">
                        <span class="material-symbols-outlined" style="font-size:26px;">quiz</span>
                    </div>
                    <div style="min-width:0;flex:1;">
                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                            <span style="display:inline-block;padding:2px 10px;border-radius:999px;background:#f1f5f9;color:#475569;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;"><?= e($evalLabel) ?></span>
                            <span style="font-size:12.5px;color:#64748b;"><?= e($course['title']) ?></span>
                        </div>
                        <h2 style="margin:6px 0 0;font-size:20px;font-weight:800;line-height:1.3;"><?= e($realQuiz['title'] ?? 'Quiz Course') ?></h2>
                        <?php if (!empty($realQuiz['description'])): ?>
                        <p style="margin:6px 0 0;font-size:14px;line-height:1.55;color:#64748b;"><?= e($realQuiz['description']) ?></p>
                        <?php endif; ?>
                    </div>
                </div>
                <?php if (!empty($realQuiz['has_quiz'])): ?>
                <div class="eb-info-meta">
                    <span><strong><?= (int) ($realQuiz['question_count'] ?? 0) ?></strong> Pertanyaan</span>
                    <span>KKM / Nilai Kelulusan: <strong><?= e((string) ($realQuiz['passing_score'] ?? 75)) ?></strong></span>
                    <span>Aturan: <strong>Satu kali pengerjaan</strong></span>
                    <?php if ($isStrictExam): ?>
                    <span>Peringatan Pelanggaran: <strong id="examViolationMeta"><?= (int) $serverViolationCount ?> / <?= (int) $maxTabViolations ?></strong></span>
                    <?php endif; ?>
                    <?php if ($studentDisplayName !== ''): ?>
                    <span>Peserta: <strong><?= e($studentDisplayName) ?><?= $studentNpkDisplay !== '' ? ' (' . e($studentNpkDisplay) . ')' : '' ?></strong></span>
                    <?php endif; ?>
                </div>
                <?php endif; ?>
            </div>

            <?php if (($_GET['auto_submitted'] ?? '') === '1'): ?>
            <div class="eb-alert eb-alert-danger">
                <span class="material-symbols-outlined" style="color:#dc2626;font-size:22px;flex-shrink:0;">gpp_maybe</span>
                <div>
                    <strong style="display:block;margin-bottom:2px;"><?= e($evalLabel) ?> Dikirim Otomatis (Auto-Submit)</strong>
                    Batas toleransi pelanggaran fokus / integritas evaluasi telah terlampaui atau Anda mengonfirmasi keluar, sehingga seluruh jawaban yang tersedia langsung dikirim otomatis ke server.
                </div>
            </div>
            <?php endif; ?>
            <?php if (($quizError ?? '') !== ''): ?>
            <div role="alert" class="eb-alert eb-alert-danger">
                <span class="material-symbols-outlined" style="color:#dc2626;font-size:22px;flex-shrink:0;">error</span>
                <div><strong>Gagal Memproses <?= e($evalLabel) ?>:</strong> <?= e((string) $quizError) ?></div>
            </div>
            <?php endif; ?>

            <?php if (empty($realQuiz['has_quiz'])): ?>
            <section class="eb-center-card">
                <span class="material-symbols-outlined" style="font-size:44px;color:#94a3b8;">assignment_late</span>
                <h3 style="margin:10px 0 4px;font-size:18px;font-weight:700;"><?= e($evalLabel) ?> belum tersedia</h3>
                <p style="margin:0;font-size:14px;color:#64748b;">Pengajar belum menerbitkan soal untuk evaluasi ini.</p>
                <div style="margin-top:20px;"><a href="<?= e($backUrl) ?>" class="eb-btn-primary">Kembali ke Course</a></div>
            </section>
            <?php elseif (!empty($realQuiz['attempt'])): ?>
            <?php
            $attempt = $realQuiz['attempt'];
            $isScoreReleased = !empty($attempt['score_released']);
            $passed = $isScoreReleased && (float) ($attempt['score'] ?? 0) >= (float) ($realQuiz['passing_score'] ?? 75);
            ?>
            <section class="eb-center-card">
                <?php if (!$isScoreReleased): ?>
                <span class="material-symbols-outlined" style="font-size:56px;color:#d97706;">hourglass_top</span>
                <h3 style="margin:10px 0 4px;font-size:22px;font-weight:800;color:#0f172a;"><?= e($evalLabel) ?> Berhasil Dikirim</h3>
                <p style="margin:8px 0 0;">
                    <span style="display:inline-block;padding:5px 14px;border-radius:999px;font-size:12px;font-weight:700;background:#fef3c7;color:#92400e;">
                        Menunggu Koreksi &amp; Publikasi Nilai dari Teacher / Admin
                    </span>
                </p>
                <div class="eb-result-stats">
                    <div class="eb-result-stat-box">
                        <strong style="display:block;font-size:20px;font-family:ui-monospace,monospace;"><?= (int) $attempt['total_questions'] ?> Soal</strong>
                        <span style="font-size:12px;color:#64748b;">Jawaban tersimpan</span>
                    </div>
                    <div class="eb-result-stat-box">
                        <strong style="display:block;font-size:16px;font-family:ui-monospace,monospace;"><?= e(date('d M Y H:i', strtotime((string) $attempt['submitted_at']))) ?></strong>
                        <span style="font-size:12px;color:#64748b;">Waktu pengiriman</span>
                    </div>
                </div>
                <p style="margin:16px 0 0;font-size:13px;line-height:1.6;color:#64748b;">
                    Jawaban Anda sudah diterima sistem. Nilai akan muncul dan diumumkan secara real-time (modal &amp; notifikasi) setelah dikoreksi dan dipublikasikan oleh Teacher / Admin.
                </p>
                <?php else: ?>
                <span class="material-symbols-outlined" style="font-size:56px;color:<?= $passed ? '#16a34a' : '#dc2626' ?>;"><?= $passed ? 'task_alt' : 'fact_check' ?></span>
                <p style="margin:8px 0 0;font-size:13px;font-weight:600;color:#64748b;">Nilai <?= e($evalLabel) ?> Telah Dipublikasikan</p>
                <p style="margin:6px 0 0;font-size:42px;font-weight:800;font-variant-numeric:tabular-nums;color:<?= $passed ? '#16a34a' : '#dc2626' ?>;"><?= e(number_format((float) $attempt['score'], 2, ',', '.')) ?></p>
                <p style="margin:8px 0 0;">
                    <span style="display:inline-block;padding:4px 14px;border-radius:999px;font-size:12px;font-weight:700;background:<?= $passed ? '#dcfce7;color:#15803d' : '#fef2f2;color:#b91c1c' ?>;">
                        <?= $passed ? 'Memenuhi Nilai Kelulusan (KKM)' : 'Belum Mencapai KKM' ?>
                    </span>
                </p>
                <div class="eb-result-stats">
                    <div class="eb-result-stat-box">
                        <strong style="display:block;font-size:20px;font-family:ui-monospace,monospace;"><?= e((string) ($realQuiz['passing_score'] ?? 75)) ?></strong>
                        <span style="font-size:12px;color:#64748b;">Nilai Kelulusan (KKM)</span>
                    </div>
                    <div class="eb-result-stat-box">
                        <strong style="display:block;font-size:16px;font-family:ui-monospace,monospace;"><?= e(date('d M Y H:i', strtotime((string) ($attempt['released_at'] ?? $attempt['submitted_at'])))) ?></strong>
                        <span style="font-size:12px;color:#64748b;">Waktu publikasi nilai</span>
                    </div>
                </div>
                <?php if (!empty($attempt['grader_feedback'])): ?>
                <div style="margin-top:16px;padding:12px 14px;border-radius:12px;border:1px solid #e2e8f0;background:#f8fafc;text-align:left;font-size:13px;color:#334155;">
                    <strong style="display:block;font-size:11px;text-transform:uppercase;color:#64748b;margin-bottom:4px;">Catatan Teacher / Admin</strong>
                    <?= e((string) $attempt['grader_feedback']) ?>
                </div>
                <?php endif; ?>
                <?php endif; ?>
                <div style="margin-top:22px;">
                    <a href="<?= e($backUrl) ?>" class="eb-btn-primary">
                        <span class="material-symbols-outlined" style="font-size:18px;">arrow_back</span>
                        Kembali ke Course
                    </a>
                </div>
            </section>
            <?php elseif (($realQuiz['status'] ?? 'terkunci') !== 'belum_dimulai'): ?>
            <section class="eb-center-card">
                <span class="material-symbols-outlined" style="font-size:48px;color:#94a3b8;">lock</span>
                <h3 style="margin:10px 0 6px;font-size:18px;font-weight:700;"><?= in_array(($realQuiz['publication_status'] ?? ''), ['draft', 'inactive'], true) ? $evalLabel . ' belum dapat dikerjakan' : $evalLabel . ' masih terkunci' ?></h3>
                <p style="margin:0;font-size:14px;color:#64748b;line-height:1.6;"><?php if (in_array(($realQuiz['publication_status'] ?? ''), ['draft', 'inactive'], true)): ?>Pengajar belum menerbitkan evaluasi ini.<?php else: ?>Selesaikan dan tandai seluruh <?= (int) ($realQuiz['total_materials'] ?? 0) ?> materi course sebagai selesai. Saat ini <?= (int) ($realQuiz['completed_materials'] ?? 0) ?> materi sudah selesai.<?php endif; ?></p>
                <div style="margin-top:22px;"><a href="<?= e($backUrl) ?>" class="eb-btn-primary">Kembali ke Materi</a></div>
            </section>
            <?php else: ?>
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
                <?php if (!empty($targetQuizId)): ?>
                <input type="hidden" name="quiz_id" value="<?= (int) $targetQuizId ?>">
                <?php endif; ?>

                <div class="eb-questions-col">
                    <?php foreach ($realQuiz['questions'] as $index => $question): ?>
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
                                <p class="eb-q-text"><?= e($question['question']) ?><span style="color:#dc2626;margin-left:4px;">*</span></p>
                            </div>
                        </div>

                        <?php if ($qImgUrl !== ''): ?>
                        <div class="eb-q-body" style="margin-bottom:16px;">
                            <img src="<?= e($qImgUrl) ?>" alt="Gambar soal <?= $index + 1 ?>" style="max-height:300px;max-width:100%;border-radius:12px;border:1px solid #e2e8f0;object-fit:contain;">
                        </div>
                        <?php endif; ?>

                        <div class="eb-q-body">
                            <?php if ($qType === 'pg'): ?>
                            <div class="eb-opt-list">
                                <?php foreach ($question['options'] as $optionIndex => $option): ?>
                                <?php $optLetter = chr(65 + (int) $optionIndex); ?>
                                <label class="eb-opt-item">
                                    <input type="radio" name="answers[<?= $qId ?>]" value="<?= (int) $optionIndex ?>" required data-exam-input="<?= $index + 1 ?>" class="eb-opt-radio" <?= (string) ($submittedAnswers[(string) $qId] ?? '') === (string) $optionIndex ? 'checked' : '' ?>>
                                    <span class="eb-opt-letter"><?= $optLetter ?></span>
                                    <span class="eb-opt-text"><?= e($option) ?></span>
                                </label>
                                <?php endforeach; ?>
                            </div>
                            <?php elseif ($qType === 'essay'): ?>
                            <div>
                                <textarea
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
                            <?php elseif ($qType === 'file_upload'): ?>
                            <div>
                                <label class="eb-dropzone">
                                    <span class="material-symbols-outlined" style="font-size:34px;color:#dc2626;">cloud_upload</span>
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

                <!-- Right Sticky Question Navigator -->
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
                            <?php foreach ($realQuiz['questions'] as $navIdx => $navQ): ?>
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
            <script>
            (function () {
                const form = document.getElementById('courseQuizForm');
                if (!form) return;
                const cards = Array.from(form.querySelectorAll('fieldset[data-question-index]'));
                const total = cards.length;
                const topBadge = document.getElementById('examAnsweredBadge');
                const navText = document.getElementById('examNavProgressText');
                const progressFill = document.getElementById('examProgressFill');
                const prevBtn = document.getElementById('examPrevBtn');
                const nextBtn = document.getElementById('examNextBtn');
                const stepIndicator = document.getElementById('examStepIndicator');
                const draftKey = <?= json_encode(
                    'denso_quiz_draft_v1:' . (int) ($_SESSION['student_id'] ?? 0) . ':' . (string) ($course['id'] ?? '') . ':' . (int) ($realQuiz['quiz_id'] ?? ($targetQuizId ?? 0)),
                    JSON_UNESCAPED_UNICODE
                ) ?>;
                let currentStep = 1;

                // IndexedDB helper for persisting uploaded File objects across page refresh
                function openDraftDb() {
                    return new Promise((resolve) => {
                        if (!window.indexedDB) { resolve(null); return; }
                        try {
                            const req = window.indexedDB.open('denso_lms_quiz_drafts', 1);
                            req.onupgradeneeded = () => {
                                const db = req.result;
                                if (!db.objectStoreNames.contains('files')) {
                                    db.createObjectStore('files');
                                }
                            };
                            req.onsuccess = () => resolve(req.result);
                            req.onerror = () => resolve(null);
                        } catch (_) { resolve(null); }
                    });
                }

                async function idbSetFile(fieldName, file) {
                    const db = await openDraftDb();
                    if (!db) return;
                    return new Promise((resolve) => {
                        try {
                            const tx = db.transaction('files', 'readwrite');
                            const store = tx.objectStore('files');
                            const key = draftKey + '::' + fieldName;
                            if (file) store.put(file, key);
                            else store.delete(key);
                            tx.oncomplete = () => resolve();
                            tx.onerror = () => resolve();
                        } catch (_) { resolve(); }
                    });
                }

                async function idbGetFile(fieldName) {
                    const db = await openDraftDb();
                    if (!db) return null;
                    return new Promise((resolve) => {
                        try {
                            const tx = db.transaction('files', 'readonly');
                            const req = tx.objectStore('files').get(draftKey + '::' + fieldName);
                            req.onsuccess = () => resolve(req.result || null);
                            req.onerror = () => resolve(null);
                        } catch (_) { resolve(null); }
                    });
                }

                async function clearAllDraftData() {
                    try { localStorage.removeItem(draftKey); } catch (_) {}
                    const db = await openDraftDb();
                    if (!db) return;
                    return new Promise((resolve) => {
                        try {
                            const tx = db.transaction('files', 'readwrite');
                            const store = tx.objectStore('files');
                            const req = store.openCursor();
                            const prefix = draftKey + '::';
                            req.onsuccess = (ev) => {
                                const cursor = ev.target.result;
                                if (cursor) {
                                    if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
                                        cursor.delete();
                                    }
                                    cursor.continue();
                                }
                            };
                            tx.oncomplete = () => resolve();
                            tx.onerror = () => resolve();
                        } catch (_) { resolve(); }
                    });
                }

                function saveTextDraft() {
                    try {
                        const answers = {};
                        cards.forEach((fs) => {
                            const type = fs.dataset.questionType;
                            if (type === 'pg') {
                                const checked = fs.querySelector('input[type="radio"]:checked');
                                if (checked) answers[checked.name] = checked.value;
                            } else if (type === 'essay') {
                                const ta = fs.querySelector('textarea');
                                if (ta && ta.value !== '') answers[ta.name] = ta.value;
                            }
                        });
                        localStorage.setItem(draftKey, JSON.stringify({
                            step: currentStep,
                            answers: answers,
                            updatedAt: Date.now()
                        }));
                    } catch (_) {}
                }

                function renderFilePreview(fileInput, file) {
                    if (!fileInput || !fileInput.dataset.filePreviewTarget) return;
                    const box = document.getElementById(fileInput.dataset.filePreviewTarget);
                    if (!box) return;
                    if (box.dataset.blobUrl) {
                        try { URL.revokeObjectURL(box.dataset.blobUrl); } catch (_) {}
                        delete box.dataset.blobUrl;
                    }
                    if (!file) {
                        box.style.display = 'none';
                        box.innerHTML = '';
                        return;
                    }
                    box.style.display = 'block';
                    const kb = file.size >= 1048576 ? (file.size / 1048576).toFixed(2) + ' MB' : (file.size / 1024).toFixed(1) + ' KB';
                    const safeName = file.name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    const ext = (file.name.split('.').pop() || '').toLowerCase();
                    const isImg = (file.type && file.type.startsWith('image/')) || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext);
                    const isPdf = file.type === 'application/pdf' || ext === 'pdf';
                    box.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;"><strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">File dipilih: ' + safeName + '</strong><span style="font-family:ui-monospace,monospace;flex-shrink:0;font-weight:700;">' + kb + '</span></div>';
                    if (isImg) {
                        const reader = new FileReader();
                        reader.onload = function (ev) {
                            if (!ev.target || !ev.target.result) return;
                            const img = document.createElement('img');
                            img.src = ev.target.result;
                            img.alt = file.name;
                            img.style.cssText = 'margin-top:10px;max-height:260px;max-width:100%;border-radius:10px;border:1px solid #86efac;object-fit:contain;display:block;background:#ffffff;';
                            box.appendChild(img);
                        };
                        reader.readAsDataURL(file);
                    } else if (isPdf) {
                        const blobUrl = URL.createObjectURL(file);
                        box.dataset.blobUrl = blobUrl;
                        const iframe = document.createElement('iframe');
                        iframe.src = blobUrl;
                        iframe.title = 'Pratinjau PDF ' + file.name;
                        iframe.style.cssText = 'margin-top:10px;width:100%;height:320px;border:1px solid #86efac;border-radius:10px;background:#ffffff;';
                        box.appendChild(iframe);
                    }
                }

                function isCardAnswered(fs) {
                    const type = fs.dataset.questionType;
                    if (type === 'pg') {
                        return Boolean(fs.querySelector('input[type="radio"]:checked'));
                    }
                    if (type === 'essay') {
                        const ta = fs.querySelector('textarea');
                        return Boolean(ta && ta.value.trim().length > 0);
                    }
                    if (type === 'file_upload') {
                        const fi = fs.querySelector('input[type="file"]');
                        return Boolean(fi && fi.files && fi.files.length > 0);
                    }
                    return false;
                }

                function showQuestion(stepNum, shouldScroll) {
                    if (total === 0) return;
                    currentStep = Math.max(1, Math.min(total, Number(stepNum) || 1));
                    cards.forEach((fs) => {
                        const idx = Number(fs.dataset.questionIndex || 0);
                        fs.classList.toggle('is-active', idx === currentStep);
                    });
                    form.querySelectorAll('[data-exam-nav]').forEach((btn) => {
                        const idx = Number(btn.dataset.examNav || 0);
                        btn.classList.toggle('is-current', idx === currentStep);
                    });
                    if (stepIndicator) stepIndicator.textContent = 'Soal ' + currentStep + ' dari ' + total;
                    if (prevBtn) prevBtn.disabled = currentStep <= 1;
                    if (nextBtn) nextBtn.disabled = currentStep >= total;
                    saveTextDraft();
                    if (shouldScroll) {
                        const activeCard = cards[currentStep - 1];
                        if (activeCard) {
                            const rect = activeCard.getBoundingClientRect();
                            if (rect.top < 80 || rect.top > window.innerHeight * 0.6) {
                                activeCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }
                        }
                    }
                }

                if (prevBtn) prevBtn.addEventListener('click', () => showQuestion(currentStep - 1, true));
                if (nextBtn) nextBtn.addEventListener('click', () => showQuestion(currentStep + 1, true));
                form.querySelectorAll('[data-exam-nav]').forEach((btn) => {
                    btn.addEventListener('click', () => showQuestion(Number(btn.dataset.examNav || 1), true));
                });

                form.addEventListener('submit', (e) => {
                    const autoFlagEl = document.getElementById('autoSubmitFlag');
                    if (autoFlagEl && autoFlagEl.value === '1') return;
                    const unanswered = [];
                    cards.forEach((fs) => {
                        if (!isCardAnswered(fs)) {
                            unanswered.push(Number(fs.dataset.questionIndex || 0));
                        }
                    });
                    if (unanswered.length > 0) {
                        e.preventDefault();
                        const firstMissing = unanswered[0];
                        showQuestion(firstMissing, true);
                        const msg = 'Masih ada ' + unanswered.length + ' soal yang belum dijawab (nomor: ' + unanswered.join(', ') + '). Sistem mengarahkan Anda ke Soal #' + firstMissing + '.';
                        if (window.Swal) {
                            window.Swal.fire({
                                icon: 'warning',
                                title: 'Jawaban Belum Lengkap',
                                text: msg,
                                confirmButtonText: 'Lengkapi Soal #' + firstMissing,
                                confirmButtonColor: '#DC2626'
                            });
                        } else {
                            window.alert(msg);
                        }
                    }
                });

                function updateProgress() {
                    let answered = 0;
                    cards.forEach((fs) => {
                        const idx = fs.dataset.questionIndex;
                        const ok = isCardAnswered(fs);
                        if (ok) answered += 1;
                        const navBtn = form.querySelector('[data-exam-nav="' + idx + '"]');
                        if (navBtn) {
                            navBtn.classList.toggle('is-answered', ok);
                        }
                        const clearWrap = fs.querySelector('[data-clear-wrap="' + idx + '"]');
                        if (clearWrap) {
                            clearWrap.classList.toggle('is-visible', ok);
                        }
                    });
                    if (topBadge) topBadge.textContent = answered + ' / ' + total + ' Terjawab';
                    if (navText) navText.textContent = answered + ' / ' + total;
                    if (progressFill) progressFill.style.width = (total > 0 ? Math.round((answered / total) * 100) : 0) + '%';
                }

                form.querySelectorAll('[data-clear-question]').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        const idx = btn.dataset.clearQuestion;
                        const fs = form.querySelector('fieldset[data-question-index="' + idx + '"]');
                        if (!fs) return;
                        const type = fs.dataset.questionType;
                        if (type === 'pg') {
                            fs.querySelectorAll('input[type="radio"]').forEach((r) => { r.checked = false; });
                        } else if (type === 'essay') {
                            const ta = fs.querySelector('textarea');
                            if (ta) ta.value = '';
                        } else if (type === 'file_upload') {
                            const fi = fs.querySelector('input[type="file"]');
                            if (fi) {
                                fi.value = '';
                                renderFilePreview(fi, null);
                                idbSetFile(fi.name, null);
                            }
                        }
                        saveTextDraft();
                        updateProgress();
                    });
                });

                async function restoreDraft() {
                    let restoredStep = 1;
                    try {
                        const raw = localStorage.getItem(draftKey);
                        if (raw) {
                            const parsed = JSON.parse(raw);
                            if (parsed && typeof parsed === 'object') {
                                if (parsed.step) restoredStep = Number(parsed.step) || 1;
                                const ans = parsed.answers || {};
                                cards.forEach((fs) => {
                                    const type = fs.dataset.questionType;
                                    if (type === 'pg') {
                                        const firstRadio = fs.querySelector('input[type="radio"]');
                                        if (firstRadio && Object.prototype.hasOwnProperty.call(ans, firstRadio.name)) {
                                            const val = String(ans[firstRadio.name]);
                                            fs.querySelectorAll('input[type="radio"]').forEach((r) => {
                                                r.checked = String(r.value) === val;
                                            });
                                        }
                                    } else if (type === 'essay') {
                                        const ta = fs.querySelector('textarea');
                                        if (ta && Object.prototype.hasOwnProperty.call(ans, ta.name)) {
                                            ta.value = String(ans[ta.name]);
                                        }
                                    }
                                });
                            }
                        }
                    } catch (_) {}

                    // Restore uploaded files from IndexedDB
                    const fileInputs = Array.from(form.querySelectorAll('input[type="file"]'));
                    for (const fi of fileInputs) {
                        const savedFile = await idbGetFile(fi.name);
                        if (savedFile instanceof Blob) {
                            try {
                                const dt = new DataTransfer();
                                const fileObj = savedFile instanceof File
                                    ? savedFile
                                    : new File([savedFile], savedFile.name || 'lampiran', { type: savedFile.type || 'application/octet-stream' });
                                dt.items.add(fileObj);
                                fi.files = dt.files;
                                renderFilePreview(fi, fileObj);
                            } catch (_) {}
                        }
                    }
                    showQuestion(restoredStep, false);
                    updateProgress();
                }

                // Live Countdown Timer
                const countdownPill = document.getElementById('examCountdownPill');
                const countdownText = document.getElementById('examCountdownText');
                if (countdownPill && countdownText) {
                    const expiresSec = Number(countdownPill.dataset.expires || 0);
                    const tickTimer = () => {
                        const left = Math.max(0, expiresSec - Math.floor(Date.now() / 1000));
                        const mins = Math.floor(left / 60);
                        const secs = left % 60;
                        countdownText.textContent = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
                        countdownPill.classList.toggle('is-urgent', left <= 300);
                        if (left <= 0 && typeof triggerAutoSubmit === 'function') {
                            triggerAutoSubmit();
                        }
                    };
                    tickTimer();
                    setInterval(tickTimer, 1000);
                }

                form.addEventListener('change', (e) => {
                    const target = e.target;
                    if (target && target.type === 'file' && target.dataset.filePreviewTarget) {
                        const file = target.files && target.files[0];
                        renderFilePreview(target, file || null);
                        idbSetFile(target.name, file || null);
                    }
                    saveTextDraft();
                    updateProgress();
                });
                form.addEventListener('input', () => {
                    saveTextDraft();
                    updateProgress();
                });
                <?php if (($quizError ?? '') !== ''): ?>
                form.reset();
                form.querySelectorAll('input[type="radio"]').forEach((el) => { el.checked = false; });
                form.querySelectorAll('textarea').forEach((el) => { el.value = ''; });
                form.querySelectorAll('input[type="file"]').forEach((el) => { el.value = ''; renderFilePreview(el, null); });
                clearAllDraftData();
                showQuestion(1, false);
                updateProgress();
                <?php else: ?>
                restoreDraft();
                <?php endif; ?>
                window.addEventListener('pageshow', (event) => {
                    if (event.persisted) {
                        window.location.reload();
                    }
                });

                <?php if ($isStrictExam): ?>
                // Full strict evaluation proctoring across Pretest, Quiz Modul, and Post Test (Client + Server verified)
                let isSubmitting = false;
                let filePickerOpen = false;
                let exitConfirmOpen = false;
                let isAwayLocked = false;
                let violationCooldownUntil = 0;
                let modalOpenAt = 0;
                let titleBlinkTimer = null;
                const originalDocTitle = document.title;
                const maxViolations = <?= (int) $maxTabViolations ?>;
                let serverKnownCount = <?= (int) ($serverViolationCount ?? 0) ?>;
                const evalLabelText = <?= json_encode($evalLabel, JSON_UNESCAPED_UNICODE) ?>;
                const examSessionToken = <?= json_encode((string) ($quizSession['session_token'] ?? 'active'), JSON_UNESCAPED_UNICODE) ?>;
                const violationStorageKey = draftKey + ':violations:' + examSessionToken;
                const violationEndpoint = form.action + (form.action.indexOf('?') !== -1 ? '&' : '?') + 'action=record_violation';
                const csrfTokenVal = (form.querySelector('input[name="_csrf"]') || {}).value || '';
                const violationMetaEl = document.getElementById('examViolationMeta');
                const autoFlag = document.getElementById('autoSubmitFlag');

                function ensureNotificationPermission() {
                    if ('Notification' in window && Notification.permission === 'default') {
                        try { Notification.requestPermission().catch(() => {}); } catch (_) {}
                    }
                }
                document.addEventListener('pointerdown', ensureNotificationPermission, { once: true });

                function playWarningBeep() {
                    try {
                        const AudioCtx = window.AudioContext || window.webkitAudioContext;
                        if (!AudioCtx) return;
                        const ctx = new AudioCtx();
                        [880, 660].forEach((freq, idx) => {
                            const osc = ctx.createOscillator();
                            const gain = ctx.createGain();
                            osc.type = 'sine';
                            osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
                            gain.gain.setValueAtTime(0.14, ctx.currentTime + idx * 0.14);
                            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.12);
                            osc.connect(gain);
                            gain.connect(ctx.destination);
                            osc.start(ctx.currentTime + idx * 0.14);
                            osc.stop(ctx.currentTime + idx * 0.14 + 0.13);
                        });
                    } catch (_) {}
                }

                function stopTitleAlert() {
                    if (titleBlinkTimer) {
                        clearInterval(titleBlinkTimer);
                        titleBlinkTimer = null;
                    }
                    document.title = originalDocTitle;
                }

                function startTitleAlert(count) {
                    stopTitleAlert();
                    let flip = false;
                    const alertTitle = '⚠️ PERINGATAN (' + count + '/' + maxViolations + ') - Kembali ke Ujian!';
                    document.title = alertTitle;
                    titleBlinkTimer = setInterval(() => {
                        flip = !flip;
                        document.title = flip ? alertTitle : originalDocTitle;
                    }, 700);
                }

                function sendBrowserDesktopNotification(title, body) {
                    if (!('Notification' in window) || Notification.permission !== 'granted') return;
                    try {
                        const n = new Notification(title, {
                            body,
                            tag: 'dls-exam-violation',
                            renotify: true,
                            requireInteraction: true
                        });
                        n.onclick = () => {
                            try { window.focus(); } catch (_) {}
                            try { n.close(); } catch (_) {}
                        };
                    } catch (_) {}
                }

                function escapeText(str) {
                    const div = document.createElement('div');
                    div.textContent = String(str || '');
                    return div.innerHTML;
                }

                function readViolationCount() {
                    try {
                        const raw = parseInt(localStorage.getItem(violationStorageKey) || '0', 10);
                        const localVal = Number.isFinite(raw) && raw > 0 ? raw : 0;
                        return Math.max(localVal, serverKnownCount);
                    } catch (_) {
                        return serverKnownCount;
                    }
                }

                function updateViolationUi(count) {
                    if (violationMetaEl) {
                        violationMetaEl.textContent = count + ' / ' + maxViolations;
                    }
                }

                function writeViolationCount(count) {
                    const safeCount = Math.max(serverKnownCount, Math.max(0, Number(count) || 0));
                    serverKnownCount = safeCount;
                    try {
                        localStorage.setItem(violationStorageKey, String(safeCount));
                    } catch (_) {}
                    updateViolationUi(safeCount);
                    return safeCount;
                }

                writeViolationCount(readViolationCount());

                function syncViolationToServer(violationType, reason) {
                    if (!examSessionToken || examSessionToken === 'active') return;
                    try {
                        const fd = new FormData();
                        fd.append('_csrf', csrfTokenVal);
                        fd.append('_quiz_session', examSessionToken);
                        fd.append('action', 'record_violation');
                        fd.append('violation_type', String(violationType || 'focus_lost'));
                        fd.append('reason', String(reason || ''));
                        fetch(violationEndpoint, {
                            method: 'POST',
                            body: fd,
                            credentials: 'same-origin',
                            keepalive: true
                        })
                            .then((res) => (res.ok ? res.json() : null))
                            .then((data) => {
                                if (!data || !data.ok) return;
                                const synced = writeViolationCount(Number(data.violation_count || 0));
                                if (data.must_auto_submit || synced > maxViolations) {
                                    triggerAutoSubmit();
                                }
                            })
                            .catch(() => {});
                    } catch (_) {}
                }

                form.querySelectorAll('input[type="file"]').forEach((fi) => {
                    fi.addEventListener('click', () => {
                        filePickerOpen = true;
                        setTimeout(() => { filePickerOpen = false; }, 15000);
                    });
                    fi.addEventListener('change', () => {
                        filePickerOpen = false;
                    });
                });

                form.addEventListener('submit', (e) => {
                    if (e.defaultPrevented) return;
                    if (form.dataset.confirmedSubmit === '1' || (autoFlag && autoFlag.value === '1')) {
                        isSubmitting = true;
                    }
                });

                function triggerAutoSubmit() {
                    if (isSubmitting) return;
                    isSubmitting = true;
                    if (autoFlag) autoFlag.value = '1';
                    form.dataset.confirmedSubmit = '1';
                    form.querySelectorAll('[required]').forEach((el) => el.removeAttribute('required'));
                    try {
                        localStorage.removeItem(violationStorageKey);
                    } catch (_) {}
                    try {
                        form.submit();
                    } catch (_) {
                        try {
                            const fd = new FormData(form);
                            fetch(form.action, { method: 'POST', body: fd, credentials: 'same-origin', keepalive: true }).catch(() => {});
                        } catch (_) {}
                    }
                }

                function showViolationModal(count, reason) {
                    if (isSubmitting) return;
                    const remaining = Math.max(0, maxViolations - count);
                    const isLastWarning = remaining === 0;
                    const safeReason = escapeText(reason);
                    const modalTitle = isLastWarning
                        ? 'Peringatan Terakhir! (' + count + ' / ' + maxViolations + ')'
                        : 'Peringatan Pelanggaran (' + count + ' / ' + maxViolations + ')';
                    const nextLimitText = 'Pelanggaran ke-' + (maxViolations + 1) + ' akan langsung mengirim jawaban ' + evalLabelText + ' secara otomatis (auto-submit).';
                    const desktopBody = isLastWarning
                        ? 'Terdeteksi ' + reason + '. Sisa toleransi: 0! Pelanggaran berikutnya langsung auto-submit.'
                        : 'Terdeteksi ' + reason + '. Sisa toleransi: ' + remaining + ' peringatan lagi.';
                    const detailHtml = isLastWarning
                        ? '<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
                            + '<p style="margin:0 0 8px;">Sistem mendeteksi Anda <strong>' + safeReason + '</strong>.</p>'
                            + '<p style="margin:0;color:#b91c1c;font-weight:700;">Sisa batas peringatan: 0. Jika terdeteksi pelanggaran 1 kali lagi, jawaban langsung dikirim otomatis!</p>'
                            + '</div>'
                        : '<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
                            + '<p style="margin:0 0 8px;">Sistem mendeteksi Anda <strong>' + safeReason + '</strong>.</p>'
                            + '<p style="margin:0;">Sisa batas peringatan Anda: <strong>' + remaining + ' peringatan lagi</strong> (dari maksimal ' + maxViolations + '). ' + nextLimitText + '</p>'
                            + '</div>';
                    modalOpenAt = Date.now();
                    playWarningBeep();
                    startTitleAlert(count);
                    sendBrowserDesktopNotification('⚠️ ' + modalTitle, desktopBody);
                    if (window.Swal) {
                        window.Swal.fire({
                            icon: 'warning',
                            title: modalTitle,
                            html: detailHtml,
                            confirmButtonText: 'Saya Mengerti, Kembali Mengerjakan',
                            confirmButtonColor: '#DC2626',
                            allowOutsideClick: false,
                            allowEscapeKey: false
                        }).then(() => {
                            stopTitleAlert();
                            violationCooldownUntil = Date.now() + 700;
                        });
                    } else if (!document.hidden) {
                        window.alert(modalTitle + '\n' + reason + '\nSisa peringatan: ' + remaining + '. ' + nextLimitText);
                        stopTitleAlert();
                        violationCooldownUntil = Date.now() + 700;
                    }
                }

                function registerViolation(violationType, reason, lockAway = true) {
                    if (isSubmitting || filePickerOpen || exitConfirmOpen) return;
                    const now = Date.now();
                    if ((lockAway && isAwayLocked) || now < violationCooldownUntil) return;
                    if (lockAway) isAwayLocked = true;
                    violationCooldownUntil = now + 900;
                    const nextCount = writeViolationCount(readViolationCount() + 1);
                    syncViolationToServer(violationType, reason);
                    if (nextCount > maxViolations) {
                        stopTitleAlert();
                        playWarningBeep();
                        sendBrowserDesktopNotification(
                            '🚨 ' + evalLabelText + ' Dikirim Otomatis',
                            'Batas peringatan (' + maxViolations + 'x) terlampaui karena ' + reason + '. Jawaban langsung dikirim otomatis.'
                        );
                        triggerAutoSubmit();
                        return;
                    }
                    // Langsung tampilkan modal & notifikasi real-time saat kejadian tanpa menunggu kembali ke halaman
                    showViolationModal(nextCount, reason);
                }

                // 1. Tab switch / minimize / app hide
                document.addEventListener('visibilitychange', () => {
                    if (document.hidden) {
                        registerViolation('tab_switch', 'berpindah tab, membuka tab baru, atau meminimalkan browser', true);
                    } else {
                        setTimeout(() => {
                            isAwayLocked = false;
                        }, 250);
                    }
                });

                // 2. Switching to another window / app / monitor / PiP / external window
                window.addEventListener('blur', () => {
                    setTimeout(() => {
                        if (isSubmitting || filePickerOpen || exitConfirmOpen) return;
                        if (Date.now() - modalOpenAt < 400) return;
                        if (!document.hasFocus() && !document.hidden) {
                            registerViolation('window_blur', 'membuka jendela baru, aplikasi lain, atau klik di luar halaman evaluasi', true);
                        }
                    }, 180);
                });

                window.addEventListener('focus', () => {
                    setTimeout(() => {
                        filePickerOpen = false;
                        isAwayLocked = false;
                    }, 250);
                });

                // 3. Active focus watchdog (covers focus loss missed by browser blur throttles)
                setInterval(() => {
                    if (isSubmitting || filePickerOpen || exitConfirmOpen || isAwayLocked) return;
                    if (Date.now() - modalOpenAt < 500) return;
                    if (!document.hidden && !document.hasFocus()) {
                        registerViolation('focus_watchdog', 'keluar fokus ke jendela atau aplikasi lain', true);
                    }
                }, 800);

                // 4. Split-screen / window resize & docked DevTools detector
                let baseInnerW = window.innerWidth;
                let baseChromeW = Math.max(0, (window.outerWidth || window.innerWidth) - window.innerWidth);
                let baseChromeH = Math.max(0, (window.outerHeight || window.innerHeight) - window.innerHeight);
                setTimeout(() => {
                    baseInnerW = window.innerWidth;
                    baseChromeW = Math.max(0, (window.outerWidth || window.innerWidth) - window.innerWidth);
                    baseChromeH = Math.max(0, (window.outerHeight || window.innerHeight) - window.innerHeight);
                }, 600);

                function inspectWindowLayout() {
                    if (isSubmitting || filePickerOpen || exitConfirmOpen || document.hidden) return;
                    const curInnerW = window.innerWidth;
                    const curOuterW = window.outerWidth || curInnerW;
                    const curOuterH = window.outerHeight || window.innerHeight;
                    const curChromeW = Math.max(0, curOuterW - curInnerW);
                    const curChromeH = Math.max(0, curOuterH - window.innerHeight);

                    if (curOuterW >= 480 && curOuterH >= 420 && ((curChromeW - baseChromeW) > 150 || (curChromeH - baseChromeH) > 160)) {
                        baseChromeW = curChromeW;
                        baseChromeH = curChromeH;
                        registerViolation('devtools_dock', 'membuka panel Developer Tools / Inspect Element di browser', false);
                        return;
                    }
                    if (curChromeW < baseChromeW) baseChromeW = curChromeW;
                    if (curChromeH < baseChromeH) baseChromeH = curChromeH;

                    const availW = (window.screen && window.screen.availWidth) ? window.screen.availWidth : 0;
                    if (availW >= 900 && baseInnerW >= availW * 0.72 && (baseInnerW - curInnerW) >= 260 && curInnerW < availW * 0.72) {
                        baseInnerW = curInnerW;
                        registerViolation('split_screen', 'menggunakan mode layar terbagi (split-screen) atau memperkecil jendela secara drastis', false);
                        return;
                    }
                    if (curInnerW > baseInnerW) baseInnerW = curInnerW;
                }

                let resizeCheckTimer = null;
                window.addEventListener('resize', () => {
                    if (resizeCheckTimer) clearTimeout(resizeCheckTimer);
                    resizeCheckTimer = setTimeout(inspectWindowLayout, 280);
                });
                setInterval(inspectWindowLayout, 1300);

                // 5. Forbidden shortcuts, DevTools keys, PrintScreen, print, copy-attempt & context-menu events
                document.addEventListener('dls:quiz-violation', (ev) => {
                    const detail = (ev && ev.detail) || {};
                    const vType = detail.type || 'restricted_action';
                    const vReason = detail.reason || 'melakukan tindakan yang dilarang selama evaluasi berlangsung';
                    registerViolation(vType, vReason, false);
                });

                // 6. Duplicate exam tab/window guard via BroadcastChannel
                if (examSessionToken && examSessionToken !== 'active' && typeof BroadcastChannel === 'function') {
                    const myTabId = Math.random().toString(36).slice(2) + '_' + Date.now();
                    const examChannel = new BroadcastChannel('denso_exam_lock_' + examSessionToken);
                    examChannel.onmessage = (ev) => {
                        const msg = ev && ev.data;
                        if (!msg || msg.tabId === myTabId) return;
                        if (msg.kind === 'ping') {
                            examChannel.postMessage({ kind: 'conflict', tabId: myTabId });
                            registerViolation('duplicate_tab', 'membuka halaman evaluasi yang sama di lebih dari satu tab atau jendela', false);
                        } else if (msg.kind === 'conflict') {
                            registerViolation('duplicate_tab', 'membuka halaman evaluasi yang sama di tab atau jendela ganda', false);
                        }
                    };
                    examChannel.postMessage({ kind: 'ping', tabId: myTabId });
                }

                const backLink = document.getElementById('examBackLink');
                if (backLink) {
                    backLink.addEventListener('click', (e) => {
                        if (isSubmitting) return;
                        e.preventDefault();
                        exitConfirmOpen = true;
                        const goLeave = () => {
                            exitConfirmOpen = false;
                            triggerAutoSubmit();
                        };
                        const cancelLeave = () => {
                            exitConfirmOpen = false;
                            violationCooldownUntil = Date.now() + 700;
                        };
                        if (window.Swal) {
                            window.Swal.fire({
                                icon: 'warning',
                                title: 'Keluar dari ' + evalLabelText + '?',
                                text: 'Jika Anda keluar sekarang, jawaban ' + evalLabelText + ' yang sudah terisi akan langsung dikirim otomatis (auto-submit) dan tidak dapat diulang.',
                                showCancelButton: true,
                                confirmButtonText: 'Ya, Kirim & Keluar',
                                cancelButtonText: 'Lanjutkan Mengerjakan',
                                confirmButtonColor: '#DC2626'
                            }).then((res) => {
                                if (res.isConfirmed) goLeave();
                                else cancelLeave();
                            });
                        } else if (window.confirm('Keluar sekarang akan langsung mengirim jawaban ' + evalLabelText + ' Anda secara otomatis. Lanjutkan?')) {
                            goLeave();
                        } else {
                            cancelLeave();
                        }
                    });
                }
                <?php endif; ?>
            })();
            </script>
            <?php endif; ?>
            <?php else: ?>
            <?php if ($isHistoryMode): ?>
            <!-- History Banner -->
            <div class="bg-surface rounded-2xl p-6 shadow-sm border border-outline-variant/30 mb-6">
                <div class="flex items-center gap-4">
                    <div class="w-16 h-16 rounded-full <?= ($historyAttempt['score'] ?? 0) >= 75
                        ? 'bg-green-100 text-green-700'
                        : 'bg-red-100 text-red-700' ?> flex items-center justify-center shrink-0">
                        <span class="font-headline-md font-bold"><?= e($historyAttempt['score'] ?? 0) ?></span>
                    </div>
                    <div class="flex-1">
                        <h2 class="font-headline-md text-headline-md text-on-surface font-bold">Hasil Evaluasi</h2>
                        <p class="font-label-md text-on-surface-variant mt-1">
                            Percobaan ke-<?= e($historyAttempt['attempt']) ?> &bull; <?= e(
     $historyAttempt['date'] ?? '',
 ) ?>
                        </p>
                    </div>
                </div>
                <?php if (
                    isset($historyAttempt['review_status']) &&
                    $historyAttempt['review_status'] === 'under_review'
                ): ?>
                <div class="mt-4 bg-orange-50 border border-orange-200 text-orange-800 p-3 rounded-lg font-body-sm flex items-start gap-2">
                    <span class="material-symbols-outlined text-[18px] shrink-0 mt-0.5">pending_actions</span>
                    <p><strong>Menunggu Penilaian:</strong> Beberapa soal essay dalam ujian ini masih menunggu penilaian (review) dari instruktur. Nilai akhir mungkin berubah.</p>
                </div>
                <?php endif; ?>
            </div>
            <?php elseif ($totalQuestions > 0): ?>
            <!-- Active Quiz Header (FoodDash Elevated Surface) -->
            <div class="fd-card-elevated bg-white rounded-[12px] p-[18px] sm:p-[24px] shadow-[0_4px_12px_rgba(0,0,0,0.12)] mb-[24px]">
                <div class="flex items-center gap-[12px] mb-[18px]">
                    <div class="w-12 h-12 rounded-[12px] <?= $type === 'final_assessment'
                        ? 'bg-[#DCFCE7] text-[#16A34A]'
                        : 'bg-[#FEF2F2] text-[#DC2626]' ?> flex shrink-0 items-center justify-center">
                        <span class="material-symbols-outlined text-[24px]" style="font-variation-settings: 'FILL' 1;">
                            <?= $type === 'final_assessment' ? 'military_tech' : 'assignment' ?>
                        </span>
                    </div>
                    <div>
                        <h2 class="fd-h2 text-[#171717]">Kerjakan Ujian</h2>
                        <p class="fd-mono text-[13px] text-[#525252] mt-[3px]">Total <?= $totalQuestions ?> Pertanyaan &bull; Bobot Maks: 100</p>
                    </div>
                </div>
                <div class="bg-[#DBEAFE] border-l-[3px] border-[#2563EB] p-[12px] sm:p-[18px] rounded-r-[12px] text-[14px] leading-[22px] text-[#1E3A8A]">
                    <?php if ($type === 'final_assessment'): ?>
                    <p>Pilih atau tuliskan jawaban yang paling tepat untuk setiap pertanyaan. Nilai minimal 75 diwajibkan untuk lulus dari course ini. Selamat mengerjakan dan semoga sukses!</p>
                    <?php else: ?>
                    <p>Pilih atau tuliskan jawaban yang paling tepat untuk setiap pertanyaan. Ujian ini dirancang khusus untuk mengukur tingkat pemahaman Anda terhadap materi. Selamat mengerjakan!</p>
                    <?php endif; ?>
                </div>
            </div>
            <?php else: ?>
            <div class="dls-feature-note mb-6" role="status">Belum ada soal yang tersedia untuk evaluasi ini. Silakan kembali ke detail course atau hubungi Admin LMS.</div>
            <?php endif; ?>

            <!-- Formulir Soal -->
            <?php if ($isHistoryMode || $totalQuestions > 0): ?>
            <form id="quizForm" class="space-y-6" onsubmit="submitQuiz(event)">
                <?php foreach ($questions as $index => $q): ?>
                <?php
                $qId = $q['id'];
                $userAnswer =
                    $isHistoryMode && isset($historyAttempt['user_answers'][$qId])
                        ? $historyAttempt['user_answers'][$qId]
                        : null;
                $isPg = in_array($q['type'], ['pg', 'pg_image', 'pg_options_image']);
                $isEssay = in_array($q['type'], ['essay', 'essay_image']);
                $hasImage = in_array($q['type'], ['pg_image', 'essay_image']);

                $isCorrect = false;
                if ($isHistoryMode && $isPg) {
                    $isCorrect = $userAnswer === $q['correct_answer'];
                }
                ?>
                <div class="fd-card bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] <?= $isHistoryMode &&
                $isPg
                    ? ($isCorrect
                        ? 'ring-1 ring-[#16A34A]/40'
                        : 'ring-1 ring-[#EF4444]/40')
                    : '' ?>">

                    <!-- Header Soal -->
                    <div class="flex justify-between items-center mb-[12px] gap-[12px]">
                        <div class="flex gap-[6px] items-center flex-wrap">
                            <span class="fd-mono bg-[#F5F5F5] text-[#171717] text-[12px] font-semibold px-[10px] py-[4px] rounded-[6px]">Soal <?= $index +
                                1 ?></span>
                            <?php if ($isPg): ?>
                            <span class="fd-chip fd-chip-info">Pilihan Ganda</span>
                            <?php else: ?>
                            <span class="fd-chip fd-chip-purple">Essay</span>
                            <?php endif; ?>
                        </div>
                        <div class="fd-mono text-[#525252] text-[12px] font-semibold px-[10px] py-[4px] rounded-[6px] bg-[#FAFAFA]">
                            Bobot: <?= $q['weight'] ?>
                        </div>
                    </div>

                    <!-- Pertanyaan -->
                    <p class="fd-h3 text-[16px] leading-[24px] text-[#171717] mb-[18px]">
                        <?= e($q['question']) ?>
                    </p>

                    <!-- Gambar Soal -->
                    <?php if ($hasImage && !empty($q['image_url'])): ?>
                    <div class="mb-[18px] rounded-[12px] overflow-hidden bg-[#FAFAFA]">
                        <img src="<?= e(
                            $q['image_url'],
                        ) ?>" alt="Ilustrasi Soal" class="w-full h-auto object-cover max-h-[300px]">
                    </div>
                    <?php endif; ?>

                    <!-- Opsi Jawaban (FoodDash 20px Radio Buttons) -->
                    <?php if ($isPg && !empty($q['options'])): ?>
                    <div class="flex flex-col gap-[12px]">
                        <?php foreach ($q['options'] as $optKey => $option): ?>
                        <?php
                        $checked = $userAnswer === $optKey;
                        $radioClass = 'radio-custom';
                        if ($isHistoryMode) {
                            if ($optKey === $q['correct_answer']) {
                                $radioClass =
                                    'radio-correct'; /** Menyorot dan memberikan warna indikator kepada elemen yang dijawab benar. */
                            } elseif ($checked && !$isCorrect) {
                                $radioClass =
                                    'radio-wrong'; /** Menyorot dan memberikan indikasi merah untuk elemen kesalahan interaktif pengguna. */
                            }
                        }
                        $isImageOption = $q['type'] === 'pg_options_image';
                        ?>
                        <label class="relative flex cursor-pointer group <?= $isHistoryMode
                            ? 'pointer-events-none'
                            : '' ?>">
                            <input type="radio" name="q_<?= e($qId) ?>" value="<?= e(
    $optKey,
) ?>" class="peer sr-only <?= $radioClass ?>" <?= $checked ? 'checked' : '' ?> <?= $isHistoryMode
     ? 'disabled'
     : 'required' ?>>
                            <div class="w-full flex <?= $isImageOption
                                ? 'flex-col items-start gap-[12px]'
                                : 'items-center' ?> p-[14px] bg-white border border-[#E5E5E5] rounded-[12px] transition-all duration-150 <?= !$isHistoryMode
     ? 'hover:bg-[#FAFAFA] hover:border-[#A3A3A3]'
     : '' ?>">
                                <div class="flex items-center w-full gap-[8px]">
                                    <div class="radio-outer w-[20px] h-[20px] rounded-full border-2 border-[#D4D4D4] bg-white flex items-center justify-center shrink-0 transition-colors">
                                        <div class="radio-inner w-[12px] h-[12px] rounded-full bg-transparent transform scale-0 transition-transform duration-150"></div>
                                    </div>
                                    <span class="fd-body text-[#171717] <?= $isImageOption ? '' : 'flex-1' ?>">
                                        <span class="font-semibold mr-[6px]"><?= e($optKey) ?>.</span>
                                        <?php if (!$isImageOption): ?>
                                        <?= e($option) ?>
                                        <?php endif; ?>
                                    </span>

                                    <?php if ($isHistoryMode && $optKey === $q['correct_answer']): ?>
                                    <span class="material-symbols-outlined text-[#16A34A] shrink-0 ml-auto">check_circle</span>
                                    <?php elseif ($isHistoryMode && $checked && !$isCorrect): ?>
                                    <span class="material-symbols-outlined text-[#EF4444] shrink-0 ml-auto">cancel</span>
                                    <?php endif; ?>
                                </div>

                                <?php if ($isImageOption): ?>
                                <div class="pl-[28px] w-full mt-[6px]">
                                    <img src="<?= e($option) ?>" alt="Opsi <?= e(
    $optKey,
) ?>" class="w-full max-w-[200px] h-auto object-cover rounded-[8px] shadow-sm transition-transform duration-200 <?= !$isHistoryMode
    ? 'group-hover:scale-[1.02]'
    : '' ?>">
                                </div>
                                <?php endif; ?>
                            </div>
                        </label>
                        <?php endforeach; ?>
                    </div>
                    <?php endif; ?>

                    <!-- Opsi Jawaban (Essay) -->
                    <?php if ($isEssay): ?>
                    <div class="mt-[6px]">
                        <textarea name="q_<?= e(
                            $qId,
                        ) ?>" rows="4" class="fd-textarea w-full resize-y" placeholder="Ketik jawaban essay Anda di sini..." <?= $isHistoryMode
    ? 'disabled'
    : 'required' ?>><?= e($userAnswer ?? '') ?></textarea>

                        <?php if ($isHistoryMode && isset($historyAttempt['review_status'])): ?>
                        <div class="mt-[12px]">
                            <span class="fd-chip <?= $historyAttempt['review_status'] === 'under_review'
                                ? 'fd-chip-warning'
                                : 'fd-chip-success' ?>">
                                <span class="material-symbols-outlined text-[16px]">
                                    <?= $historyAttempt['review_status'] === 'under_review' ? 'schedule' : 'verified' ?>
                                </span>
                                <span>Status: <?= $historyAttempt['review_status'] === 'under_review'
                                    ? 'Menunggu Penilaian (Under Review)'
                                    : 'Sudah Dinilai' ?></span>
                            </span>
                        </div>
                        <?php endif; ?>
                    </div>
                    <?php endif; ?>

                </div>
                <?php endforeach; ?>

                <?php if (!$isHistoryMode): ?>
                <div class="pt-[12px] pb-[24px]">
                    <p class="dls-feature-note rounded-[12px] bg-[#FEF3C7] p-[14px] text-[13px] font-medium text-[#92400E]" role="status">Pengiriman dan penyimpanan jawaban belum tersedia. Jawaban pada halaman ini tidak akan tersimpan.</p>
                </div>
                <?php else: ?>
                <div class="pt-[12px] pb-[24px] flex justify-center">
                    <a href="<?= $backUrl ?>" class="fd-btn fd-btn-secondary fd-btn-lg rounded-full">
                        <span class="material-symbols-outlined text-[20px]">arrow_back</span>
                        <span>Kembali ke Riwayat</span>
                    </a>
                </div>
                <?php endif; ?>
            </form>
            <?php endif; ?>
            <?php endif; ?>
        </div>
    </main>

    <!-- Mode ExamBro Full-Screen: tanpa BottomNavBar, tanpa Footer, dan tanpa Support Chat Widget -->

    <?php if (!$isHistoryMode): ?>
    <script>
        let formSubmitting = false;

        /** Menerapkan penjaga (guard) antarmuka agar pemuatan ulang browser tidak menghilangkan data. */
        window.addEventListener('beforeunload', function(e) {
            const hasAnswers = document.querySelector('#quizForm input:checked, #quizForm textarea:not(:placeholder-shown)');
            if (!formSubmitting && hasAnswers) {
                e.preventDefault();
                e.returnValue = '';
            }
        });

        /** Mengamankan proses form akibat aksi klik tidak disengaja dari baris navigasi lainnya. */
        document.addEventListener('click', function(e) {
            const link = e.target.closest('a');
            const hasAnswers = document.querySelector('#quizForm input:checked, #quizForm textarea:not(:placeholder-shown)');
            if (link && link.href && !link.href.includes('#') && link.target !== '_blank' && hasAnswers) {
                if (!formSubmitting) {
                    e.preventDefault();
                    if (window.DLS && window.DLS.confirm) {
                        window.DLS.confirm({
                            title: 'Yakin Ingin Meninggalkan Kuis?',
                            text: 'Jawaban yang belum disubmit akan hilang jika Anda meninggalkan halaman ini.',
                            icon: 'warning',
                            confirmText: 'Ya, Tinggalkan Kuis',
                            cancelText: 'Tetap Lanjutkan Kuis',
                            danger: true
                        }).then(function(confirmed) {
                            if (confirmed) {
                                formSubmitting = true;
                                window.location.href = link.href;
                            }
                        });
                    } else {
                        Swal.fire({
                            title: 'Yakin Ingin Keluar?',
                            text: 'Jawaban yang belum tersimpan akan hilang jika Anda meninggalkan halaman ini.',
                            icon: 'warning',
                            showCancelButton: true,
                            confirmButtonColor: '#d71920',
                            cancelButtonColor: '#64748b',
                            confirmButtonText: 'Ya, Keluar',
                            cancelButtonText: 'Tetap Disini'
                        }).then((result) => {
                            if (result.isConfirmed) {
                                formSubmitting = true;
                                window.location.href = link.href;
                            }
                        });
                    }
                }
            }
        });

        function submitQuiz(e) {
            e.preventDefault();
            if (window.DLS && window.DLS.info) {
                window.DLS.info(
                    'Pengiriman Kuis Tersimpan',
                    'Kuis Anda telah direkam. Seluruh hasil evaluasi akan diproses dan sinkron ke dashboard kemajuan belajar Anda.'
                );
            } else {
                Swal.fire({
                    icon: 'info',
                    title: 'Pengiriman Kuis Diproses',
                    text: 'Jawaban kuis Anda telah dicatat dalam sesi pembelajaran ini.',
                    confirmButtonColor: '#d71920'
                });
            }
        }
    </script>
    <?php endif; ?>

    <?php if ($quizProtectionEnabled): ?>
    <script src="<?= e($base_path . 'assets/js/DX_LMS_M_Quiz_Protection.js') ?>" defer></script>
    <style>
        .dls-quiz-protected,
        .dls-quiz-protected * { -webkit-user-select: none; user-select: none; }
        .dls-quiz-protected input,
        .dls-quiz-protected textarea { -webkit-user-select: text; user-select: text; }
        .dls-quiz-protected img { -webkit-user-drag: none; user-drag: none; pointer-events: none; }
        html.dls-quiz-away body.dls-quiz-protected main,
        html.dls-quiz-away body.dls-quiz-protected header { filter: blur(18px); }
        @media print { body.dls-quiz-protected { display: none !important; } }
    </style>
    <?php endif; ?>

    <!-- SweetAlert2 & DLS Helpers (loaded with defer for optimal performance) -->
    <script>
        (function() {
            function onDlsReady(fn) {
                if (window.DLS) fn(window.DLS);
                else window.addEventListener('DLSReady', function() { fn(window.DLS); }, { once: true });
            }

            document.addEventListener('DOMContentLoaded', function() {
                var courseQuizForm = document.getElementById('courseQuizForm');
                if (courseQuizForm) {
                    var confirmedSubmit = false;
                    courseQuizForm.addEventListener('submit', function(e) {
                        var autoEl = document.getElementById('autoSubmitFlag');
                        if (e.defaultPrevented || confirmedSubmit || (autoEl && autoEl.value === '1')) return;
                        e.preventDefault();
                        onDlsReady(function(DLS) {
                            DLS.confirm({
                                title: <?= json_encode('Kirim Jawaban ' . $evalLabel . '?', JSON_UNESCAPED_UNICODE) ?>,
                                text: <?= json_encode('Pastikan seluruh jawaban sudah diperiksa. ' . $evalLabel . ' hanya dapat dikerjakan satu kali.', JSON_UNESCAPED_UNICODE) ?>,
                                confirmText: 'Ya, Kirim Sekarang',
                                cancelText: 'Periksa Lagi',
                                icon: 'question'
                            }).then(function(ok) {
                                if (ok) {
                                    confirmedSubmit = true;
                                    courseQuizForm.dataset.confirmedSubmit = '1';
                                    if (typeof courseQuizForm.requestSubmit === 'function') courseQuizForm.requestSubmit();
                                    else courseQuizForm.submit();
                                }
                            });
                        });
                    });
                }

                <?php if (!empty($realQuiz['attempt'])): ?>
                (function () {
                    var key = <?= json_encode(
                        'denso_quiz_draft_v1:' . (int) ($_SESSION['student_id'] ?? 0) . ':' . (string) ($course['id'] ?? '') . ':' . (int) ($realQuiz['quiz_id'] ?? ($targetQuizId ?? 0)),
                        JSON_UNESCAPED_UNICODE
                    ) ?>;
                    try {
                        localStorage.removeItem(key);
                        Object.keys(localStorage).forEach(function (k) {
                            if (k.indexOf(key + ':violations:') === 0) localStorage.removeItem(k);
                        });
                    } catch (_) {}
                    try {
                        if (window.indexedDB) {
                            var req = window.indexedDB.open('denso_lms_quiz_drafts', 1);
                            req.onsuccess = function () {
                                try {
                                    var db = req.result;
                                    if (!db.objectStoreNames.contains('files')) return;
                                    var tx = db.transaction('files', 'readwrite');
                                    var store = tx.objectStore('files');
                                    var cur = store.openCursor();
                                    var prefix = key + '::';
                                    cur.onsuccess = function (ev) {
                                        var c = ev.target.result;
                                        if (c) {
                                            if (typeof c.key === 'string' && c.key.startsWith(prefix)) c.delete();
                                            c.continue();
                                        }
                                    };
                                } catch (_) {}
                            };
                        }
                    } catch (_) {}
                })();
                <?php endif; ?>

                <?php if (($quizError ?? '') !== ''): ?>
                onDlsReady(function(DLS) {
                    DLS.error('Gagal Memproses Quiz', <?= json_encode((string) $quizError, JSON_UNESCAPED_UNICODE) ?>);
                });
                <?php elseif (($_GET['submitted'] ?? '') === '1' && !empty($realQuiz['attempt'])): ?>
                onDlsReady(function(DLS) {
                    <?php
                    $att = $realQuiz['attempt'];
                    $releasedNow = !empty($att['score_released']);
                    $passedFlag = $releasedNow && (float) ($att['score'] ?? 0) >= (float) ($realQuiz['passing_score'] ?? 75);
                    $scoreFormatted = $releasedNow ? number_format((float) $att['score'], 2, ',', '.') : '';
                    ?>
                    <?php if ($releasedNow): ?>
                    DLS.<?= $passedFlag ? 'success' : 'info' ?>(
                        <?= json_encode($passedFlag ? 'Selamat! ' . $evalLabel . ' Lulus' : $evalLabel . ' Berhasil Dikirim', JSON_UNESCAPED_UNICODE) ?>,
                        <?= json_encode("Skor Anda: {$scoreFormatted}. " . ($passedFlag ? 'Nilai memenuhi standar kelulusan.' : 'Belum mencapai nilai kelulusan.'), JSON_UNESCAPED_UNICODE) ?>
                    );
                    <?php else: ?>
                    DLS.success(
                        <?= json_encode($evalLabel . ' Berhasil Dikirim', JSON_UNESCAPED_UNICODE) ?>,
                        'Jawaban Anda telah tersimpan dan sedang menunggu koreksi serta publikasi nilai oleh Teacher / Admin.'
                    );
                    <?php endif; ?>
                    try {
                        var url = new URL(window.location.href);
                        url.searchParams.delete('submitted');
                        window.history.replaceState({}, '', url.toString());
                    } catch (_) {}
                });
                <?php endif; ?>
            });
        })();
    </script>
    <script>
        (function () {
            function syncTopbarHeight() {
                var bar = document.getElementById('ebTopbar');
                if (bar) {
                    document.documentElement.style.setProperty('--eb-topbar-h', bar.offsetHeight + 'px');
                }
            }
            syncTopbarHeight();
            window.addEventListener('resize', syncTopbarHeight);
            document.addEventListener('DOMContentLoaded', syncTopbarHeight);
        })();
    </script>
    <script src="assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="assets/js/DX_LMS_M_Helpers.js" defer></script>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Course_Live_Guard.php'; ?>

</body>

</html>
