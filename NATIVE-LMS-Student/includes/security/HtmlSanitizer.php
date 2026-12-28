<?php

declare(strict_types=1);

// Validates href/src attribute URLs against safe schemes and relative paths.
function isSafeSanitizedElementUrl(string $tag, string $rawValue): bool
{
    $val = html_entity_decode(trim($rawValue), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $valClean = preg_replace('/[\x00-\x08\x0e-\x1f\s]+/', '', strtolower($val)) ?? '';
    $isSafeRelative = str_starts_with($val, '/') || str_starts_with($val, '#') || str_starts_with($val, '?');
    $isSafeHttp = str_starts_with($valClean, 'http://') || str_starts_with($valClean, 'https://');
    $isSafeMail = $tag === 'a' && str_starts_with($valClean, 'mailto:');
    $isSafeImageData = $tag === 'img' && preg_match('/^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+\/=]+$/i', $valClean);
    return $isSafeRelative || $isSafeHttp || $isSafeMail || $isSafeImageData;
}

// Filters disallowed attributes and unsafe URLs on an allowed HTML element.
function sanitizeDomElementAttributes(DOMElement $element, string $tag, array $allowedAttrs): void
{
    $tagAllowed = array_merge($allowedAttrs['*'], $allowedAttrs[$tag] ?? []);
    for ($a = $element->attributes->length - 1; $a >= 0; $a--) {
        $attr = $element->attributes->item($a);
        if (!$attr) {
            continue;
        }
        $attrName = strtolower($attr->nodeName);
        if (str_starts_with($attrName, 'on') || !in_array($attrName, $tagAllowed, true)) {
            $element->removeAttribute($attr->nodeName);
            continue;
        }
        if (($attrName === 'href' || $attrName === 'src') && !isSafeSanitizedElementUrl($tag, $attr->nodeValue)) {
            $element->removeAttribute($attr->nodeName);
        }
    }
    if ($tag === 'a' && strtolower($element->getAttribute('target')) === '_blank') {
        $element->setAttribute('rel', 'noopener noreferrer');
    }
}

// Recursively strips unsafe elements, comments, and attributes from a DOM subtree.
function sanitizeDomNodeTree(DOMNode $node, array $allowedTags, array $allowedAttrs): void
{
    $blockedTags = ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'form', 'input', 'textarea', 'select', 'button', 'meta', 'link', 'base'];
    for ($i = $node->childNodes->length - 1; $i >= 0; $i--) {
        $child = $node->childNodes->item($i);
        if ($child instanceof DOMComment) {
            $node->removeChild($child);
            continue;
        }
        if (!($child instanceof DOMElement)) {
            continue;
        }
        $tag = strtolower($child->tagName);
        if (in_array($tag, $blockedTags, true)) {
            $node->removeChild($child);
            continue;
        }
        if (!isset($allowedTags[$tag])) {
            sanitizeDomNodeTree($child, $allowedTags, $allowedAttrs);
            while ($child->firstChild) {
                $node->insertBefore($child->firstChild, $child);
            }
            $node->removeChild($child);
            continue;
        }
        sanitizeDomElementAttributes($child, $tag, $allowedAttrs);
        sanitizeDomNodeTree($child, $allowedTags, $allowedAttrs);
    }
}

// Sanitizes rich-text HTML via a DOMDocument tag/attribute allowlist to prevent stored XSS.
function sanitizeRichHtml(string $html): string
{
    $html = trim($html);
    if ($html === '') {
        return '';
    }

    $allowedTags = array_flip([
        'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'ul', 'ol', 'li', 'a', 'blockquote',
        'table', 'thead', 'tbody', 'tr', 'td', 'th',
        'img', 'hr', 'pre', 'code', 'span', 'div', 'figure', 'figcaption'
    ]);
    $allowedAttrs = [
        'a' => ['href', 'title', 'target', 'rel'],
        'img' => ['src', 'alt', 'title', 'width', 'height', 'loading'],
        'td' => ['colspan', 'rowspan'],
        'th' => ['colspan', 'rowspan', 'scope'],
        '*' => ['class']
    ];

    $doc = new DOMDocument();
    $prevUseErrors = libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8" ?><div id="__dls_root">' . $html . '</div>', LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | LIBXML_NONET);
    libxml_clear_errors();
    libxml_use_internal_errors($prevUseErrors);

    $root = $doc->getElementById('__dls_root');
    if (!$root) {
        return htmlspecialchars($html, ENT_QUOTES, 'UTF-8');
    }

    sanitizeDomNodeTree($root, $allowedTags, $allowedAttrs);

    $output = '';
    foreach ($root->childNodes as $child) {
        $output .= $doc->saveHTML($child);
    }
    return $output;
}
