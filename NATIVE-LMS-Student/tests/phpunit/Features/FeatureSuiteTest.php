<?php
declare(strict_types=1);

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class FeatureSuiteTest extends TestCase
{
    public static function provideFeatureChecks(): array
    {
        $GLOBALS['nativeTests'] = [];
        require_once APP_ROOT . '/tests/support.php';
        foreach (glob(APP_ROOT . '/tests/features/test.*.php') ?: [] as $file) {
            require $file;
        }
        $cases = [];
        foreach ($GLOBALS['nativeTests'] as [$suite, $name, $fn]) {
            if ($suite === 'features') {
                $cases[$name] = [$fn];
            }
        }
        return $cases;
    }

    #[DataProvider('provideFeatureChecks')]
    public function testFeatureContract(callable $check): void
    {
        $check();
        $this->addToAssertionCount(1);
    }
}

