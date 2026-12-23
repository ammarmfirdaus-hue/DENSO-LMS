import { lookupDict, translateRaw } from './translator';

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'NOSCRIPT', 'SVG', 'MATH']);
const ATTRS = ['placeholder', 'title', 'aria-label'];
const origTextMap = new WeakMap();
const origAttrMap = new WeakMap();

function shouldSkip(el) {
  if (!el || el.nodeType !== 1) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.closest?.('[data-no-i18n="true"], [contenteditable="true"], .tox-tinymce')) return true;
  return false;
}

function applyTextNode(node, locale) {
  if (!node || !node.parentElement || shouldSkip(node.parentElement)) return;
  const current = node.nodeValue || '';
  if (!current.trim()) return;

  if (locale === 'en') {
    const next = translateRaw(current);
    if (next !== null && next !== current) {
      if (!origTextMap.has(node)) origTextMap.set(node, current);
      node.nodeValue = next;
    }
  } else if (origTextMap.has(node)) {
    const orig = origTextMap.get(node);
    if (node.nodeValue !== orig) node.nodeValue = orig;
    origTextMap.delete(node);
  }
}

function applyElementAttrs(el, locale) {
  if (shouldSkip(el)) return;
  let saved = origAttrMap.get(el);
  if (locale === 'en') {
    for (const attr of ATTRS) {
      if (!el.hasAttribute(attr)) continue;
      const val = el.getAttribute(attr);
      const next = translateRaw(val);
      if (next !== null && next !== val) {
        if (!saved) {
          saved = {};
          origAttrMap.set(el, saved);
        }
        if (!(attr in saved)) saved[attr] = val;
        el.setAttribute(attr, next);
      }
    }
  } else if (saved) {
    for (const [attr, origVal] of Object.entries(saved)) el.setAttribute(attr, origVal);
    origAttrMap.delete(el);
  }
}

export function applyDomTreeLocale(root, locale) {
  if (!root) return;
  if (root.nodeType === 3) {
    applyTextNode(root, locale);
    return;
  }
  if (root.nodeType !== 1) return;
  applyElementAttrs(root, locale);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (node.nodeType === 1) applyElementAttrs(node, locale);
    else if (node.nodeType === 3) applyTextNode(node, locale);
  }
}

export function syncDocumentTitle(locale) {
  if (locale !== 'en' || !document.title) return;
  const parts = document.title.split(' | ');
  const mapped = parts.map((p) => lookupDict(p.trim()) || p.trim()).join(' | ');
  if (mapped !== document.title) document.title = mapped;
}

