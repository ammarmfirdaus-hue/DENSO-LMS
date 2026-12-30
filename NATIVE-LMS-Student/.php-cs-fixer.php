<?php
declare(strict_types=1);

// ============================================================================
// DENSO-LMS Student Portal — PHP CS Fixer configuration
// Enforces PSR-12 code style plus a few extra rules, aligned with SonarQube.
// Run: vendor/bin/php-cs-fixer fix --dry-run --diff   (check)
//      vendor/bin/php-cs-fixer fix                   (apply)
// ============================================================================

$finder = (new PhpCsFixer\Finder())
    ->in(__DIR__)
    ->exclude([
        'vendor',
        'node_modules',
        'public/assets/css',   // output Tailwind (build artifact)
        'coverage',
    ])
    ->name('*.php');

return (new PhpCsFixer\Config())
    ->setRules([
        '@PSR12' => true,
        'statement_indentation' => false,
        'control_structure_continuation_position' => false,
        'single_space_around_construct' => false,
        'no_spaces_after_function_name' => true,
        'array_syntax' => ['syntax' => 'short'],
        'no_unused_imports' => true,
        'single_quote' => true,
        'ordered_imports' => ['sort_algorithm' => 'alpha'],
        'no_trailing_whitespace' => true,
        'blank_line_after_namespace' => true,
        'no_whitespace_in_blank_line' => true,
    ])
    ->setFinder($finder)
    ->setRiskyAllowed(true)
    ->setCacheFile(__DIR__ . '/.php-cs-fixer.cache');
