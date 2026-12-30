<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/Core/DX_LMS_M_Route_Catalog.php';

final class RoutesCatalogFeatureTest extends TestCase
{
    // Verifies student page route catalog points to existing controller actions.
    public function testStudentPageRouteCatalogPointsTo(): void
    {

        $expectedPaths = [
            '/student', '/student/courses', '/student/catalog', '/student/course/enroll',
            '/student/courses/filters', '/student/riwayat', '/student/certificates/file', '/student/nilai',
            '/student/notifikasi', '/student/profil', '/student/profil/detail',
            '/student/profil/pengaturan', '/student/profil/bantuan', '/student/course/detail',
            '/student/course/status', '/student/forum', '/student/forum/category', '/student/forum/thread',
            '/student/forum/new', '/student/riwayat/detail', '/student/learning',
            '/student/learning/heartbeat', '/student/quiz',
        ];
        $routes = studentRouteCatalog();
        $this->assertSame($expectedPaths, array_keys($routes), 'registered Student page paths');

        $router = new DxLmsMRouter();
        $resolver = new ReflectionMethod($router, 'findControllerFile');
        foreach ($routes as $path => $action) {
            [$controller, $method] = explode('@', $action, 2);
            $className = DxLmsMRouter::resolveControllerClass($controller);
            $file = $resolver->invoke($router, $controller);
            $this->assertTrue(is_string($file) && is_file($file), $path . ' controller file exists');
            $source = file_get_contents($file);
            $this->assertTrue(is_string($source), $path . ' controller can be read');
            $this->assertSame(
                1,
                preg_match('/\bclass\s+' . preg_quote($className, '/') . '\b[\s\S]*?\bfunction\s+' . preg_quote($method, '/') . '\s*\(/', $source),
                $path . ' action exists'
            );
        }
    }

    // Verifies student logout controls submit POST with CSRF instead of navigating to GET.
    public function testStudentLogoutControlsSubmitPostWith(): void
    {

        $component = file_get_contents(APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php');
        $navScript = file_get_contents(APP_ROOT . '/public/assets/js/components/DX_LMS_M_Student_Nav.js');
        $this->assertTrue(is_string($component) && is_string($navScript), 'shared student navigation component and script can be read');
        $navBundle = $component . "\n" . $navScript;
        $this->assertSame(
            1,
            preg_match('/<form\s+id="studentNavLogoutForm"[^>]*method="POST"[^>]*action="\?route=\/auth\/logout"/i', $component),
            'shared navigation exposes a POST logout form'
        );
        $this->assertTrue(str_contains($component, 'name="_csrf" value="<?= e(csrfToken()) ?>"'), 'shared logout form includes a CSRF token');
        $this->assertTrue(str_contains($navBundle, 'window.submitStudentLogout'), 'logout confirmation submits the protected form');
        $this->assertTrue(!str_contains($navBundle, "window.location.href = '?route=/auth/logout'"), 'logout controls do not fall back to an unsafe GET');

        $controller = file_get_contents(APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php');
        $this->assertTrue(is_string($controller) && str_contains($controller, "\$_SERVER['REQUEST_METHOD'] === 'GET'"), 'direct GET opens a confirmation instead of rejecting the request');
        $this->assertTrue(str_contains($controller, "'DX_LMS_M_Auth_Logout_Confirm'") && str_contains($controller, 'verifyCsrf()'), 'logout still requires CSRF validation before ending the session');
    }

}
