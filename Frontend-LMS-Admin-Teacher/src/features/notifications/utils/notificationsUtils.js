import { BookOpen, ClipboardCheck, Megaphone, MessageSquare, Settings } from 'lucide-react';

export const CATEGORIES = [
  ['all', 'Semua'],
  ['unread', 'Belum dibaca'],
  ['important', 'Penting'],
  ['announcement', 'Pengumuman'],
  ['course', 'Kursus'],
  ['assessment', 'Assessment'],
  ['forum', 'Forum'],
  ['system', 'System'],
];

export const AUDIENCES = [
  ['student', 'Student'],
  ['teacher', 'Teacher'],
  ['admin', 'Admin'],
];

export const CATEGORY_NAME = Object.fromEntries(
  CATEGORIES.filter(([key]) => key !== 'all' && key !== 'unread' && key !== 'important')
);

export const CATEGORY_ICON = {
  course: BookOpen,
  assessment: ClipboardCheck,
  forum: MessageSquare,
  system: Settings,
  announcement: Megaphone,
};

// Splits notification text into paragraph and bullet-list blocks plus a plain-text preview snippet.
export function parseNotificationMessage(rawText) {
  const lines = String(rawText || '')
    .replaceAll('\r\n', '\n')
    .split('\n');
  const blocks = [];
  let currentParagraph = [];
  let currentBullets = [];

  const flushParagraph = () => {
    if (currentParagraph.length) {
      blocks.push({ type: 'text', value: currentParagraph.join('\n').trim() });
      currentParagraph = [];
    }
  };
  const flushBullets = () => {
    if (currentBullets.length) {
      blocks.push({ type: 'bullets', items: currentBullets });
      currentBullets = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushBullets();
      continue;
    }
    if (/^[•\-*]\s+/.test(line)) {
      flushParagraph();
      currentBullets.push(line.replace(/^[•\-*]\s+/, '').trim());
    } else {
      flushBullets();
      currentParagraph.push(line);
    }
  }
  flushParagraph();
  flushBullets();

  const firstText = blocks.find((b) => b.type === 'text')?.value || '';
  const snippetSource = firstText || blocks[0]?.items?.[0] || '';
  return { blocks, snippet: snippetSource.replace(/\s+/g, ' ').trim() };
}
