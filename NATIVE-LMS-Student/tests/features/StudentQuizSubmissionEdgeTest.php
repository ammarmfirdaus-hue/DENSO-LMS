<?php

declare(strict_types=1);

// Edge-case tests for quiz file upload validation and strict vs. partial quiz answer submission rules.

use PHPUnit\Framework\TestCase;

final class StudentQuizSubmissionEdgeTest extends TestCase
{
    // Verifies file size, extension, and MIME guards alongside strict required-answer checks and allowPartial submission behavior.
    public function testSaveQuizAnswerFileGuardsAndPartialSubmitValidation(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';

        $savedPaths = [];

        // 1. File size = 0 / > 10MB
        try {
            saveQuizAnswerUploadedFile(['name' => 'empty.pdf', 'size' => 0, 'tmp_name' => ''], 1, 10, $savedPaths);
            $this->fail('Expected size exception');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('10 MB', $e->getMessage());
        }

        // 2. Disallowed extension (.exe)
        try {
            saveQuizAnswerUploadedFile(['name' => 'bad.exe', 'size' => 100, 'tmp_name' => ''], 1, 10, $savedPaths);
            $this->fail('Expected extension exception');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Format file', $e->getMessage());
        }

        // 3. Valid extension with mismatched MIME content
        $tmpTxt = tempnam(sys_get_temp_dir(), 'dls_qa_') ?: '/tmp/dls_qa_txt';
        file_put_contents($tmpTxt, 'just plain text not pdf');
        try {
            saveQuizAnswerUploadedFile(['name' => 'fake.pdf', 'size' => 23, 'tmp_name' => $tmpTxt], 1, 10, $savedPaths);
            $this->fail('Expected MIME mismatch exception');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Tipe konten', $e->getMessage());
        } finally {
            @unlink($tmpTxt);
        }

        // 4. Seed self-contained quiz with PG + Essay + file_upload on DX-K3-001
        $pdo = db();
        $courseId = (int) $pdo->query("SELECT course_id FROM courses WHERE course_code = 'DX-K3-001' LIMIT 1")->fetchColumn();
        $pdo->prepare("INSERT IGNORE INTO course_enrollments (course_id, student_id, enrollment_status) VALUES (?, 1, 'active')")->execute([$courseId]);
        $pdo->prepare("INSERT INTO material_progress (student_id, material_id, progress_status)
                    SELECT 1, m.material_id, 'completed'
                    FROM course_materials m JOIN course_sessions s ON s.session_id = m.session_id
                    WHERE s.course_id = ?
                    ON DUPLICATE KEY UPDATE progress_status = 'completed'")->execute([$courseId]);

        $pdo->prepare("INSERT INTO course_quizzes (course_id, session_id, quiz_type, title, passing_score, max_tab_violations, status) VALUES (?, 0, 'module_quiz', 'Edge Quiz', 75, 3, 'published')")
            ->execute([$courseId]);
        $quizId = (int) $pdo->lastInsertId();

        try {
            $pdo->prepare("INSERT INTO course_quiz_questions (quiz_id, question_type, question_text, options, correct_option, points, sort_order) VALUES (?, 'pg', 'PG Soal?', ?, 0, 40, 1)")
                ->execute([$quizId, json_encode(['Benar', 'Salah'])]);
            $qPg = (int) $pdo->lastInsertId();

            $pdo->prepare("INSERT INTO course_quiz_questions (quiz_id, question_type, question_text, options, correct_option, points, sort_order) VALUES (?, 'essay', 'Essay Soal?', '[]', 0, 30, 2)")
                ->execute([$quizId]);
            $qEssay = (int) $pdo->lastInsertId();

            $pdo->prepare("INSERT INTO course_quiz_questions (quiz_id, question_type, question_text, options, correct_option, points, sort_order) VALUES (?, 'file_upload', 'Upload Soal?', '[]', 0, 30, 3)")
                ->execute([$quizId]);
            $qFile = (int) $pdo->lastInsertId();

            // Missing PG option when allowPartial=false
            try {
                apiSubmitStudentCourseQuiz('DX-K3-001', 1, [], $quizId, [], false);
                $this->fail('Expected empty PG rejection');
            } catch (RuntimeException $e) {
                $this->assertStringContainsString('pilihan ganda', $e->getMessage());
            }

            // Missing essay answer when allowPartial=false
            try {
                apiSubmitStudentCourseQuiz('DX-K3-001', 1, [(string) $qPg => '0', (string) $qEssay => ''], $quizId, [], false);
                $this->fail('Expected blank essay rejection');
            } catch (RuntimeException $e) {
                $this->assertStringContainsString('essay', $e->getMessage());
            }

            // Missing file_upload when allowPartial=false
            try {
                apiSubmitStudentCourseQuiz('DX-K3-001', 1, [(string) $qPg => '0', (string) $qEssay => 'Isi essay valid'], $quizId, [], false);
                $this->fail('Expected missing file rejection');
            } catch (RuntimeException $e) {
                $this->assertStringContainsString('Upload File', $e->getMessage());
            }

            // allowPartial=true succeeds cleanly with out-of-range PG index, blank essay, and missing upload
            $partialRes = apiSubmitStudentCourseQuiz('DX-K3-001', 1, [(string) $qPg => '999', (string) $qEssay => ''], $quizId, [], true);
            $this->assertSame(0, (int) $partialRes['correct_count']);
            $this->assertTrue($partialRes['has_manual_questions']);
        } finally {
            $pdo->prepare('DELETE FROM course_quiz_attempts WHERE quiz_id = ?')->execute([$quizId]);
            $pdo->prepare('DELETE FROM course_quiz_questions WHERE quiz_id = ?')->execute([$quizId]);
            $pdo->prepare('DELETE FROM course_quizzes WHERE quiz_id = ?')->execute([$quizId]);
        }
    }
}
