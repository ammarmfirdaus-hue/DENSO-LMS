<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once dirname(__DIR__, 2) . '/includes/config/Database.php';

$npk = getenv('STUDENT_NPK') ?: '';
$name = getenv('STUDENT_NAME') ?: '';
$email = getenv('STUDENT_EMAIL') ?: '';
$password = getenv('STUDENT_PASSWORD') ?: '';
if ($npk === '' || $name === '' || $email === '' || strlen($password) < 12) {
    fwrite(STDERR, "Set STUDENT_NPK, STUDENT_NAME, STUDENT_EMAIL, and STUDENT_PASSWORD (min 12 chars).\n");
    exit(2);
}

$hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
$stmt = db()->prepare(
    'INSERT INTO student_accounts (npk, fullname, email, password_hash, status)
     VALUES (:npk, :name, :email, :hash, \'active\')
     ON DUPLICATE KEY UPDATE fullname = VALUES(fullname), email = VALUES(email), password_hash = VALUES(password_hash), status = \'active\''
);
$stmt->execute(['npk' => $npk, 'name' => $name, 'email' => $email, 'hash' => $hash]);
echo "Student account provisioned for {$npk}.\n";
