'use strict';

const sanitizeHtml = require('sanitize-html');

// Server-side HTML sanitizer for user-generated rich text (TinyMCE forum posts and course materials).
// Keeps common formatting tags while stripping <script>, event-handler attributes, and dangerous URL schemes.
const RICH_TEXT_OPTIONS = {
  allowedTags: [
    'p',
    'br',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'ul',
    'ol',
    'li',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'blockquote',
    'a',
    'img',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'span',
    'div',
    'code',
    'pre',
    'hr',
    'figure',
    'figcaption',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    '*': ['class', 'style'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel', 'data'],
  allowedSchemesByTag: {
    img: ['http', 'https', 'data'],
  },
};

// Sanitizes a user-supplied HTML string, returning safe HTML with scripts and inline handlers removed.
function sanitizeRichHtml(input) {
  return sanitizeHtml(String(input == null ? '' : input), RICH_TEXT_OPTIONS);
}

module.exports = { sanitizeRichHtml, RICH_TEXT_OPTIONS };
