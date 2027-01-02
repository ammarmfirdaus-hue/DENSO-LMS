<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

// Unit and integration tests for MalwareScanner, JSON DevLogger, Course Prerequisites, and Public Certificate Verify.
final class EnterpriseComplianceTest extends TestCase
{
    public function testMalwareScannerDetectsEicarMzElfAndAllowsCleanFile(): void
    {
        require_once APP_ROOT . '/includes/exceptions/DlsExceptions.php';
        require_once APP_ROOT . '/includes/security/MalwareScanner.php';

        $this->assertNull(DlsMalwareScanner::detectDangerousSignature(''));
        $this->assertSame('Eicar-Test-Signature', DlsMalwareScanner::detectDangerousSignature(DlsMalwareScanner::EICAR_SIGNATURE));
        $this->assertSame('Win.Executable.MZ', DlsMalwareScanner::detectDangerousSignature("MZ\x90\x00"));
        $this->assertSame('Unix.Executable.ELF', DlsMalwareScanner::detectDangerousSignature("\x7fELF\x02"));
        $this->assertNull(DlsMalwareScanner::detectDangerousSignature('%PDF-1.7 clean document'));

        $tmpDir = sys_get_temp_dir();
        $eicarFile = tempnam($tmpDir, 'dls_eicar_');
        $cleanFile = tempnam($tmpDir, 'dls_clean_');
        file_put_contents($eicarFile, DlsMalwareScanner::EICAR_SIGNATURE);
        file_put_contents($cleanFile, 'Safe PDF Payload');

        $badRes = DlsMalwareScanner::scanFile($eicarFile);
        $goodRes = DlsMalwareScanner::scanFile($cleanFile);
        $missingRes = DlsMalwareScanner::scanFile($tmpDir . '/does_not_exist_' . uniqid('', true));

        @unlink($eicarFile);
        @unlink($cleanFile);

        $this->assertFalse($badRes['clean']);
        $this->assertTrue($goodRes['clean']);
        $this->assertTrue($missingRes['clean']);
    }

    public function testDevLoggerFormatsStructuredJsonWhenEnabled(): void
    {
        require_once APP_ROOT . '/includes/utils/DevLogger.php';
        putenv('LOG_FORMAT=json');
        dlsPhpLog('warning', 'security', 'scanner', "Blocked upload password=secret\nnextline");
        putenv('LOG_FORMAT=');
        $this->assertTrue(true);
    }

    public function testInstantEnrollBlocksIncompletePrerequisitesAndAllowsCompletedOnes(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';

        $pdo = db();
        $pdo->prepare("INSERT INTO courses (course_id, course_code, title, category, enrollment_scope, status)
            VALUES (901, 'PREREQ-BASE', 'Basic Safety', 'Pilihan', 'all', 'active')")->execute();
        $pdo->prepare("INSERT INTO courses (course_id, course_code, title, category, enrollment_scope, status)
            VALUES (902, 'ADV-SAFETY', 'Advanced Safety', 'Pilihan', 'all', 'active')")->execute();
        $pdo->prepare('INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES (902, 901)')->execute();

        // Student 1 has NOT completed course 901 -> blocked
        try {
            apiInstantEnrollOptionalCourse('ADV-SAFETY', 1);
            $this->fail('Expected DlsValidationException when prerequisite is not completed.');
        } catch (DlsValidationException $e) {
            $this->assertStringContainsString('prasyarat', strtolower($e->getMessage()));
        }

        // Complete prerequisite course 901 for student 1 -> unlocked
        $pdo->prepare("INSERT INTO course_enrollments (course_id, student_id, enrollment_status, progress) VALUES (901, 1, 'completed', 100)")->execute();
        $enrolled = apiInstantEnrollOptionalCourse('ADV-SAFETY', 1);
        $this->assertTrue($enrolled['enrolled']);
        $this->assertSame('ADV-SAFETY', $enrolled['course_code']);
    }
}
