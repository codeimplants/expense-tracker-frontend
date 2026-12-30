import { compareIds } from './allocate';
import { countedExpense, expenseNets, simplifyDebts, type CountedExpense, type CurrencyDebt, type LedgerExpense } from './ledger';

/**
 * What one expense adds to a group's running totals. The server stores the totals and only ever adds the
 * difference between an expense before and after a change, so its cost does not grow with the group's history.
 * The app uses the same code to show changes that have not reached the server yet.
 */
export interface MemberAmount {
  memberId: string;
  currency: string;
  amountMinor: bigint;
}
/** `lowId` sorts before `highId`. Above zero: low owes high. */
export interface PairAmount {
  currency: string;
  lowId: string;
  highId: string;
  lowOwes: bigint;
}
export interface Contribution {
  balances: MemberAmount[];
  pairs: PairAmount[];
}
type Entry = LedgerExpense & { counted: boolean; deletedAt: unknown };

const NOTHING: Contribution = { balances: [], pairs: [] };
export function contributionOf(e: CountedExpense): Contribution {
  const nets = expenseNets(e);
  return {
    balances: [...nets].filter(([, v]) => v !== 0n).map(([memberId, amountMinor]) => ({ memberId, currency: e.currency, amountMinor })),
    pairs: simplifyDebts(nets).map((d) => (compareIds(d.from, d.to) < 0
      ? { currency: e.currency, lowId: d.from, highId: d.to, lowOwes: d.amountMinor }
      : { currency: e.currency, lowId: d.to, highId: d.from, lowOwes: -d.amountMinor })),
  };
}
/** Deleted expenses, and ones dated in the future, add nothing. */
export const contributionIfCounted = (e: Entry | null, groupCurrency: string): Contribution =>
  (e && e.counted && !e.deletedAt ? contributionOf(countedExpense(e, groupCurrency)) : NOTHING);

/** Adds contributions up. Entries that come to zero are left out. */
export function mergeContributions(list: readonly { c: Contribution; sign: 1n | -1n }[]): Contribution {
  const balances = new Map<string, MemberAmount>();
  const pairs = new Map<string, PairAmount>();
  for (const { c, sign } of list) {
    for (const b of c.balances) {
      const key = `${b.currency}|${b.memberId}`;
      const old = balances.get(key);
      balances.set(key, { ...b, amountMinor: (old?.amountMinor ?? 0n) + sign * b.amountMinor });
    }
    for (const p of c.pairs) {
      const key = `${p.currency}|${p.lowId}|${p.highId}`;
      const old = pairs.get(key);
      pairs.set(key, { ...p, lowOwes: (old?.lowOwes ?? 0n) + sign * p.lowOwes });
    }
  }
  return { balances: [...balances.values()].filter((b) => b.amountMinor !== 0n), pairs: [...pairs.values()].filter((p) => p.lowOwes !== 0n) };
}
export const difference = (before: Contribution, after: Contribution): Contribution =>
  mergeContributions([{ c: before, sign: -1n }, { c: after, sign: 1n }]);

const order = (x: CurrencyDebt, y: CurrencyDebt) => compareIds(x.currency, y.currency) || compareIds(x.from, y.from) || compareIds(x.to, y.to);
/** Who owes whom, from running totals. */
export function debtsFrom(totals: Contribution, simplify: boolean): CurrencyDebt[] {
  if (!simplify) {
    return totals.pairs.filter((p) => p.lowOwes !== 0n).map((p) => (p.lowOwes > 0n
      ? { currency: p.currency, from: p.lowId, to: p.highId, amountMinor: p.lowOwes }
      : { currency: p.currency, from: p.highId, to: p.lowId, amountMinor: -p.lowOwes })).sort(order);
  }
  const byCurrency = new Map<string, Map<string, bigint>>();
  for (const b of totals.balances) {
    const m = byCurrency.get(b.currency) ?? new Map<string, bigint>();
    byCurrency.set(b.currency, m.set(b.memberId, b.amountMinor));
  }
  return [...byCurrency].sort(([a], [b]) => compareIds(a, b)).flatMap(([currency, b]) => simplifyDebts(b).map((d) => ({ ...d, currency })));
}
/** The other way round, for unsimplified debts the server has already worked out. */
export const pairsFrom = (debts: readonly CurrencyDebt[]): PairAmount[] => debts.map((d) => (compareIds(d.from, d.to) < 0
  ? { currency: d.currency, lowId: d.from, highId: d.to, lowOwes: d.amountMinor }
  : { currency: d.currency, lowId: d.to, highId: d.from, lowOwes: -d.amountMinor }));

/** The person who owes most should pay next. Null when everyone is even in that currency. */
export function paysNext(balances: readonly MemberAmount[], currency: string): MemberAmount | null {
  let lowest: MemberAmount | null = null;
  for (const b of balances) {
    if (b.currency !== currency || b.amountMinor >= 0n) continue;
    if (!lowest || b.amountMinor < lowest.amountMinor || (b.amountMinor === lowest.amountMinor && compareIds(b.memberId, lowest.memberId) < 0)) lowest = b;
  }
  return lowest;
}
