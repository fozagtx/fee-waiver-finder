import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { PushSubscription } from 'web-push';
import { daysBetween, describeDaysLeft, formatDate, localToday } from './dates';
import type { Alert, Search, Waiver, WaiverInput, WaiverStatus } from './types';

type Row = Record<string, string | number | null>;

const SCHEMA = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS searches (
    id INTEGER PRIMARY KEY,
    query TEXT NOT NULL UNIQUE,
    active INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'idle',
    error TEXT, last_run_at TEXT
  );
  CREATE TABLE IF NOT EXISTS waivers (
    id INTEGER PRIMARY KEY,
    match_key TEXT NOT NULL UNIQUE,
    data TEXT NOT NULL,
    deadline TEXT,
    status TEXT NOT NULL DEFAULT 'tracked',
    first_seen TEXT NOT NULL,
    last_checked TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY,
    waiver_id INTEGER NOT NULL REFERENCES waivers(id),
    kind TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    dedupe_key TEXT NOT NULL UNIQUE
  );
  CREATE TABLE IF NOT EXISTS push_subscriptions (endpoint TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

// Kept on globalThis so dev hot reloads reuse one connection
const store = globalThis as typeof globalThis & { waiverDb?: DatabaseSync };

function db(): DatabaseSync {
  if (!store.waiverDb) {
    const file = process.env.WAIVER_DB_PATH || path.join(process.cwd(), 'data', 'waivers.db');
    if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
    store.waiverDb = new DatabaseSync(file);
    store.waiverDb.exec(SCHEMA);
  }
  return store.waiverDb;
}

const all = (sql: string, ...args: (string | number | null)[]) => db().prepare(sql).all(...args) as Row[];
const get = (sql: string, ...args: (string | number | null)[]) => db().prepare(sql).get(...args) as Row | undefined;
const run = (sql: string, ...args: (string | number | null)[]) => db().prepare(sql).run(...args);
const now = () => new Date().toISOString();

// Searches

function toSearch(row: Row): Search {
  return {
    id: row.id as number,
    query: row.query as string,
    active: row.active === 1,
    status: row.status as Search['status'],
    error: row.error as string | null,
    lastRunAt: row.last_run_at as string | null,
  };
}

export const listSearches = () => all('SELECT * FROM searches ORDER BY id DESC').map(toSearch);

export function getSearch(id: number): Search | undefined {
  const row = get('SELECT * FROM searches WHERE id = ?', id);
  return row && toSearch(row);
}

// Asking the same question again reuses its search
export function findOrCreateSearch(query: string): number {
  run('INSERT OR IGNORE INTO searches (query) VALUES (?)', query);
  return get('SELECT id FROM searches WHERE query = ?', query)!.id as number;
}

export const deleteSearch = (id: number) => run('DELETE FROM searches WHERE id = ?', id);

export const setSearchActive = (id: number, active: boolean) =>
  run('UPDATE searches SET active = ? WHERE id = ?', active ? 1 : 0, id);

// Returns false when the search is already running
export const claimSearch = (id: number) =>
  run("UPDATE searches SET status = 'running', error = NULL WHERE id = ? AND status != 'running'", id).changes === 1;

export const finishSearch = (id: number, error: string | null) =>
  run('UPDATE searches SET status = ?, error = ?, last_run_at = ? WHERE id = ?', error ? 'error' : 'idle', error, now(), id);

export const resetInterruptedSearches = () =>
  run("UPDATE searches SET status = 'error', error = 'The last check was interrupted when the app stopped.' WHERE status = 'running'");

export const listDueSearches = (before: string) =>
  all("SELECT * FROM searches WHERE active = 1 AND status != 'running' AND (last_run_at IS NULL OR last_run_at < ?) ORDER BY id", before).map(toSearch);

// Waivers

function toWaiver(row: Row): Waiver {
  return {
    ...(JSON.parse(row.data as string) as WaiverInput),
    id: row.id as number,
    status: row.status as WaiverStatus,
    firstSeen: row.first_seen as string,
    lastChecked: row.last_checked as string,
  };
}

export const listWaivers = () => all('SELECT * FROM waivers ORDER BY deadline IS NULL, deadline, id').map(toWaiver);

export const setWaiverStatus = (id: number, status: WaiverStatus) =>
  run('UPDATE waivers SET status = ? WHERE id = ?', status, id);

const matchKey = (w: WaiverInput) =>
  [w.institution, w.program, w.level].map((part) => part.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')).join('|');

// `closed` means the deadline found has passed. The waiver is kept for the next round, without an alert.
export function saveWaiver(input: WaiverInput, existingId?: number): { id: number; outcome: 'new' | 'closed' | 'changed' | 'unchanged' } {
  const key = matchKey(input);
  const row = existingId === undefined
    ? get('SELECT * FROM waivers WHERE match_key = ?', key)
    : get('SELECT * FROM waivers WHERE id = ?', existingId);
  if (existingId !== undefined && !row) throw new Error(`No tracked waiver has id ${existingId}`);

  const label = `${input.institution}, ${input.program}`;

  if (!row) {
    const id = Number(run(
      'INSERT INTO waivers (match_key, data, deadline, first_seen, last_checked) VALUES (?, ?, ?, ?, ?)',
      key, JSON.stringify(input), input.deadline, now(), now()
    ).lastInsertRowid);
    if (input.deadline && input.deadline < localToday()) return { id, outcome: 'closed' };
    const when = input.deadline ? `Deadline ${formatDate(input.deadline)}.` : 'No deadline published.';
    addAlert(id, 'new', `New fee waiver: ${label}. ${when}`, `new:${id}`);
    return { id, outcome: 'new' };
  }

  const current = toWaiver(row);
  const next = { ...input };
  // One re-check that misses the date must not erase a deadline that is still ahead
  if (!next.deadline && current.deadline && current.deadline >= localToday()) {
    next.deadline = current.deadline;
    next.deadlineType = current.deadlineType;
    next.deadlineQuote = current.deadlineQuote;
    next.deadlineUrl = current.deadlineUrl;
  }
  // match_key stays as first saved, so renames by the agent can't collide with another row
  run('UPDATE waivers SET data = ?, deadline = ?, last_checked = ? WHERE id = ?', JSON.stringify(next), next.deadline, now(), current.id);

  if (next.deadline === current.deadline) return { id: current.id, outcome: 'unchanged' };
  if (next.deadline && next.deadline < localToday()) return { id: current.id, outcome: 'closed' };
  if (current.status === 'tracked' && next.deadline) {
    const change = current.deadline
      ? `Deadline moved from ${formatDate(current.deadline)} to ${formatDate(next.deadline)}: ${label}.`
      : `Deadline published, ${formatDate(next.deadline)}: ${label}.`;
    addAlert(current.id, 'changed', change, `changed:${current.id}:${current.deadline}:${next.deadline}`);
  }
  return { id: current.id, outcome: 'changed' };
}

// Alerts

// Returns the message when the alert is new, or null if it was already raised
function addAlert(waiverId: number, kind: Alert['kind'], message: string, dedupeKey: string): string | null {
  const { changes } = run(
    'INSERT OR IGNORE INTO alerts (waiver_id, kind, message, created_at, dedupe_key) VALUES (?, ?, ?, ?, ?)',
    waiverId, kind, message, now(), dedupeKey
  );
  return changes === 1 ? message : null;
}

export const REMINDER_DAYS = [0, 1, 3, 7, 14];

// Raises at most one reminder per waiver for each of the REMINDER_DAYS marks
export function raiseDeadlineReminders(today = localToday()): string[] {
  return listWaivers().flatMap((waiver) => {
    if (waiver.status !== 'tracked' || !waiver.deadline) return [];
    const days = daysBetween(today, waiver.deadline);
    const mark = days < 0 ? undefined : REMINDER_DAYS.find((d) => days <= d);
    if (mark === undefined) return [];
    const message = addAlert(
      waiver.id, 'deadline',
      `Deadline ${describeDaysLeft(days)}, ${formatDate(waiver.deadline)}: ${waiver.institution}, ${waiver.program}.`,
      `deadline:${waiver.id}:${waiver.deadline}:${mark}`
    );
    return message ? [message] : [];
  });
}

export const listAlerts = (): Alert[] =>
  all('SELECT * FROM alerts ORDER BY id DESC LIMIT 50').map((row) => ({
    id: row.id as number,
    waiverId: row.waiver_id as number,
    kind: row.kind as Alert['kind'],
    message: row.message as string,
    createdAt: row.created_at as string,
    read: row.read === 1,
  }));

export const countUnreadAlerts = () => get('SELECT COUNT(*) AS n FROM alerts WHERE read = 0')!.n as number;

export const markAlertsRead = () => run('UPDATE alerts SET read = 1 WHERE read = 0');

// Push subscriptions and settings

export const savePushSubscription = (subscription: PushSubscription) =>
  run('INSERT OR REPLACE INTO push_subscriptions (endpoint, data) VALUES (?, ?)', subscription.endpoint, JSON.stringify(subscription));

export const deletePushSubscription = (endpoint: string) =>
  run('DELETE FROM push_subscriptions WHERE endpoint = ?', endpoint);

export const listPushSubscriptions = () =>
  all('SELECT data FROM push_subscriptions').map((row) => JSON.parse(row.data as string) as PushSubscription);

export const getSetting = (key: string) => get('SELECT value FROM settings WHERE key = ?', key)?.value as string | undefined;

export const setSetting = (key: string, value: string) =>
  run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value);
