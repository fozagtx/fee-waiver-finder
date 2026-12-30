import type { RequestContext } from '@mastra/core/request-context';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { readPage, searchWeb } from '../../lib/firecrawl';
import { formatDate } from '../../lib/waivers/dates';
import { saveWaiver } from '../../lib/waivers/db';
import { findEvidenceProblems, pageKey } from '../../lib/waivers/evidence';
import { LEVELS } from '../../lib/waivers/types';

// State of one scan, shared by its tools
export interface Scan {
  pages: Map<string, string>; // text the agent was shown, by pageKey
  savedCount: number;
  newCount: number;
  changedCount: number;
  lastToolError?: string;
}

function currentScan(requestContext?: RequestContext): Scan {
  // Request context values are untyped; only runScan sets this one
  const scan: Scan | undefined = requestContext?.get('scan');
  if (!scan) throw new Error('This tool only works inside a search. Start one from the app.');
  return scan;
}

// Tools return `content` for the model and the chat; screenshots are only for the chat
const textOnly = (output: { content: string }) => ({ type: 'text', value: output.content });

export const searchWebTool = createTool({
  id: 'search_web',
  description: 'Search the web. Returns titles, URLs and short descriptions. Supports operators such as site: and quoted phrases.',
  inputSchema: z.object({
    query: z.string().describe('Search query'),
    limit: z.number().int().min(1).max(20).default(10).describe('Number of results'),
  }),
  outputSchema: z.object({ content: z.string() }),
  execute: async ({ query, limit }, { requestContext }) => {
    const scan = currentScan(requestContext);
    try {
      return { content: await searchWeb(query, limit) };
    } catch (error) {
      scan.lastToolError = `Web search failed: ${error instanceof Error ? error.message : error}`;
      throw new Error(scan.lastToolError);
    }
  },
  toModelOutput: textOnly,
});

export const readPageTool = createTool({
  id: 'read_page',
  description: 'Read the passages of a web page or PDF about fees, waivers, eligibility and dates. Required before saving anything from it.',
  inputSchema: z.object({ url: z.url().describe('Page to read') }),
  outputSchema: z.object({
    content: z.string(),
    screenshots: z.array(z.object({ url: z.string(), screenshot: z.string() })),
  }),
  execute: async ({ url }, { requestContext }) => {
    const scan = currentScan(requestContext);
    try {
      const { text, screenshot } = await readPage(url);
      scan.pages.set(pageKey(url), text);
      return { content: text, screenshots: screenshot ? [{ url, screenshot }] : [] };
    } catch (error) {
      scan.lastToolError = `Could not read ${url}: ${error instanceof Error ? error.message : error}`;
      throw new Error(scan.lastToolError);
    }
  },
  toModelOutput: textOnly,
});

export const saveWaiverTool = createTool({
  id: 'save_waiver',
  description: 'Save one application fee waiver, or update one that is already tracked. Quotes and dates are checked against the page you read; if the check fails, fix the problems and call again.',
  inputSchema: z.object({
    existing_id: z.number().int().optional().describe('id of the already tracked waiver this updates'),
    institution: z.string().min(2).describe('Full official name, no abbreviations'),
    program: z.string().min(2).describe('Programme or school it covers, e.g. "All graduate programmes"'),
    level: z.enum(LEVELS),
    country: z.string(),
    fee: z.string().nullable().describe('Normal application fee, e.g. "$85", or null if not stated'),
    eligibility: z.string().min(5).describe('Who qualifies, in plain words'),
    how_to_apply: z.string().min(5).describe('Steps to get the waiver, including codes, forms and documents'),
    deadline: z.string().nullable().describe('YYYY-MM-DD. The last day to request the waiver, else the application deadline. Give the real date even if it has passed. null only if the page states none'),
    deadline_type: z.enum(['waiver', 'application']).nullable().describe('Which of the two the deadline is'),
    deadline_quote: z.string().nullable().describe('Passage stating the deadline, word for word from deadline_url, or from source_url if that is null'),
    deadline_url: z.url().nullable().default(null).describe('Page you read that states the deadline, if it is not source_url'),
    key_dates: z.array(z.object({ label: z.string(), date: z.string().describe('YYYY-MM-DD') })).default([]).describe('Other dates on those pages: opening date, webinar, second round'),
    waiver_quote: z.string().describe('Passage stating that the fee is waived, word for word from source_url'),
    source_url: z.url().describe('Page you read that states the waiver'),
  }),
  outputSchema: z.object({ content: z.string() }),
  execute: async (input, { requestContext }) => {
    const scan = currentScan(requestContext);
    const waiver = {
      institution: input.institution,
      program: input.program,
      level: input.level,
      country: input.country,
      fee: input.fee,
      eligibility: input.eligibility,
      howToApply: input.how_to_apply,
      deadline: input.deadline,
      deadlineType: input.deadline_type,
      deadlineQuote: input.deadline_quote,
      deadlineUrl: input.deadline_url,
      keyDates: input.key_dates,
      waiverQuote: input.waiver_quote,
      sourceUrl: input.source_url,
    };
    const problems = findEvidenceProblems(waiver, scan.pages);
    if (problems.length > 0) return { content: `Not saved:\n- ${problems.join('\n- ')}` };

    const { id, outcome } = saveWaiver(waiver, input.existing_id);
    scan.savedCount++;
    if (outcome === 'new') scan.newCount++;
    if (outcome === 'changed') scan.changedCount++;
    const deadline = input.deadline ? `deadline ${formatDate(input.deadline)}` : 'no deadline published';
    return { content: `Saved as id ${id} (${outcome}): ${input.institution}, ${input.program}, ${deadline}.` };
  },
  toModelOutput: textOnly,
});
