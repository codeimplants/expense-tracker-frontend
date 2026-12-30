import type { Spending, Totals } from '@app/contract';

export type Range = '1' | '3' | '6' | '12';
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
/** Everything the page shows for the chosen months, from what the server sent for the whole year. */
export function spendingIn(all: Sum, range: Range, today: string) {
  const now = today.slice(0, 7);
  const months = Array.from({ length: Number(range) }, (_, i) => shiftMonth(now, i - Number(range) + 1));
  const inside = new Set(months);
  const days = all.days.filter((d) => inside.has(d.day.slice(0, 7)));
  const byDay = new Map(all.days.map((d) => [d.day, d.mineMinor]));
  const [byMonth, byWeekday, byCategory, byGroup] = [new Map<string, bigint>(), new Map<number, bigint>(), new Map<string | null, bigint>(), new Map<string, bigint>()];
  for (const d of days) { add(byMonth, d.day.slice(0, 7), d.mineMinor); add(byWeekday, weekdayOf(d.day), d.mineMinor); }
  for (const x of all.categories) if (inside.has(x.month)) add(byCategory, x.categoryId, x.mineMinor);
  for (const x of all.groups) if (inside.has(x.month)) add(byGroup, x.groupId, x.mineMinor);
  const mine = sum(days.map((d) => d.mineMinor));
  // Counted from the first expense, so somebody new does not get an average over months before they started.
  const first = all.days.find((d) => d.day >= dayOf(months[0]!, 1))?.day ?? today;
  const length = Math.max(1, Math.round((Date.parse(today) - Date.parse(range === '1' || (all.days[0]?.day ?? today) < first ? dayOf(months[0]!, 1) : first)) / 86_400_000) + 1);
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
/** Months with nothing spent still get a column, so gaps are visible. */
export function everyMonth(months: Totals[number]['months']) {
  const sorted = [...months].sort((a, b) => (a.month < b.month ? -1 : 1));
  const [first, last] = [sorted[0]?.month, sorted.at(-1)?.month];
  if (!first || !last) return [];
  const known = new Map(sorted.map((m) => [m.month, m]));
  const out: Totals[number]['months'] = [];
  for (let m = first; m <= last && out.length < 240; m = shiftMonth(m, 1)) out.push(known.get(m) ?? { month: m, groupMinor: 0n, mineMinor: 0n });
  return out;
}
