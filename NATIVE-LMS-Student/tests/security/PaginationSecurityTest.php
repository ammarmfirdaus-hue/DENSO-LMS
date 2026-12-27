<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

final class PaginationSecurityTest extends TestCase
{
    // Verifies pagination rejects SQLi payloads, arrays, negatives, and out-of-range numbers.
    public function testPaginationRejectsInvalidInputs(): void
    {
        foreach ([
            ['page' => '1 OR 1=1'],
            ['page' => '-1'],
            ['page' => '1000001'],
            ['limit' => '101'],
            ['page' => ['1', '2']],
            ['limit' => '999999999999999999999999'],
        ] as $query) {
            $parsed = parseApiPagination($query);
            $this->assertArrayHasKey('error', $parsed, 'Query must be rejected: ' . json_encode($query));
        }
        $this->assertNull(parseApiPagination([]));
    }

    // Verifies valid high page numbers clamp cleanly to the last available page.
    public function testPaginationClampsHighPageAndCapsResultSize(): void
    {
        $parsed = parseApiPagination(['page' => '1000000', 'limit' => '100']);
        $this->assertSame(['page' => 1000000, 'limit' => 100], $parsed);

        $_GET = ['page' => '1000000', 'limit' => '100'];
        $result = paginateApiRows(range(1, 250));
        $this->assertSame(range(201, 250), $result['data']);
        $this->assertSame(3, $result['pagination']['totalPages']);
        $this->assertSame(3, $result['pagination']['page']);
    }
}
