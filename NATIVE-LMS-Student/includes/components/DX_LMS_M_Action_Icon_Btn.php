<?php

// Renders a reusable icon-only action button (or link) that keeps label + count visible when $count is set.
function renderActionIconBtn(array $opts): string
{
    $icon = (string) ($opts['icon'] ?? 'visibility');
    $label = (string) ($opts['label'] ?? 'Aksi');
    $variant = (string) ($opts['variant'] ?? 'neutral');
    $href = isset($opts['href']) ? (string) $opts['href'] : '';
    $type = (string) ($opts['type'] ?? 'button');
    $count = $opts['count'] ?? null;
    $hasCount = $count !== null && $count !== '';
    $extraClass = (string) ($opts['class'] ?? '');
    $title = $hasCount ? ($label . ' (' . $count . ')') : $label;

    $variantMap = [
        'neutral' => 'border-[#e2dfda] bg-white text-[#475569] hover:bg-[#f3f1ee] hover:border-[#d6d3ce] '
            . 'hover:text-[#25292e] dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#ededed] '
            . 'dark:hover:bg-[#303030] dark:hover:border-[#525252] dark:hover:text-white',
        'primary' => 'border-[#d71920] bg-[#d71920] text-white hover:bg-[#b9141b] hover:border-[#b9141b] '
            . 'dark:hover:bg-[#e5484d] dark:hover:border-[#e5484d]',
        'danger' => 'border-[#fecdd3] bg-[#fff1f2] text-[#b9141b] hover:bg-[#d71920] hover:border-[#d71920] '
            . 'hover:text-white dark:border-[#d71920]/35 dark:bg-[#d71920]/14 dark:text-[#ff5f63] '
            . 'dark:hover:bg-[#d71920] dark:hover:border-[#d71920] dark:hover:text-white',
        'success' => 'border-[#bbf7d0] bg-[#dcfce7] text-[#15803d] hover:bg-[#15803d] hover:border-[#15803d] '
            . 'hover:text-white dark:border-[#22c55e]/35 dark:bg-[#15803d]/16 dark:text-[#4ade80] '
            . 'dark:hover:bg-[#15803d] dark:hover:border-[#15803d] dark:hover:text-white',
        'warning' => 'border-[#fde68a] bg-[#fef3c7] text-[#92400e] hover:bg-[#b45309] hover:border-[#b45309] '
            . 'hover:text-white dark:border-[#d97706]/35 dark:bg-[#b45309]/16 dark:text-[#fbbf24] '
            . 'dark:hover:bg-[#b45309] dark:hover:border-[#b45309] dark:hover:text-white',
    ];
    $vClass = $variantMap[$variant] ?? $variantMap['neutral'];
    $sClass = $hasCount ? 'h-8 px-2.5 text-xs gap-1.5' : 'size-8 p-0';
    $classes = trim('dls-action-icon-btn inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border font-semibold transition-colors ' . $vClass . ' ' . $sClass . ' ' . $extraClass);
    $keepAttr = $hasCount ? ' data-dls-keep-label="true"' : '';
    $inner = '<span class="material-symbols-outlined text-[18px] leading-none" aria-hidden="true">' . e($icon) . '</span>';
    if ($hasCount) {
        $inner .= '<span>' . e($label) . '</span><span class="rounded bg-black/10 px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums dark:bg-white/15">' . e((string) $count) . '</span>';
    }

    if ($href !== '') {
        return '<a href="' . e($href) . '" title="' . e($title) . '" aria-label="' . e($title) . '" data-dls-action-ignore="true"' . $keepAttr . ' class="' . e($classes) . '">' . $inner . '</a>';
    }
    return '<button type="' . e($type) . '" title="' . e($title) . '" aria-label="' . e($title) . '" data-dls-action-ignore="true"' . $keepAttr . ' class="' . e($classes) . '">' . $inner . '</button>';
}
