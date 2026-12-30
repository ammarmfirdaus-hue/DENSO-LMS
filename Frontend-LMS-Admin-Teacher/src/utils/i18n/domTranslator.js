// Walks DOM nodes and attributes to translate Indonesian UI text into English.
import { lookupDict, translateRaw } from './translator';

const SKIP_TEXT_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'NOSCRIPT', 'SVG', 'MATH']);
const SKIP_ATTR_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'NOSCRIPT', 'SVG', 'MATH']);
const ATTRS = ['placeholder', 'title', 'aria-label'];
const origTextMap = new WeakMap();
const origAttrMap = new WeakMap();

function isSkippedContext(el) {
  if (el?.nodeType !== 1) return true;
  if (el.closest?.('[data-no-i18n="true"], [contenteditable="true"], .tox-tinymce')) return true;
  return false;
}

function shouldSkip(el) {
  return isSkippedContext(el) || SKIP_TEXT_TAGS.has(el.tagName);
}

function shouldSkipAttrs(el) {
  return isSkippedContext(el) || SKIP_ATTR_TAGS.has(el.tagName);
}

function applyTextNode(node, locale) {
  if (!node?.parentElement || shouldSkip(node.parentElement)) return;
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

function applyEnglishAttrs(el, saved) {
  let nextSaved = saved;
  for (const attr of ATTRS) {
    if (!el.hasAttribute(attr)) continue;
    const val = el.getAttribute(attr);
    const next = translateRaw(val);
    if (next === null || next === val) continue;
    if (!nextSaved) {
      nextSaved = {};
      origAttrMap.set(el, nextSaved);
    }
    if (!(attr in nextSaved)) nextSaved[attr] = val;
    el.setAttribute(attr, next);
  }
}

function applyElementAttrs(el, locale) {
  if (shouldSkipAttrs(el)) return;
  const saved = origAttrMap.get(el);
  if (locale === 'en') {
    applyEnglishAttrs(el, saved);
    return;
  }
  if (saved) {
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
  if (document.documentElement?.dataset?.noI18n === 'true') return;
  let sep = null;
  if (document.title.includes(' | ')) sep = ' | ';
  else if (document.title.includes(' - ')) sep = ' - ';
  if (!sep) {
    const single = lookupDict(document.title.trim()) || translateRaw(document.title.trim());
    if (single && single !== document.title) document.title = single;
    return;
  }
  const parts = document.title.split(sep);
  const mapped = parts.map((p) => lookupDict(p.trim()) || translateRaw(p.trim()) || p.trim()).join(sep);
  if (mapped !== document.title) document.title = mapped;
}

