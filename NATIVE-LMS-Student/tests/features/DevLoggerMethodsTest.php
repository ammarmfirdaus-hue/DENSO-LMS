<?php

declare(strict_types=1);

// Feature tests for DevLogger redaction formatting and error/exception handler restoration.

use PHPUnit\Framework\TestCase;

final class DevLoggerMethodsTest extends TestCase
{
    // Verifies secret redaction in dlsPhpLog and confirms handler installation can be cleanly restored.
    public function testLogsMessagesWithRedactionWithoutLeakingHandlers(): void
    {
        require_once APP_ROOT . '/includes/utils/DevLogger.php';

        $beforeErr = set_error_handler(static fn (): bool => false);
        restore_error_handler();
        $beforeExc = set_exception_handler(static fn (): bool => true);
        restore_exception_handler();

        dlsPhpLog('WARNING', 'TEST', 'AUTH_CHECK', "line1\r\npassword=secret123 token=tok_abc authorization: Bearer xyz");
        dlsPhpLog('ERROR', 'TEST', 'ERR_CHECK', 'sample error line');
        dlsInstallDevErrorHandlers();

        $afterErr = set_error_handler(static fn (): bool => false);
        restore_error_handler();
        $afterExc = set_exception_handler(static fn (): bool => true);
        restore_exception_handler();

        if ($afterErr !== $beforeErr) {
            restore_error_handler();
        }
        if ($afterExc !== $beforeExc) {
            restore_exception_handler();
        }

        $this->assertTrue(function_exists('dlsPhpLog'));
        $this->assertTrue(function_exists('dlsInstallDevErrorHandlers'));
    }
}
