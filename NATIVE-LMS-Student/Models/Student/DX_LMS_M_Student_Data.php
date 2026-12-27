<?php

// Hybrid student data provider: queries live MySQL records when authenticated, falling back to seeded demo data otherwise.
require_once __DIR__ . '/data/DemoCoursesTrait.php';
require_once __DIR__ . '/data/CatalogQueriesTrait.php';
require_once __DIR__ . '/data/QuestionBankTrait.php';
require_once __DIR__ . '/data/ProfileDataTrait.php';

class DX_LMS_M_Student_Data
{
    use StudentDemoCoursesTrait;
    use StudentCatalogQueriesTrait;
    use StudentQuestionBankTrait;
    use StudentProfileDataTrait;

    private static $courses = null;
    private static $forums = null;
    private static $notifications = null;
    private static $notices = null;
}
