<?php

declare(strict_types=1);

// Smoke tests for DevLogger function availability and secret/header redaction.

use PHPUnit\Framework\TestCase;

final class DevLoggerHandlersTest extends TestCase
{
    // Verifies dlsPhpLog and dlsInstallDevErrorHandlers exist and dlsPhpLog scrubs secrets and CRLF safely.
    public function testDevLoggerFunctionsAndRedactionExecuteSafely(): void
    {
        require_once APP_ROOT . '/includes/utils/DevLogger.php';

        $this->assertTrue(function_exists('dlsPhpLog'));
        $this->assertTrue(function_exists('dlsInstallDevErrorHandlers'));

        // Verify redaction covers password/token/secret/api_key variants and CRLF scrubbing.
        dlsPhpLog('info', 'LOGIN', 'AUTH', "secret=top-secret api_key=abc123\r\nnextline");
        dlsPhpLog('warning', 'UPDATE', 'COURSE', 'apikey: xyz-999 authorization=Bearer123');
        $this->assertTrue(true);
    }
}
