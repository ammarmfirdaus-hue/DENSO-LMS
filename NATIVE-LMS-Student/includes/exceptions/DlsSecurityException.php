<?php

declare(strict_types=1);

// Raised when route tokens, OTP 2FA, or session security invariants fail.
class DlsSecurityException extends RuntimeException
{
}
