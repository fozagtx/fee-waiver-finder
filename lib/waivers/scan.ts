import { RequestContext } from '@mastra/core/request-context';
import { type OnEvent, runWaiverAgent } from '@/lib/open-researcher-agent';
import type { Scan } from '@/mastra/tools/waiver-tools';
import { formatDate, localToday } from './dates';
import { claimSearch, finishSearch, getSearch, listWaivers, raiseDeadlineReminders, setSearchActive } from './db';
import { sendPush } from './push';

function buildPrompt(query: string): string {
  const tracked = listWaivers()
    .filter((w) => w.status !== 'hidden')
    .map((w) => `- id ${w.id}: ${w.institution}, ${w.program} (${w.level}), deadline ${w.deadline ?? 'none'}, ${w.sourceUrl}`);
  return [
    `Today is ${formatDate(localToday())}.`,
    `Request: ${query}`,
    tracked.length > 0 ? `Already tracked. Re-check only those that fit the request:\n${tracked.join('\n')}` : 'Nothing is tracked yet.',
  ].join('\n\n');
}

export async function sendDeadlineReminders(): Promise<void> {
  const reminders = raiseDeadlineReminders();
  if (reminders.length > 0) {
    await sendPush(reminders.length === 1 ? 'Fee waiver deadline' : `${reminders.length} fee waiver deadlines`, reminders.join('\n'));
  }
}

// Runs one search and returns the agent's answer. Failures are stored on the search, then rethrown.
export async function runScan(
  searchId: number,
  { automatic, onEvent = () => {} }: { automatic: boolean; onEvent?: OnEvent }
): Promise<string> {
  const search = getSearch(searchId);
  if (!search) throw new Error('This search no longer exists.');
  if (!claimSearch(searchId)) throw new Error('This search is already running. Its results will appear below.');

  const scan: Scan = { pages: new Map(), savedCount: 0, newCount: 0, changedCount: 0 };
  const requestContext = new RequestContext();
  requestContext.set('scan', scan);

  try {
    const answer = await runWaiverAgent(buildPrompt(search.query), requestContext, onEvent);
    // A run in which nothing could be read is a failure, not "no waivers found"
    if (scan.pages.size === 0 && scan.lastToolError) throw new Error(scan.lastToolError);
    finishSearch(searchId, null);
    // Questions that turned up nothing aren't worth repeating every day; they can be resumed by hand
    if (!automatic) setSearchActive(searchId, scan.savedCount > 0);
    return answer;
  } catch (error) {
    finishSearch(searchId, error instanceof Error ? error.message : String(error));
    throw error;
  } finally {
    // Waivers saved before a failure still count
    const found = [
      scan.newCount > 0 && `${scan.newCount} new`,
      scan.changedCount > 0 && `${scan.changedCount} with a changed deadline`,
    ].filter(Boolean).join(', ');
    if (found) await sendPush('Fee waivers updated', `${found}. Search: ${search.query}`);
    await sendDeadlineReminders();
  }
}
