import type { Spending, Totals } from '@app/contract';

export type Range = '1' | '3' | '6' | '12' | 'all';
type Sum = Spending[number];

const pad = (n: number) => String(n).padStart(2, '0');
/** The month `by` months later, or earlier when it is below zero. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const at = y * 12 + m - 1 + by;
  return `${Math.floor(at / 12)}-${pad((at % 12) + 1)}`;
}
export const daysIn = (month: string): number => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
export const dayOf = (month: string, n: number): string => `${month}-${pad(n)}`;
/** 1 is Monday. */
export const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
const add = <K,>(map: Map<K, bigint>, key: K, v: bigint) => map.set(key, (map.get(key) ?? 0n) + v);
const sum = (list: Iterable<bigint>) => [...list].reduce((n, v) => n + v, 0n);
/** What was spent up to and including each day of a month. */
export function running(byDay: ReadonlyMap<string, bigint>, month: string, days: number, upTo = days): (bigint | null)[] {
  let n = 0n;
  return Array.from({ length: days }, (_, i) => (i >= upTo ? null : (n += byDay.get(dayOf(month, i + 1)) ?? 0n)));
}
/** Everything the page shows for the chosen months, from everything the server sent. */
export function spendingIn(all: Sum, range: Range, today: string) {
  const now = today.slice(0, 7);
  const months = range === 'all' ? fillMonths(all.days.map((d) => d.day.slice(0, 7))) : Array.from({ length: Number(range) }, (_, i) => shiftMonth(now, i - Number(range) + 1));
  const inside = new Set(months);
  const days = all.days.filter((d) => inside.has(d.day.slice(0, 7)));
  const byDay = new Map(all.days.map((d) => [d.day, d.mineMinor]));
  const [byMonth, byWeekday, byCategory, byGroup] = [new Map<string, bigint>(), new Map<number, bigint>(), new Map<string | null, bigint>(), new Map<string, bigint>()];
  for (const d of days) { add(byMonth, d.day.slice(0, 7), d.mineMinor); add(byWeekday, weekdayOf(d.day), d.mineMinor); }
  for (const x of all.categories) if (inside.has(x.month)) add(byCategory, x.categoryId, x.mineMinor);
  for (const x of all.groups) if (inside.has(x.month)) add(byGroup, x.groupId, x.mineMinor);
  const mine = sum(days.map((d) => d.mineMinor));
  // Counted from the first expense, so somebody new does not get an average over months before they started.
  const start = dayOf(months[0] ?? now, 1);
  const first = all.days.find((d) => d.day >= start)?.day ?? today;
  const length = Math.max(1, Math.round((Date.parse(today) - Date.parse(range === '1' || (all.days[0]?.day ?? today) < first ? start : first)) / 86_400_000) + 1);
  const before = shiftMonth(now, -1);
  const upTo = Math.min(Number(today.slice(8)), daysIn(before));
  return {
    months, byDay, byMonth, byWeekday, byCategory, byGroup, mine,
    paid: sum(days.map((d) => d.paidMinor)), count: days.reduce((n, d) => n + d.count, 0), perDay: mine > 0n ? mine / BigInt(length) : 0n,
    /** Last month up to the same day, so an unfinished month is compared fairly. */
    lastMonth: running(byDay, before, upTo).at(-1) ?? 0n,
  };
}
/** Categories from most to least over everything known, so each keeps its colour whatever is being shown. */
export function ranked(list: Iterable<readonly [string | null, bigint]>): (string | null)[] {
  const all = new Map<string | null, bigint>();
  for (const [k, v] of list) add(all, k, v);
  return [...all].filter(([, v]) => v > 0n).sort(([a, x], [b, y]) => (x === y ? String(a).localeCompare(String(b)) : x > y ? -1 : 1)).map(([k]) => k);
}
/** More empty months in a row than this are left out. An imported trip from years ago would be lost behind them. */
const EMPTY = 2;
/** The months to draw: every one with something in it, and short gaps between them, so those are visible. */
export function fillMonths(known: Iterable<string>): string[] {
  const out: string[] = [];
  for (const m of [...new Set(known)].sort()) {
    const last = out.at(-1);
    const gap: string[] = [];
    for (let x = last ? shiftMonth(last, 1) : m; x < m && gap.length <= EMPTY; x = shiftMonth(x, 1)) gap.push(x);
    if (gap.length <= EMPTY) out.push(...gap);
    out.push(m);
  }
  return out;
}
/** Whether months were left out between the first and the last. */
export const hasJumps = (months: readonly string[]): boolean => months.some((m, i) => i > 0 && shiftMonth(months[i - 1]!, 1) !== m);
export const inYears = (months: readonly string[]): boolean => months.length > 0 && months[0]!.slice(0, 4) !== months.at(-1)!.slice(0, 4);
export function everyMonth(months: Totals[number]['months']) {
  const known = new Map(months.map((m) => [m.month, m]));
  return fillMonths(known.keys()).map((m) => known.get(m) ?? { month: m, groupMinor: 0n, mineMinor: 0n });
}
