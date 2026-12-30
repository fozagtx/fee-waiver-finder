import { runScan } from './scan';

export type LiveMessage =
  | { type: 'event'; event: { type: string; [key: string]: unknown } }
  | { type: 'response'; content: string }
  | { type: 'done' }
  | { type: 'error'; error: string };

// Progress of chat searches since the server started, by search id. On globalThis because Next bundles
// each route separately, so module state isn't shared.
const store = globalThis as typeof globalThis & { liveSearches?: Map<number, LiveMessage[]> };
const live = (store.liveSearches ??= new Map());

export const readLiveSearch = (searchId: number, after: number) => live.get(searchId)?.slice(after);

// Starts the search in the background, or leaves it alone if it is already being followed
export function startLiveSearch(searchId: number): void {
  const last = live.get(searchId)?.at(-1);
  if (live.has(searchId) && last?.type !== 'done' && last?.type !== 'error') return;

  const messages: LiveMessage[] = [];
  live.set(searchId, messages);
  runScan(searchId, {
    automatic: false,
    onEvent: (event) => messages.push({ type: 'event', event: { ...event, timestamp: Date.now() } }),
  }).then(
    (content) => messages.push({ type: 'response', content }, { type: 'done' }),
    (error) => {
      console.error('Search failed:', error);
      messages.push({ type: 'error', error: error instanceof Error ? error.message : String(error) });
    }
  );
}
