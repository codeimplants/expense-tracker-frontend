import type { Frequency } from './schemas';

export interface Schedule {
  frequency: Frequency;
  /** Every 1, 2, 3... days, weeks, months or years. */
  interval: number;
  startOn: string;
  untilOn: string | null;
  maxCount: number | null;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Date number `n` (0 is the start), or null once the schedule has ended. The 31st falls back to the last day of a short month, then returns to the 31st. */
export function occurrence(s: Schedule, n: number): string | null {
  if (s.maxCount !== null && n >= s.maxCount) return null;
  const [y = 0, m = 0, d = 0] = s.startOn.split('-').map(Number);
  const step = n * s.interval;
  let date: string;
  if (s.frequency === 'daily' || s.frequency === 'weekly') {
    date = new Date(Date.UTC(y, m - 1, d + step * (s.frequency === 'weekly' ? 7 : 1))).toISOString().slice(0, 10);
  } else {
    const index = y * 12 + (m - 1) + step * (s.frequency === 'monthly' ? 1 : 12);
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;
    date = `${pad(year, 4)}-${pad(month)}-${pad(Math.min(d, daysIn(year, month)))}`;
  }
  return s.untilOn !== null && date > s.untilOn ? null : date;
}

/** The first date after `after`, or null once the schedule has ended. */
export function nextOccurrence(s: Schedule, after: string): string | null {
  for (let n = 0; ; n++) {
    const date = occurrence(s, n);
    if (date === null || date > after) return date;
  }
}

/** The same day a month later. The 31st falls back to the last day of a short month, then returns to the 31st. */
export function monthLater(date: string, day: number): string {
  const [y = 0, m = 0] = date.split('-').map(Number);
  const [year, month] = m === 12 ? [y + 1, 1] : [y, m + 1];
  return `${pad(year, 4)}-${pad(month)}-${pad(Math.min(day, daysIn(year, month)))}`;
}

/** Today's date where the user lives. */
export function todayIn(timezone: string, now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
export const addDays = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);

export function isTimezone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
