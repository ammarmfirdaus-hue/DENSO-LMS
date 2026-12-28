<?php

declare(strict_types=1);

// Raised when FIDO2 / WebAuthn attestation, assertion, or CBOR parsing fails.
class DlsWebAuthnException extends RuntimeException
{
}
