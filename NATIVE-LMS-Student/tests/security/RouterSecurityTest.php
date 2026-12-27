<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

final class RouterSecurityTest extends TestCase
{
    // Verifies router resolves valid controller files inside Controllers/.
    public function testRouterResolvesValidControllerFromModuleDirectory(): void
    {
        $router = new DX_LMS_M_Router();
        $method = new ReflectionMethod($router, 'findControllerFile');
        $path = $method->invoke($router, 'DX_LMS_M_Auth');

        $this->assertIsString($path);
        $this->assertTrue(str_ends_with(str_replace('\\', '/', $path), 'Controllers/Auth/DX_LMS_M_Auth.php'));
        $this->assertFileExists($path);
    }

    // Verifies router blocks directory traversal and arbitrary file paths.
    public function testRouterBlocksTraversalAndArbitraryPaths(): void
    {
        $router = new DX_LMS_M_Router();
        $method = new ReflectionMethod($router, 'findControllerFile');
        foreach (['../Config', '..\\..\\includes\\Config', 'DX_LMS_M_Auth/../../index', '/etc/passwd', ''] as $attack) {
            $this->assertNull($method->invoke($router, $attack), 'Rejected controller: ' . $attack);
        }
    }
}

