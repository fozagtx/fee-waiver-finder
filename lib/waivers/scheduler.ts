import { listDueSearches, resetInterruptedSearches } from './db';
import { runScan, sendDeadlineReminders } from './scan';

const TICK_MS = 15 * 60_000;
const RECHECK_MS = 24 * 60 * 60_000;

async function tick(): Promise<void> {
  await sendDeadlineReminders();
  for (const search of listDueSearches(new Date(Date.now() - RECHECK_MS).toISOString())) {
    // The failure is stored on the search and shown in the app; the others still run
    await runScan(search.id, { automatic: true }).catch((error) => console.error(`Daily check "${search.query}" failed:`, error));
  }
}

let ticking = false;

function safeTick(): void {
  if (ticking) return; // the previous round of checks is still going
  ticking = true;
  tick()
    .catch((error) => console.error('Scheduled check failed:', error))
    .finally(() => { ticking = false; });
}

export function startScheduler(): void {
  resetInterruptedSearches();
  safeTick();
  setInterval(safeTick, TICK_MS);
}
