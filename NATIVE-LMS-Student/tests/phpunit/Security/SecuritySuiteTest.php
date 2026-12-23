<?php
declare(strict_types=1);

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class SecuritySuiteTest extends TestCase
{
    public static function provideSecurityChecks(): array
    {
        $GLOBALS['nativeTests'] = [];
        require_once APP_ROOT . '/tests/support.php';
        foreach (glob(APP_ROOT . '/tests/security/test.*.php') ?: [] as $file) {
            require $file;
        }
        $cases = [];
        foreach ($GLOBALS['nativeTests'] as [$suite, $name, $fn]) {
            if ($suite === 'security') {
                $cases[$name] = [$fn];
            }
        }
        return $cases;
    }

    #[DataProvider('provideSecurityChecks')]
    public function testSecurityContract(callable $check): void
    {
        $check();
        $this->addToAssertionCount(1);
    }
}

