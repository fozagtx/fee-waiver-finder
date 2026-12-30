export const LEVELS = ['undergraduate', 'graduate', 'both'] as const;
export type Level = (typeof LEVELS)[number];

export const WAIVER_STATUSES = ['tracked', 'applied', 'hidden'] as const;
export type WaiverStatus = (typeof WAIVER_STATUSES)[number];

export interface KeyDate {
  label: string;
  date: string; // YYYY-MM-DD
}

export interface WaiverInput {
  institution: string;
  program: string;
  level: Level;
  country: string;
  fee: string | null;
  eligibility: string;
  howToApply: string;
  deadline: string | null; // YYYY-MM-DD
  deadlineType: 'waiver' | 'application' | null;
  deadlineQuote: string | null;
  deadlineUrl: string | null; // set when the deadline is on a different page from the waiver
  keyDates: KeyDate[];
  waiverQuote: string;
  sourceUrl: string;
}

export interface Waiver extends WaiverInput {
  id: number;
  status: WaiverStatus;
  firstSeen: string;
  lastChecked: string;
}

export interface Search {
  id: number;
  query: string;
  active: boolean;
  status: 'idle' | 'running' | 'error';
  error: string | null;
  lastRunAt: string | null;
}

export interface Alert {
  id: number;
  waiverId: number;
  kind: 'new' | 'changed' | 'deadline';
  message: string;
  createdAt: string;
  read: boolean;
}
