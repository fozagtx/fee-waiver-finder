import { isCalendarDate, textStatesDate } from './dates';
import type { WaiverInput } from './types';

const plain = (text: string) =>
  text
    .replace(/\]\([^)]*\)/g, ']') // drop markdown link targets
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');

export function pageKey(url: string): string {
  const { host, pathname, search } = new URL(url);
  return host.replace(/^www\./, '') + pathname.replace(/\/+$/, '') + search;
}

const quoteIsOnPage = (quote: string, page: string) => plain(quote).length >= 15 && plain(page).includes(plain(quote));

// Returns what is wrong with a finding, worded so the agent can correct it. Empty means it is supported.
export function findEvidenceProblems(input: WaiverInput, pages: Map<string, string>): string[] {
  const deadlineUrl = input.deadlineUrl ?? input.sourceUrl;
  const page = pages.get(pageKey(input.sourceUrl));
  const deadlinePage = pages.get(pageKey(deadlineUrl));
  if (page === undefined) return [`source_url was not read in this run. Call read_page on ${input.sourceUrl} first.`];
  if (deadlinePage === undefined) return [`deadline_url was not read in this run. Call read_page on ${deadlineUrl} first.`];

  const problems: string[] = [];
  if (!quoteIsOnPage(input.waiverQuote, page)) {
    problems.push('waiver_quote is not on the page. Copy one continuous passage word for word.');
  }
  if (input.deadline) {
    if (!isCalendarDate(input.deadline)) {
      problems.push('deadline is not a real YYYY-MM-DD date.');
    }
    if (!input.deadlineType) problems.push('deadline_type is required with a deadline.');
    if (!input.deadlineQuote || !quoteIsOnPage(input.deadlineQuote, deadlinePage)) {
      problems.push(`deadline_quote is not on ${deadlineUrl}. Copy the passage that states the deadline word for word, and set deadline_url if it is on another page.`);
    } else if (isCalendarDate(input.deadline) && !textStatesDate(input.deadlineQuote, input.deadline)) {
      problems.push(`deadline_quote does not state ${input.deadline}. Quote the passage with that date, or correct the date.`);
    }
  }
  for (const { label, date } of input.keyDates) {
    if (!isCalendarDate(date) || !(textStatesDate(page, date) || textStatesDate(deadlinePage, date))) problems.push(`key date "${label}" (${date}) is not on the page. Remove or correct it.`);
  }
  return problems;
}
