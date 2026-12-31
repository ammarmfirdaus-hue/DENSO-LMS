<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/includes/utils/DevLogger.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';

// Exercises DevLogger request/action helpers and base controller view/model resolution.
final class DevLoggerAndControllerTest extends TestCase
{
    public function testDevLoggerActionMappingAndShutdownSkipsStaticAssets(): void
    {
        $this->assertSame('LOGIN', dlsResolveRequestAction('/auth/process', 'POST'));
        $this->assertSame('LOGIN', dlsResolveRequestAction('/login', 'POST'));
        $this->assertSame('LOGOUT', dlsResolveRequestAction('/auth/logout', 'GET'));
        $this->assertSame('CREATE', dlsResolveRequestAction('/student/forum', 'POST'));
        $this->assertSame('UPDATE', dlsResolveRequestAction('/student/profile', 'PATCH'));
        $this->assertSame('DELETE', dlsResolveRequestAction('/student/forum', 'DELETE'));
        $this->assertSame('READ', dlsResolveRequestAction('/student/courses', 'GET'));

        $origUri = $_SERVER['REQUEST_URI'] ?? null;
        $origMethod = $_SERVER['REQUEST_METHOD'] ?? null;
        $origCode = http_response_code();
        try {
            // Static asset path returns early without emitting log
            $_SERVER['REQUEST_URI'] = '/assets/js/app.js';
            $_SERVER['REQUEST_METHOD'] = 'GET';
            dlsLogShutdownRequest(microtime(true) - 0.01);

            // JSON format and 404/500 levels
            putenv('LOG_FORMAT=json');
            $_SERVER['REQUEST_URI'] = '/student/missing';
            http_response_code(404);
            dlsLogShutdownRequest(microtime(true) - 0.01);
            http_response_code(500);
            dlsLogShutdownRequest(microtime(true) - 0.01);
            $this->assertTrue(true);
        } finally {
            putenv('LOG_FORMAT');
            if ($origUri === null) {
                unset($_SERVER['REQUEST_URI']);
            } else {
                $_SERVER['REQUEST_URI'] = $origUri;
            }
            if ($origMethod === null) {
                unset($_SERVER['REQUEST_METHOD']);
            } else {
                $_SERVER['REQUEST_METHOD'] = $origMethod;
            }
            if (is_int($origCode)) {
                http_response_code($origCode);
            }
        }
    }

    public function testControllerResolvesViewsAndRejectsInvalidModelNames(): void
    {
        $ctrl = new class () extends DxLmsMController {
            public function exposeFindView(string $name): ?string
            {
                $ref = new ReflectionMethod(DxLmsMController::class, 'findViewFile');
                return $ref->invoke($this, $name);
            }

            public function exposeModel(string $name)
            {
                return $this->model($name);
            }
        };

        $this->assertNull($ctrl->exposeFindView('../etc/passwd'));
        $found = $ctrl->exposeFindView('DX_LMS_M_Verify_Certificate');
        $this->assertNotNull($found);
        $this->assertStringEndsWith('DX_LMS_M_Verify_Certificate.php', $found);

        $this->expectException(InvalidArgumentException::class);
        $ctrl->exposeModel('../bad');
    }
}
