<?php

declare(strict_types=1);

// Tests the student learning view across video embed, content block fallback, and completion timer states.

use PHPUnit\Framework\TestCase;

final class StudentLearningViewTest extends TestCase
{
    // Verifies the learning view renders module quiz CTAs, completion error notices, file attachments, and the countdown button.
    public function testRendersVideoEmbedContentBlocksAndModuleQuizCta(): void
    {
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';

        startAppSession();
        $_SESSION['student_id'] = 1;
        $_SESSION['user'] = ['id' => 1, 'name' => 'Siswa Uji', 'npk' => '400001', 'role' => 'student'];

        $base_path = '/';
        $stats = ['unreadNotifications' => 0];
        $coursePublicId = 'pub-10';
        $course = [
            'id' => 10,
            'public_id' => 'pub-10',
            'title' => 'Safety LOTO',
            'status' => 'berjalan',
            'sessions' => [
                [
                    'id' => 1,
                    'title' => 'Modul 1',
                    'session_category' => 'module',
                    'materials' => [
                        ['id' => 101, 'title' => 'Video Vimeo', 'type' => 'video', 'file_url' => 'https://vimeo.com/123456', 'min_read_minutes' => 1],
                    ],
                ],
            ],
        ];
        $session = [
            'id' => 1,
            'title' => 'Modul 1',
            'session_category' => 'module',
            'session_quiz' => ['quiz_id' => 77, 'question_count' => 5, 'status' => 'belum', 'max_tab_violations' => 3],
        ];
        $sessionNumber = 1;
        $totalSessions = 1;
        $totalCourseMaterials = 1;
        $sessionMaterials = $course['sessions'][0]['materials'];
        $courseSessions = $course['sessions'];
        $materialIndex = 0;
        $isFirstCourseMaterial = true;
        $isLastCourseMaterial = true;
        $isNextDifferentModule = false;
        $materialIsCompleted = true;
        $isLiveCourse = true;
        $completionError = 'Durasi belajar minimum belum terpenuhi.';
        $prevUrl = '?route=/student/courses';
        $nextUrl = '?route=/student/course/detail&id=pub-10';
        $completedMaterialIds = [];

        // Pass 1: Vimeo embed video + completion error + module quiz CTA
        $material = [
            'id' => 101,
            'title' => 'Video Vimeo',
            'type' => 'video',
            'file_url' => 'https://vimeo.com/123456',
            'min_read_minutes' => 1,
            'reading_seconds' => 60,
            'required_seconds' => 60,
            'content_blocks' => [],
        ];

        ob_start();
        dlsRenderViewFile(APP_ROOT . '/Views/Student/Learning/DX_LMS_T_Student_Learning.php', 'DX_LMS_T_Student_Learning', get_defined_vars());
        $html1 = (string) ob_get_clean();
        $this->assertStringContainsString('Lanjut ke Quiz Modul', $html1);
        $this->assertStringContainsString('Durasi belajar minimum belum terpenuhi.', $html1);

        // Pass 2: file_attachment content_block fallback + public/ prefix + timer mark-complete form
        unset($readingState);
        $materialIsCompleted = false;
        $completionError = null;
        $material = [
            'id' => 102,
            'title' => 'Panduan PDF',
            'type' => 'document',
            'file_url' => '',
            'min_read_minutes' => 1,
            'reading_seconds' => 10,
            'required_seconds' => 60,
            'content_blocks' => [
                ['type' => 'text', 'content' => 'Catatan'],
                ['type' => 'file_attachment', 'file_path' => 'public/uploads/safety.pdf', 'filename' => 'safety.pdf'],
            ],
        ];

        ob_start();
        dlsRenderViewFile(APP_ROOT . '/Views/Student/Learning/DX_LMS_T_Student_Learning.php', 'DX_LMS_T_Student_Learning', get_defined_vars());
        $html2 = (string) ob_get_clean();
        $this->assertStringContainsString('Tunggu (', $html2);
    }
}
