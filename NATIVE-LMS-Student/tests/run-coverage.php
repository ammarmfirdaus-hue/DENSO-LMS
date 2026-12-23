<?php
declare(strict_types=1);

/**
 * Executes all Native Student PHP security & feature tests under PCOV instrumentation
 * and emits a Clover XML report at NATIVE-LMS-Student/coverage-clover.xml for SonarQube.
 */

if (!extension_loaded('pcov')) {
    fwrite(STDERR, "ERROR: pcov extension is required.\n");
    exit(1);
}

$projectRoot = dirname(__DIR__);
require_once __DIR__ . '/helpers/TestSqlShimPdo.php';

$GLOBALS['__DLS_TEST_PDO'] = new TestSqlShimPdo();
function db(): PDO
{
    return $GLOBALS['__DLS_TEST_PDO'];
}

$outputClover = $projectRoot . '/coverage-clover.xml';
$sourceRoots = [
    $projectRoot . '/Core',
    $projectRoot . '/Controllers',
    $projectRoot . '/Models',
    $projectRoot . '/Views',
    $projectRoot . '/includes',
];

// Enumerate every production PHP file so uncovered files/lines are reported accurately to SonarQube.
$allPhpFiles = [];
foreach ($sourceRoots as $dir) {
    if (!is_dir($dir)) continue;
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir));
    foreach ($it as $file) {
        if ($file->isFile() && $file->getExtension() === 'php') {
            $allPhpFiles[] = $file->getPathname();
        }
    }
}
sort($allPhpFiles);

define('DLS_TEST_EMBEDDED', true);
\pcov\start();
$exitCode = 0;
try {
    $oldArgv = $_SERVER['argv'] ?? ['run.php'];
    $argv = ['run.php', 'all'];
    require __DIR__ . '/run.php';
    if ((int) ($GLOBALS['__DLS_TEST_FAILED_COUNT'] ?? 0) > 0) {
        $exitCode = 1;
    }
} catch (Throwable $e) {
    fwrite(STDERR, "Test runner failure: {$e->getMessage()}\n");
    $exitCode = 1;
} finally {
    \pcov\stop();
}

$covered = \pcov\collect(\pcov\inclusive, $allPhpFiles);

$xml = new SimpleXMLElement('<?xml version="1.0" encoding="UTF-8"?><coverage generated="' . time() . '"></coverage>');
$project = $xml->addChild('project');
$project->addAttribute('timestamp', (string) time());
$pkg = $project->addChild('package');
$pkg->addAttribute('name', 'NATIVE-LMS-Student');

$totalStmts = 0;
$totalCovered = 0;
foreach ($allPhpFiles as $path) {
    $lineMap = $covered[$path] ?? [];
    if (!$lineMap) {
        // Count executable lines conservatively via token scan if file was never included.
        $tokens = token_get_all((string) file_get_contents($path));
        $stmtLines = [];
        foreach ($tokens as $tok) {
            if (is_array($tok) && !in_array($tok[0], [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT, T_OPEN_TAG, T_CLOSE_TAG, T_INLINE_HTML], true)) {
                $stmtLines[$tok[2]] = -1;
            }
        }
        $lineMap = $stmtLines;
    }
    $fileNode = $pkg->addChild('file');
    $fileNode->addAttribute('name', $path);
    $st = 0;
    $cv = 0;
    ksort($lineMap);
    foreach ($lineMap as $lineNum => $hits) {
        if ((int) $lineNum < 1) continue;
        $st++;
        $count = $hits > 0 ? 1 : 0;
        if ($count > 0) $cv++;
        $ln = $fileNode->addChild('line');
        $ln->addAttribute('num', (string) $lineNum);
        $ln->addAttribute('type', 'stmt');
        $ln->addAttribute('count', (string) $count);
    }
    $metrics = $fileNode->addChild('metrics');
    $metrics->addAttribute('statements', (string) $st);
    $metrics->addAttribute('coveredstatements', (string) $cv);
    $totalStmts += $st;
    $totalCovered += $cv;
}

$dom = dom_import_simplexml($xml)->ownerDocument;
$dom->formatOutput = true;
file_put_contents($outputClover, $dom->saveXML());

$pct = $totalStmts > 0 ? round(($totalCovered / $totalStmts) * 100, 1) : 0;
echo sprintf("PCOV Clover written: %s (%d/%d statements, %.1f%%)\n", $outputClover, $totalCovered, $totalStmts, $pct);
exit($exitCode);

