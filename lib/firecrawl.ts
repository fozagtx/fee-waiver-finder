import Firecrawl, { type SearchResultWeb } from '@mendable/firecrawl-js';

function firecrawl(): Firecrawl {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) throw new Error('FIRECRAWL_API_KEY environment variable is not set');
  return new Firecrawl({ apiKey });
}

// One "[n] title / URL / Description" block per result, the format the results panel parses line by line
export async function searchWeb(query: string, limit: number): Promise<string> {
  const { web = [] } = await firecrawl().search(query, { limit });
  if (web.length === 0) return 'No search results found.';
  const blocks = (web as SearchResultWeb[]).map(({ title, url, description }, index) => // no scrapeOptions, so never documents
    `[${index + 1}] ${title}\nURL: ${url}\nDescription: ${(description ?? '').replace(/\s+/g, ' ').slice(0, 300)}\n`);
  return `Found ${web.length} results:\n\n${blocks.join('\n')}`;
}

const RELEVANT = /\bfees?\b|waive|deadline|\bdue\b|\bfree\b|no cost|eligib|\b(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/i;
const MAX_EXCERPT_CHARS = 12_000;

// Keeps the blocks about fees, waivers and dates, each with its neighbours. Every page read is sent to
// the model again on each later step, so whole pages would multiply the cost of a run.
export function relevantPassages(markdown: string): string {
  const blocks = markdown.split(/\n\s*\n/).filter((block) => block.trim());
  const keep = new Set<number>([0]);
  blocks.forEach((block, index) => {
    if (RELEVANT.test(block)) for (const near of [index - 1, index, index + 1]) keep.add(near);
  });

  let text = '';
  let previous = -1;
  for (const index of [...keep].sort((a, b) => a - b)) {
    if (!blocks[index]) continue;
    // The marker is a word, so a quote can't be matched across a gap
    const part = `${previous >= 0 && index > previous + 1 ? '[skipped]\n\n' : ''}${blocks[index].slice(0, 2_000)}\n\n`;
    if (text.length + part.length > MAX_EXCERPT_CHARS) return `${text}[skipped the rest of the page]`;
    text += part;
    previous = index;
  }
  return text.trim();
}

export async function readPage(url: string): Promise<{ text: string; screenshot?: string }> {
  const { markdown, screenshot } = await firecrawl().scrape(url, {
    formats: ['markdown', { type: 'screenshot', fullPage: true }],
    maxAge: 3_600_000, // deadlines change, so accept a cached copy for an hour at most
  });
  if (!markdown) throw new Error('The page has no readable text');
  return { text: relevantPassages(markdown), screenshot };
}
