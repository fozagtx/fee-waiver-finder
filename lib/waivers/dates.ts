const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

// The user's calendar day, not the UTC one
export function localToday(now = new Date()): string {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

export function isCalendarDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function describeDaysLeft(days: number): string {
  if (days < 0) return 'passed';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}

function yearsIn(text: string): Set<string> {
  const years = new Set(text.match(/\b20\d{2}\b/g));
  for (const [, end] of text.matchAll(/\b20\d{2}\s*[-–—/]\s*(\d{2})\b/g)) years.add(`20${end}`); // "2026-27"
  return years;
}

// True when the text states this day and month, and doesn't state only other years
export function textStatesDate(text: string, iso: string): boolean {
  const [year, month, day] = iso.split('-');
  const m = Number(month);
  const d = Number(day);
  const name = `${MONTHS[m - 1].slice(0, 3)}(?:${MONTHS[m - 1].slice(3)}|t)?\\.?`;
  const dayPattern = `0?${d}(?:st|nd|rd|th)?`;
  const patterns = [
    `\\b${name}\\s+${dayPattern}\\b`,
    `\\b${dayPattern}\\s+(?:of\\s+)?${name}(?![a-z])`,
    `\\b0?${m}[/.-]0?${d}(?![\\d])`,
    `\\b0?${d}[/.-]0?${m}(?![\\d])`,
  ];
  if (!patterns.some((pattern) => new RegExp(pattern, 'i').test(text))) return false;
  const years = yearsIn(text);
  return years.size === 0 || years.has(year);
}
