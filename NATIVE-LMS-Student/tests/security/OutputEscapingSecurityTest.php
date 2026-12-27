<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

final class OutputEscapingSecurityTest extends TestCase
{
    // Verifies HTML output helper encodes script tags and attribute quotes.
    public function testHtmlHelperEscapesScriptPayloadsAndAttributeQuotes(): void
    {
        $payload = '<svg/onload=alert(1)>" onfocus="alert(2)';
        $escaped = e($payload);
        $this->assertSame('&lt;svg/onload=alert(1)&gt;&quot; onfocus=&quot;alert(2)', $escaped);
        $this->assertFalse(str_contains($escaped, '<svg'));
    }
}

