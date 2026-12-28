<?php

// Hybrid student data provider: queries live MySQL records when authenticated, falling back to seeded demo data otherwise.
require_once __DIR__ . '/data/DemoCoursesTrait.php';
require_once __DIR__ . '/data/CatalogQueriesTrait.php';
require_once __DIR__ . '/data/QuestionBankTrait.php';
require_once __DIR__ . '/data/ProfileDataTrait.php';

class DxLmsMStudentData
{
    use StudentDemoCoursesTrait;
    use StudentCatalogQueriesTrait;
    use StudentQuestionBankTrait;
    use StudentProfileDataTrait;

    public const DEMO_DATE_FORMAT = 'Y-m-d H:i:s';
    public const DEMO_UNIT_DAYS = ' days';
    public const DEMO_SECTION_ASSEMBLY = 'Assembly Line A';
    public const DEMO_LOCATION_PLANT1 = 'Plant 1 — Bekasi';

    /** @internal Backing stores shared with Student*Data traits. */
    public static $courses = null;
    /** @internal */
    public static $forums = null;
    /** @internal */
    public static $notifications = null;
    /** @internal */
    public static $notices = null;
}
