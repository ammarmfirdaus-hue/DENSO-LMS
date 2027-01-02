<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';
require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';

final class StudentApiModelsFeatureTest extends TestCase
{
    // Verifies studentApi resolves asset URLs, course catalog, published course details, a.
    public function testStudentapiResolvesAssetUrlsCourseCatalog(): void
    {

        $url = resolvePublicApiAssetUrl('http://127.0.0.1:3001/api/v1/courses/thumbnails/abc.webp');
        $this->assertTrue(is_string($url) && str_contains($url, '/courses/thumbnails/abc.webp'));
        $this->assertSame(null, resolvePublicApiAssetUrl(''));
        $this->assertSame('https://example.com/img.png', resolveCourseThumbnailUrl('https://example.com/img.png'));
        $this->assertSame('Pretest', classifyQuizEvalType('pretest', 'module_quiz', 101));
        $this->assertSame('Quiz Modul', classifyQuizEvalType('modul', 'module_quiz', 102));
        $this->assertSame('Post Test', classifyQuizEvalType('posttest', 'post_test', 0));

        $catalog = apiCourses(1);
        $this->assertTrue(count($catalog) >= 2);
        $dash = apiDashboard(1);
        $this->assertTrue((int) ($dash['total_courses'] ?? 0) >= 2);
        $grades = apiStudentGrades(1);
        $this->assertTrue(count($grades) >= 1);

        $pubUrl = resolveCourseMaterialDisplayUrl('video', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
        $this->assertSame('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', $pubUrl);
        $shortUrl = resolveCourseMaterialDisplayUrl('video', 'https://youtu.be/dQw4w9WgXcQ');
        $this->assertSame('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', $shortUrl);

        $course = publishedStudentCourse('DX-K3-001', 1, true);
        $this->assertTrue(is_array($course) && ($course['id'] ?? '') === 'DX-K3-001');
        $allCourses = publishedStudentCourses(1);
        $this->assertTrue(count($allCourses) >= 2);

        $touch = apiTouchMaterialReading('DX-K3-001', 202, 1, true, false);
        $this->assertSame(0, (int) ($touch['min_read_minutes'] ?? -1));
        $scores = apiStudentCourseQuizScoresList('DX-6SIG-009', 1);
        $this->assertTrue(is_array($scores));

        $req = apiRequestStudentCourseAccess('DX-OPT-012', 1, '400001', 'Ingin belajar', 'student');
        $this->assertSame('pending', $req['status'] ?? '');
    }

    // Verifies studentApi records quiz submission and DX_LMS_M_Student_Data returns demo a.
    public function testStudentapiRecordsQuizSubmissionAndDx(): void
    {

        $submitted = apiSubmitStudentCourseQuiz('DX-K3-001', 1, ['401' => '0'], 301, []);
        $this->assertSame(100.0, (float) ($submitted['score'] ?? 0));

        unset($_SESSION['student_id']);
        $this->assertTrue(count(DxLmsMStudentData::getCourses()) > 0);
        $this->assertIsArray(DxLmsMStudentData::getActiveCourses());
        $this->assertIsArray(DxLmsMStudentData::getCompletedCourses());
        $this->assertTrue(count(DxLmsMStudentData::getNotices()) > 0);
        $this->assertTrue(count(DxLmsMStudentData::getForumThreads()) > 0);
        $this->assertTrue(count(DxLmsMStudentData::getNotifications()) > 0);
        $this->assertTrue(count(DxLmsMStudentData::getQuestionBank()) >= 10);
        $this->assertTrue(count(DxLmsMStudentData::getCareerHistory()) >= 1);
        $this->assertTrue(isset(DxLmsMStudentData::getGolonganMap()['Operator']));
        $demoProfile = DxLmsMStudentData::getEmployeeProfile();
        $this->assertNotSame('', $demoProfile['npk'] ?? '');

        $_SESSION['student_id'] = 1;
        $liveProfile = DxLmsMStudentData::getEmployeeProfile();
        $this->assertSame('400001', (string) ($liveProfile['npk'] ?? ''));
        $stats = DxLmsMStudentData::getStats();
        $this->assertTrue(isset($stats['active_count']));
        $learningStats = DxLmsMStudentData::getLearningStats();
        $this->assertTrue(isset($learningStats['active_count']));
        unset($_SESSION['student_id']);
    }

}
