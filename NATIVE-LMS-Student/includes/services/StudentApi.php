<?php

declare(strict_types=1);

// Aggregates student catalog, grades, profile, and dashboard API helpers.
require_once __DIR__ . '/../exceptions/DlsExceptions.php';
require_once __DIR__ . '/../config/Database.php';
require_once __DIR__ . '/student-api/CatalogAndGrades.php';
require_once __DIR__ . '/student-api/PublishedCourse.php';
require_once __DIR__ . '/student-api/QuizQueriesAndSessions.php';
require_once __DIR__ . '/student-api/LearningProgress.php';
require_once __DIR__ . '/student-api/QuizSubmission.php';
