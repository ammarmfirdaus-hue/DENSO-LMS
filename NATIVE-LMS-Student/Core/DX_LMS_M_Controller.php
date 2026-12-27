<?php

// Base MVC controller providing view rendering and model loading across module folders.
class DX_LMS_M_Controller
{
    private $moduleFolders = [
        'Auth', 'Student', 'Student/Dashboard', 'Student/Courses', 'Student/Learning',
        'Student/Forum', 'Student/Grades', 'Student/History', 'Student/Notifications', 'Student/Profile',
        'Teacher', 'Admin',
    ];

    // Renders a view file and extracts $data keys into local scope safely.
    protected function view($view, $data = [])
    {
        extract($data, EXTR_SKIP);

        $viewFile = $this->findViewFile($view);
        if ($viewFile) {
            require $viewFile;
            return;
        }
        error_log('View not found: ' . (is_string($view) ? $view : 'invalid'));
        if (function_exists('renderStudentErrorPage')) {
            renderStudentErrorPage(500);
        }
        http_response_code(500);
        exit('Internal server error.');
    }

    // Resolves a view path directly under Views/ or within registered module subfolders.
    private function findViewFile($view)
    {
        if (!is_string($view) || !preg_match('/^[A-Za-z0-9_-]+$/D', $view)) {
            return null;
        }

        $directPath = APP_ROOT . '/Views/' . $view . '.php';
        if (file_exists($directPath)) {
            return $directPath;
        }

        foreach ($this->moduleFolders as $folder) {
            $subPath = APP_ROOT . '/Views/' . $folder . '/' . $view . '.php';
            if (file_exists($subPath)) {
                return $subPath;
            }
        }

        return null;
    }

    // Loads a course accessible to the current student or redirects if unpublished / unauthorized.
    protected function loadAccessibleCourseOrRedirect(string $id): array
    {
        $course = DX_LMS_M_Student_Data::getCourseById($id, true);
        if (!$course) {
            require_once APP_ROOT . '/includes/StudentApi.php';
            $pubStatus = apiGetCoursePublishStatus((string) $id);
            if ($pubStatus['found'] && !$pubStatus['published']) {
                $titleParam = $pubStatus['title'] !== '' ? '&course_title=' . rawurlencode($pubStatus['title']) : '';
                redirectTo('?route=/student/courses&course_unpublished=1' . $titleParam, 303);
            }
            redirectTo('?route=/student/courses');
        }
        $course['public_id'] = publicCourseId((string) $course['id']);
        if (empty($course['has_access'])) {
            redirectTo('?route=/student/course/detail&id=' . rawurlencode((string) $course['public_id']), 303);
        }
        return $course;
    }

    // Validates, loads, and instantiates a model class from Models/.
    protected function model($model)
    {
        if (!is_string($model) || !preg_match('/^[A-Za-z][A-Za-z0-9_]*$/D', $model)) {
            throw new InvalidArgumentException('Invalid model name.');
        }

        $modelFile = APP_ROOT . '/Models/' . $model . '.php';
        if (file_exists($modelFile)) {
            require_once $modelFile;
            if (class_exists($model)) {
                return new $model();
            }
        }
        error_log("Model load failed: $model");
        if (function_exists('renderStudentErrorPage')) {
            renderStudentErrorPage(500);
        }
        http_response_code(500);
        exit('Internal server error.');
    }
}
