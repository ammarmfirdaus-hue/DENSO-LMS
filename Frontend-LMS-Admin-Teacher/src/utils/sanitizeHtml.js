const BLOCKED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'form',
  'input',
  'textarea',
  'select',
  'button',
  'meta',
  'link',
  'base',
]);

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'a',
  'blockquote',
  'table',
  'thead',
  'tbody',
  'tr',
  'td',
  'th',
  'img',
  'hr',
  'pre',
  'code',
  'span',
  'div',
  'figure',
  'figcaption',
]);

const GLOBAL_ATTRS = new Set(['class']);
const TAG_ATTRS = {
  a: new Set(['href', 'title', 'target', 'rel']),
  img: new Set(['src', 'alt', 'title', 'width', 'height', 'loading']),
  td: new Set(['colspan', 'rowspan']),
  th: new Set(['colspan', 'rowspan', 'scope']),
};

// Allowlist-based URL check: permits relative paths, http(s), mailto on <a>, and base64 raster images on <img>.
function isSafeUrl(tag, rawValue) {
  const trimmed = String(rawValue || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('#') || trimmed.startsWith('?')) return true;
  const compact = trimmed.replace(/[\s\p{Cc}]+/gu, '').toLowerCase();
  if (compact.startsWith('http://') || compact.startsWith('https://')) return true;
  if (tag === 'a' && compact.startsWith('mailto:')) return true;
  if (tag === 'img' && /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(compact)) return true;
  return false;
}

function sanitizeElementAttributes(child, tag) {
  const perTag = TAG_ATTRS[tag];
  for (const attr of Array.from(child.attributes)) {
    const name = attr.name.toLowerCase();
    if (name.startsWith('on') || (!GLOBAL_ATTRS.has(name) && !perTag?.has(name))) {
      child.removeAttribute(attr.name);
      continue;
    }
    if ((name === 'href' || name === 'src') && !isSafeUrl(tag, attr.value)) {
      child.removeAttribute(attr.name);
    }
  }
  if (tag === 'a' && String(child.getAttribute('target') || '').toLowerCase() === '_blank') {
    child.setAttribute('rel', 'noopener noreferrer');
  }
}

// Recursively strips blocked tags, unwraps unknown tags, drops event handlers/disallowed attrs,
// and enforces rel="noopener noreferrer" on target="_blank" links.
function cleanNodeTree(parent, doc) {
  const children = Array.from(parent.childNodes);
  for (const child of children) {
    if (child.nodeType === 8) {
      child.remove();
      continue;
    }
    if (child.nodeType !== 1) continue;
    const tag = child.tagName.toLowerCase();
    if (BLOCKED_TAGS.has(tag)) {
      child.remove();
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) {
      cleanNodeTree(child, doc);
      while (child.firstChild) {
        parent.insertBefore(child.firstChild, child);
      }
      child.remove();
      continue;
    }
    sanitizeElementAttributes(child, tag);
    cleanNodeTree(child, doc);
  }
}

// Sanitizes rich-text HTML via DOMParser before rendering to mitigate stored XSS (escapes if DOMParser is absent).
export function sanitizeHtml(rawHtml) {
  const input = String(rawHtml || '');
  if (!input.trim()) return '';
  if (typeof DOMParser === 'undefined') {
    return input.replace(
      /[<>&"']/g,
      (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[ch]
    );
  }
  const doc = new DOMParser().parseFromString(`<div>${input}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';
  cleanNodeTree(root, doc);
  return root.innerHTML;
}
