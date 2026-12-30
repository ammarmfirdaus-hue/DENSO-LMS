export const COUNTRY_CODES = ['+62', '+65', '+81', '+60', '+1'];

export const TABS = [
  { id: 'profile', label: 'Profil' },
  { id: 'work', label: 'Pekerjaan' },
  { id: 'security', label: 'Keamanan' },
  { id: 'display', label: 'Tampilan' },
];

export const LABEL_CLASS = 'mb-1.5 block text-[12px] font-medium text-[#8C939F] dark:text-[#8f8f8f]';
export const INPUT_CLASS =
  'h-[42px] w-full rounded-[7px] border border-[#E6E8EC] bg-white px-3.5 text-[13.5px] font-medium text-[#2B2F36] placeholder:font-normal placeholder:text-[#A0A7B4] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed] dark:placeholder:text-slate-500';
export const READONLY_CLASS =
  'h-[42px] w-full cursor-not-allowed rounded-[7px] border border-[#E6E8EC] bg-[#F8F9FB] px-3.5 text-[13.5px] font-medium text-[#6B7280] outline-none dark:border-[#3f3f3f]/80 dark:bg-[#242424]/70 dark:text-[#8f8f8f]';

// Splits a full name on the first space for the two-field profile form.
export function splitFullname(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { firstName: '', lastName: '' };
  const idx = trimmed.indexOf(' ');
  if (idx === -1) return { firstName: trimmed, lastName: '' };
  return { firstName: trimmed.slice(0, idx).trim(), lastName: trimmed.slice(idx + 1).trim() };
}

// Extracts country dialing code (+62/+65/+81/+60/+1) and local number; normalizes leading 0 or 62 to +62.
export function parsePhoneNumber(raw) {
  const text = String(raw || '').trim();
  if (!text) return { code: '+62', local: '' };
  for (const code of COUNTRY_CODES) {
    if (text.startsWith(code)) return { code, local: text.slice(code.length).trim() };
  }
  if (/^62\d{7,}$/.test(text.replace(/[\s-]/g, ''))) {
    return { code: '+62', local: text.replace(/^62/, '').trim() };
  }
  if (text.startsWith('0')) return { code: '+62', local: text.slice(1).trim() };
  return { code: '+62', local: text };
}

export function composePhoneNumber(code, local) {
  const cleanedLocal = String(local || '')
    .trim()
    .replace(/^0+/, '');
  if (!cleanedLocal) return '';
  return `${code} ${cleanedLocal}`.slice(0, 30);
}

export function formatRoleLabel(role) {
  const r = String(role || '').toLowerCase();
  if (r === 'admin') return 'Administrator';
  if (r === 'teacher' || r === 'trainer') return 'Teacher';
  if (r === 'reviewer') return 'Reviewer';
  return role ? String(role) : 'Pengguna';
}
