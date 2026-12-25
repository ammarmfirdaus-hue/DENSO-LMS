<?php
declare(strict_types=1);

use PHPUnit\Framework\TestCase;

final class LangLocalizationTest extends TestCase
{
    private ?string $originalCache = null;
    private string $cacheFile = '';

    protected function setUp(): void
    {
        require_once APP_ROOT . '/includes/Lang.php';
        $this->cacheFile = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR
            . 'dls_student_api_' . hash('sha256', APP_ROOT) . '.json';
        if (is_file($this->cacheFile)) {
            $raw = @file_get_contents($this->cacheFile);
            $this->originalCache = is_string($raw) ? $raw : null;
        }
        $this->resetLangStaticLocale();
        $_GET = [];
        $_POST = [];
        $_COOKIE = [];
        if (session_status() === PHP_SESSION_ACTIVE) {
            unset($_SESSION['lang']);
        }
    }

    protected function tearDown(): void
    {
        $_GET = [];
        $_POST = [];
        $_COOKIE = [];
        if ($this->originalCache !== null) {
            @file_put_contents($this->cacheFile, $this->originalCache);
        } elseif (is_file($this->cacheFile)) {
            @unlink($this->cacheFile);
        }
        $this->resetLangStaticLocale();
        Lang::setLocale('id');
    }

    private function resetLangStaticLocale(): void
    {
        $prop = new ReflectionProperty(Lang::class, 'locale');
        $prop->setAccessible(true);
        $prop->setValue(null, null);
    }

    public function testBootResolvesQuerySessionCookieAndDefaultLocales(): void
    {
        $_GET['lang'] = 'en';
        $this->assertSame('en', Lang::boot());
        $this->assertSame('en', Lang::boot());

        $this->resetLangStaticLocale();
        $_GET = [];
        startAppSession();
        $_SESSION['lang'] = 'en';
        $this->assertSame('en', Lang::boot());

        $this->resetLangStaticLocale();
        unset($_SESSION['lang']);
        $_COOKIE[Lang::COOKIE_NAME] = 'en';
        $this->assertSame('en', Lang::boot());

        $this->resetLangStaticLocale();
        $_COOKIE = [];
        $this->assertSame('id', Lang::boot());
    }

    public function testSetLocaleAllGetPlaceholdersAndSafeRedirects(): void
    {
        Lang::setLocale('fr');
        $this->assertSame('id', Lang::locale());

        $fallbackDict = Lang::all('fr');
        $this->assertSame(Lang::all('id'), $fallbackDict);

        $replaced = Lang::get('Total :count modul', ['count' => 7]);
        $this->assertSame('Total 7 modul', $replaced);

        $this->assertSame('/?route=/student', Lang::safeRedirectTarget(123));
        $this->assertSame('/?route=/student', Lang::safeRedirectTarget(''));
        $this->assertSame('/?route=/student', Lang::safeRedirectTarget('/' . str_repeat('a', 510)));
        $this->assertSame('/?route=/student', Lang::safeRedirectTarget('javascript:alert(1)'));
        $this->assertSame('/?route=/student', Lang::safeRedirectTarget('no-leading-slash'));
        $this->assertSame('/?route=/student/nilai', Lang::safeRedirectTarget('/?route=/student/nilai'));
    }

    public function testResolveConfiguredApiUrlUsesFreshCache(): void
    {
        file_put_contents(
            $this->cacheFile,
            json_encode(['url' => 'http://127.0.0.1:3099/api/v1/', 'savedAt' => time()], JSON_UNESCAPED_SLASHES)
        );
        $resolved = resolveConfiguredApiUrl('http://127.0.0.1:3001/api/v1');
        $this->assertSame('http://127.0.0.1:3099/api/v1', $resolved);
    }
}
