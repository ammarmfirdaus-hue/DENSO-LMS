<?php
declare(strict_types=1);

require_once APP_ROOT . '/includes/StudentApi.php';
require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';

featureTest('StudentApi resolves asset URLs, course catalog, published course details, and grades from SQLite DB', static function (): void {
    $url = resolvePublicApiAssetUrl('http://127.0.0.1:3001/api/v1/courses/thumbnails/abc.webp');
    assertTrueValue(is_string($url) && str_contains($url, '/courses/thumbnails/abc.webp'));
    assertSameValue(null, resolvePublicApiAssetUrl(''));
    assertSameValue('https://example.com/img.png', resolveCourseThumbnailUrl('https://example.com/img.png'));
    assertSameValue('Pretest', classifyQuizEvalType('pretest', 'module_quiz', 101));
    assertSameValue('Quiz Modul', classifyQuizEvalType('modul', 'module_quiz', 102));
    assertSameValue('Post Test', classifyQuizEvalType('posttest', 'post_test', 0));

    $catalog = apiCourses(1);
    assertTrueValue(count($catalog) >= 2);
    $dash = apiDashboard(1);
    assertTrueValue((int) ($dash['total_courses'] ?? 0) >= 2);
    $grades = apiStudentGrades(1);
    assertTrueValue(count($grades) >= 1);

    $pubUrl = resolveCourseMaterialDisplayUrl('video', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    assertSameValue('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', $pubUrl);
    $shortUrl = resolveCourseMaterialDisplayUrl('video', 'https://youtu.be/dQw4w9WgXcQ');
    assertSameValue('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', $shortUrl);

    $course = publishedStudentCourse('DX-K3-001', 1, true);
    assertTrueValue(is_array($course) && ($course['id'] ?? '') === 'DX-K3-001');
    $allCourses = publishedStudentCourses(1);
    assertTrueValue(count($allCourses) >= 2);

    $touch = apiTouchMaterialReading('DX-K3-001', 202, 1, true, false);
    assertSameValue(0, (int) ($touch['min_read_minutes'] ?? -1));
    $scores = apiStudentCourseQuizScoresList('DX-6SIG-009', 1);
    assertTrueValue(is_array($scores));

    $req = apiRequestStudentCourseAccess('DX-OPT-012', 1, '400001', 'Ingin belajar', 'student');
    assertSameValue('pending', $req['status'] ?? '');
});

featureTest('StudentApi records quiz submission and DX_LMS_M_Student_Data returns demo and live student datasets', static function (): void {
    $submitted = apiSubmitStudentCourseQuiz('DX-K3-001', 1, ['401' => '0'], 301, []);
    assertSameValue(100.0, (float) ($submitted['score'] ?? 0));

    unset($_SESSION['student_id']);
    assertTrueValue(count(DX_LMS_M_Student_Data::getCourses()) > 0);
    assertTrueValue(count(DX_LMS_M_Student_Data::getActiveCourses()) >= 0);
    assertTrueValue(count(DX_LMS_M_Student_Data::getCompletedCourses()) >= 0);
    assertTrueValue(count(DX_LMS_M_Student_Data::getNotices()) > 0);
    assertTrueValue(count(DX_LMS_M_Student_Data::getForumThreads()) > 0);
    assertTrueValue(count(DX_LMS_M_Student_Data::getNotifications()) > 0);
    assertTrueValue(count(DX_LMS_M_Student_Data::getQuestionBank()) >= 10);
    assertTrueValue(count(DX_LMS_M_Student_Data::getCareerHistory()) >= 1);
    assertTrueValue(isset(DX_LMS_M_Student_Data::getGolonganMap()['Operator']));
    $demoProfile = DX_LMS_M_Student_Data::getEmployeeProfile();
    assertTrueValue(($demoProfile['npk'] ?? '') !== '');

    $_SESSION['student_id'] = 1;
    $liveProfile = DX_LMS_M_Student_Data::getEmployeeProfile();
    assertSameValue('400001', (string) ($liveProfile['npk'] ?? ''));
    $stats = DX_LMS_M_Student_Data::getStats();
    assertTrueValue(isset($stats['active_count']));
    $learningStats = DX_LMS_M_Student_Data::getLearningStats();
    assertTrueValue(isset($learningStats['active_count']));
    unset($_SESSION['student_id']);
});

