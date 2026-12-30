/** @jest-environment node */
import { test } from '@jest/globals';
import assert from 'node:assert/strict';
import {
  COURSE_REVIEW_LABELS,
  getCourseReviewStatus,
  getCourseReviewLabel,
  getCourseReviewBadgeStatus,
  getCourseCategoryLabel,
} from '../../src/utils/course-status.js';
import { sanitizeHtml } from '../../src/utils/sanitizeHtml.js';
import {
  AWARD_TYPE_OPTIONS,
  AWARD_TYPE_META,
  formatFileSize,
  formatDateTime,
  formatDateShort,
  isImageFile,
  isPdfFile,
} from '../../src/features/certificates/utils/certificate-utils.js';
import {
  sessionKey,
  formatDate,
  formatRelativeDate,
  normalizeCategoryLabel,
  isMandatoryCategory,
  groupSessionsByCourse,
} from '../../src/features/forum/utils/forum-utils.js';
import {
  DENSO_LOCATIONS,
  MAP_VIEW_MODES,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsDirectUrl,
} from '../../src/data/densoLocations.js';
import { getInitialTheme, applyTheme, toggleTheme } from '../../src/utils/theme.js';

// Verifies course-status helpers map workflow states and categories.
test('course-status helpers map workflow states and categories', () => {
  assert.equal(COURSE_REVIEW_LABELS.published, 'Dipublikasikan');
  assert.equal(getCourseReviewStatus(null), 'draft');
  assert.equal(getCourseReviewStatus('approved'), 'approved');
  assert.equal(getCourseReviewStatus({ review_status: 'revision_requested' }), 'revision_requested');
  assert.equal(getCourseReviewLabel('pending_review'), 'Menunggu Review');
  assert.equal(getCourseReviewLabel('unknown_status'), 'Draft');
  assert.equal(getCourseReviewBadgeStatus('published'), 'published');
  assert.equal(getCourseReviewBadgeStatus('revision_requested'), 'rejected');
  assert.equal(getCourseReviewBadgeStatus('approved'), 'approved');
  assert.equal(getCourseReviewBadgeStatus('draft'), 'pending_review');
  assert.equal(getCourseCategoryLabel('Wajib'), 'Mandatory');
  assert.equal(getCourseCategoryLabel('Wajib', { detailed: true }), 'Mandatory (Wajib)');
  assert.equal(getCourseCategoryLabel('Pilihan'), 'Opsional');
  assert.equal(getCourseCategoryLabel('Opsional', { detailed: true }), 'Opsional (Catalog)');
});

// Verifies sanitizeHtml escapes markup safely when DOMParser is unavailable.
test('sanitizeHtml escapes markup safely when DOMParser is unavailable', () => {
  assert.equal(sanitizeHtml(''), '');
  assert.equal(sanitizeHtml('   '), '');
  assert.equal(sanitizeHtml('<script>alert("xss")</script>'), '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  assert.equal(sanitizeHtml("a & b < c > d 'e'"), 'a &amp; b &lt; c &gt; d &#39;e&#39;');
});

// Verifies sanitizeHtml strips dangerous tags, event handlers, and edge cases.
test('sanitizeHtml strips dangerous tags, event handlers, and edge cases', () => {
  const prevDOMParser = globalThis.DOMParser;

  function makeNode(nodeType, tagName = '', attrs = {}, children = [], text = '') {
    const attrMap = new Map(Object.entries(attrs));
    const node = {
      nodeType,
      tagName,
      childNodes: children,
      parentNode: null,
      textContent: text,
      get firstChild() {
        return node.childNodes[0] || null;
      },
      get attributes() {
        return Array.from(attrMap.entries()).map(([name, value]) => ({ name, value }));
      },
      removeAttribute(name) {
        attrMap.delete(name);
      },
      getAttribute(name) {
        return attrMap.get(name) ?? null;
      },
      setAttribute(name, value) {
        attrMap.set(name, value);
      },
      remove() {
        if (node.parentNode) node.parentNode.removeChild(node);
      },
      removeChild(child) {
        const idx = node.childNodes.indexOf(child);
        if (idx >= 0) node.childNodes.splice(idx, 1);
      },
      insertBefore(newNode, refNode) {
        if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
        newNode.parentNode = node;
        const idx = node.childNodes.indexOf(refNode);
        if (idx >= 0) node.childNodes.splice(idx, 0, newNode);
        else node.childNodes.push(newNode);
      },
      get innerHTML() {
        return node.childNodes
          .map((c) => {
            if (c.nodeType === 3) return c.textContent;
            const attrStr = Array.from(c.attributes)
              .map((a) => ` ${a.name}="${a.value}"`)
              .join('');
            return `<${c.tagName.toLowerCase()}${attrStr}>${c.innerHTML}</${c.tagName.toLowerCase()}>`;
          })
          .join('');
      },
    };
    for (const c of children) c.parentNode = node;
    return node;
  }

  globalThis.DOMParser = class {
    parseFromString() {
      const comment = makeNode(8);
      const script = makeNode(1, 'SCRIPT', {}, [], 'evil()');
      const linkBad = makeNode(1, 'A', { href: 'javascript:alert(1)', onclick: 'bad()' }, [
        makeNode(3, '', {}, [], 'bad'),
      ]);
      const linkGood = makeNode(1, 'A', { href: 'https://example.com', target: '_blank' }, [
        makeNode(3, '', {}, [], 'ok'),
      ]);
      const linkRel = makeNode(1, 'A', { href: '/home', onclick: 'x' }, []);
      const linkMail = makeNode(1, 'A', { href: 'mailto:a@b.com' }, []);
      const linkEmpty = makeNode(1, 'A', { href: '   ' }, []);
      const imgGood = makeNode(1, 'IMG', { src: 'data:image/png;base64,AAAA', alt: 'pic' }, []);
      const imgBad = makeNode(1, 'IMG', { src: 'vbscript:bad', onerror: 'alert(1)' }, []);
      const unknownTag = makeNode(1, 'CUSTOM', {}, [makeNode(1, 'STRONG', {}, [makeNode(3, '', {}, [], 'keep')])]);
      const root = makeNode(1, 'DIV', {}, [
        comment,
        script,
        linkBad,
        linkGood,
        linkRel,
        linkMail,
        linkEmpty,
        imgGood,
        imgBad,
        unknownTag,
      ]);
      return { body: { firstElementChild: root } };
    }
  };

  try {
    const out = sanitizeHtml('<p>input</p>');
    assert.ok(!out.includes('<script>'));
    assert.ok(!out.includes('onclick'));
    assert.ok(!out.includes('onerror'));
    assert.ok(!out.includes('javascript:'));
    assert.ok(!out.includes('vbscript:'));
    assert.ok(out.includes('href="https://example.com"'));
    assert.ok(out.includes('rel="noopener noreferrer"'));
    assert.ok(out.includes('href="/home"'));
    assert.ok(out.includes('href="mailto:a@b.com"'));
    assert.ok(out.includes('src="data:image/png;base64,AAAA"'));
    assert.ok(out.includes('<strong>keep</strong>'));
    assert.ok(!out.includes('<custom>'));
  } finally {
    globalThis.DOMParser = prevDOMParser;
  }
});

// Verifies certificate-utils format sizes, dates, and detect image/pdf files.
test('certificate-utils format sizes, dates, and detect image/pdf files', () => {
  assert.equal(AWARD_TYPE_OPTIONS.length, 3);
  assert.equal(AWARD_TYPE_META.award.label, 'Penghargaan');
  assert.equal(formatFileSize(0), '-');
  assert.equal(formatFileSize(-5), '-');
  assert.equal(formatFileSize('bad'), '-');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.00 MB');

  assert.equal(formatDateTime(null), '—');
  assert.equal(formatDateTime('not-a-date'), '—');
  assert.ok(formatDateTime('2026-12-22T10:30:00Z').length > 4);
  assert.equal(formatDateShort(null), '—');
  assert.equal(formatDateShort('not-a-date'), '—');
  assert.ok(formatDateShort('2026-12-22T10:30:00Z').length > 4);

  assert.equal(isImageFile({ mime_type: 'image/png' }), true);
  assert.equal(isImageFile({ original_filename: 'photo.WEBP' }), true);
  assert.equal(isImageFile({ original_filename: 'doc.pdf' }), false);
  assert.equal(isPdfFile({ mime_type: 'application/pdf' }), true);
  assert.equal(isPdfFile({ name: 'cert.PDF' }), true);
  assert.equal(isPdfFile({ name: 'photo.jpg' }), false);
});

// Verifies forum-utils format dates, normalize categories, and edge cases.
test('forum-utils format dates, normalize categories, and edge cases', () => {
  assert.equal(sessionKey(null), '');
  assert.equal(sessionKey({ course_code: 'DX-01', session_code: 'S1' }), 'DX-01:S1');
  assert.equal(formatDate(''), '');
  assert.equal(formatDate('bad-date'), '');
  assert.ok(formatDate('2026-12-22T08:00:00Z').length > 4);

  assert.equal(formatRelativeDate(null), 'Belum ada aktivitas');
  assert.equal(formatRelativeDate('bad-date'), 'Belum ada aktivitas');
  assert.equal(formatRelativeDate(new Date(Date.now() - 10_000).toISOString()), 'Baru saja');
  assert.match(formatRelativeDate(new Date(Date.now() - 5 * 60_000).toISOString()), /menit lalu/);
  assert.match(formatRelativeDate(new Date(Date.now() - 3 * 3600_000).toISOString()), /jam lalu/);
  assert.match(formatRelativeDate(new Date(Date.now() - 2 * 86400_000).toISOString()), /hari lalu/);
  assert.ok(formatRelativeDate(new Date(Date.now() - 30 * 86400_000).toISOString()).length > 4);

  assert.equal(normalizeCategoryLabel(''), 'Umum');
  assert.equal(normalizeCategoryLabel('Wajib'), 'Mandatory');
  assert.equal(normalizeCategoryLabel('Pilihan'), 'Opsional');
  assert.equal(normalizeCategoryLabel('Opsional'), 'Opsional');
  assert.equal(normalizeCategoryLabel('Khusus'), 'Khusus');
  assert.equal(isMandatoryCategory('wajib'), true);
  assert.equal(isMandatoryCategory('Pilihan'), false);

  const grouped = groupSessionsByCourse([
    {
      course_code: 'B',
      course_title: 'Beta',
      threads_count: 1,
      unanswered_count: 0,
      locked_count: 0,
      is_open: true,
      last_activity_at: '2026-12-20T00:00:00Z',
    },
    {
      course_code: 'A',
      course_title: 'Alpha',
      threads_count: 2,
      unanswered_count: 2,
      locked_count: 1,
      is_open: false,
      last_activity_at: '2026-12-19T00:00:00Z',
    },
    {
      course_code: 'A',
      course_title: 'Alpha',
      threads_count: 3,
      unanswered_count: 1,
      locked_count: 0,
      is_open: true,
      last_activity_at: '2026-12-21T00:00:00Z',
    },
    {
      course_code: 'C',
      course_title: 'Charlie',
      threads_count: 5,
      unanswered_count: 0,
      locked_count: 0,
      is_open: true,
    },
  ]);
  assert.equal(grouped[0].course_code, 'A');
  assert.equal(grouped[0].threads_count, 5);
  assert.equal(grouped[0].unanswered_count, 3);
  assert.equal(grouped[0].open_sessions_count, 1);
  assert.equal(grouped[0].last_activity_at, '2026-12-21T00:00:00Z');
  assert.equal(grouped[1].course_code, 'C');
});

// Verifies densoLocations expose valid facilities and map URL builders.
test('densoLocations expose valid facilities and map URL builders', () => {
  assert.ok(DENSO_LOCATIONS.length >= 5);
  assert.equal(MAP_VIEW_MODES.length, 3);
  const sunter = DENSO_LOCATIONS[0];
  assert.match(buildGoogleMapsEmbedUrl(sunter, 'hybrid', 15), /t=h&z=15/);
  assert.match(buildGoogleMapsEmbedUrl(null, 'unknown'), /t=k&z=17/);
  assert.match(buildGoogleMapsDirectUrl(sunter), /google\.com\/maps\/search/);
  assert.match(buildGoogleMapsDirectUrl({ name: 'Test', address: 'Jakarta' }), /Test%20Jakarta/);
});

// Verifies theme helpers safely handle SSR and browser toggle lifecycle.
test('theme helpers safely handle SSR and browser toggle lifecycle', () => {
  assert.equal(getInitialTheme(), 'light');
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLS = globalThis.localStorage;
  const store = new Map();
  const classes = new Set();
  const attrs = new Map();
  const dispatched = [];
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
  };
  const dataset = {};
  globalThis.document = {
    documentElement: {
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c),
      },
      dataset,
      setAttribute: (k, v) => attrs.set(k, v),
    },
  };
  globalThis.window = {
    dispatchEvent: (evt) => dispatched.push(evt.detail),
  };
  try {
    assert.equal(getInitialTheme(), 'light');
    applyTheme('dark', true);
    assert.equal(classes.has('dark'), true);
    assert.equal(dataset.theme, 'dark');
    assert.equal(getInitialTheme(), 'dark');
    assert.equal(toggleTheme(), 'light');
    assert.equal(classes.has('dark'), false);
    assert.equal(dataset.theme, 'light');
    assert.equal(toggleTheme(), 'dark');
    assert.equal(dispatched.length, 3);
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.localStorage = prevLS;
  }
});
