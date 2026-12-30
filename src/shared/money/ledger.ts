import { allocate, compareIds, convertMinor, type Shares } from './allocate';
import { MoneyError } from './currency';

export type ExpenseKind = 'expense' | 'income' | 'transfer';
export interface LedgerLine {
  memberId: string;
  amountMinor: bigint;
}
export interface LedgerExpense {
  id: string;
  kind: ExpenseKind;
  amountMinor: bigint;
  currency: string;
  rate: string | null;
  payers: readonly LedgerLine[];
  shares: readonly LedgerLine[];
}
/** An expense in the currency it counts in: the group's when it has a rate, otherwise its own. */
export interface CountedExpense {
  id: string;
  kind: ExpenseKind;
  currency: string;
  amountMinor: bigint;
  payers: Shares;
  shares: Shares;
}
export interface Debt {
  from: string;
  to: string;
  amountMinor: bigint;
}
export interface CurrencyDebt extends Debt {
  currency: string;
}
export type BalancesByCurrency = Map<string, Map<string, bigint>>;

const total = (m: Iterable<bigint>) => {
  let s = 0n;
  for (const v of m) s += v;
  return s;
};
const toMap = (lines: readonly LedgerLine[]): Shares => new Map(lines.map((l) => [l.memberId, l.amountMinor]));

export function checkExpense(e: Pick<LedgerExpense, 'amountMinor' | 'payers' | 'shares'>): void {
  const paid = total(e.payers.map((p) => p.amountMinor));
  if (paid !== e.amountMinor) {
    throw new MoneyError('payers_mismatch', 'The amounts paid must add up to the total.', e.amountMinor - paid);
  }
  const shared = total(e.shares.map((p) => p.amountMinor));
  if (shared !== e.amountMinor) {
    throw new MoneyError('shares_mismatch', 'The shares must add up to the total.', e.amountMinor - shared);
  }
}

export function countedExpense(e: LedgerExpense, groupCurrency: string): CountedExpense {
  if (e.rate === null || e.currency === groupCurrency) {
    return { id: e.id, kind: e.kind, currency: e.currency, amountMinor: e.amountMinor, payers: toMap(e.payers), shares: toMap(e.shares) };
  }
  const amountMinor = convertMinor(e.amountMinor, e.currency, groupCurrency, e.rate);
  const convert = (lines: readonly LedgerLine[]) =>
    allocate(amountMinor, lines.map((l) => ({ id: l.memberId, weight: l.amountMinor })), e.id);
  return { id: e.id, kind: e.kind, currency: groupCurrency, amountMinor, payers: convert(e.payers), shares: convert(e.shares) };
}

/** Effect of one expense on each member: positive means others owe them. */
export function expenseNets(e: CountedExpense): Map<string, bigint> {
  const nets = new Map<string, bigint>();
  const sign = e.kind === 'income' ? -1n : 1n;
  for (const [id, v] of e.payers) nets.set(id, (nets.get(id) ?? 0n) + sign * v);
  for (const [id, v] of e.shares) nets.set(id, (nets.get(id) ?? 0n) - sign * v);
  return nets;
}

export function balancesOf(expenses: readonly CountedExpense[]): BalancesByCurrency {
  const result: BalancesByCurrency = new Map();
  for (const e of expenses) {
    const byMember = result.get(e.currency) ?? new Map<string, bigint>();
    result.set(e.currency, byMember);
    for (const [id, v] of expenseNets(e)) byMember.set(id, (byMember.get(id) ?? 0n) + v);
  }
  for (const [currency, byMember] of result) {
    const off = total(byMember.values());
    if (off !== 0n) throw new MoneyError('unbalanced', `The ${currency} balances do not add up to zero.`, off);
  }
  return result;
}

/** Repeatedly matches the largest debtor with the largest creditor. Not always the fewest payments. */
export function simplifyDebts(balances: ReadonlyMap<string, bigint>): Debt[] {
  const left = new Map([...balances].filter(([, v]) => v !== 0n));
  const debts: Debt[] = [];
  while (left.size > 0) {
    let debtor: [string, bigint] | undefined;
    let creditor: [string, bigint] | undefined;
    for (const row of left) {
      const [id, v] = row;
      if (v < 0n && (!debtor || v < debtor[1] || (v === debtor[1] && compareIds(id, debtor[0]) < 0))) debtor = row;
      if (v > 0n && (!creditor || v > creditor[1] || (v === creditor[1] && compareIds(id, creditor[0]) < 0))) creditor = row;
    }
    if (!debtor || !creditor) throw new MoneyError('unbalanced', 'The balances do not add up to zero.');
    const amountMinor = -debtor[1] < creditor[1] ? -debtor[1] : creditor[1];
    debts.push({ from: debtor[0], to: creditor[0], amountMinor });
    for (const [id, change] of [[debtor[0], amountMinor], [creditor[0], -amountMinor]] as const) {
      const next = left.get(id)! + change;
      if (next === 0n) left.delete(id);
      else left.set(id, next);
    }
  }
  return debts;
}

/** Who owes whom without simplifying: debts inside each expense, then netted for each pair. */
export function pairDebts(expenses: readonly CountedExpense[]): CurrencyDebt[] {
  const pairs = new Map<string, { currency: string; low: string; high: string; lowOwes: bigint }>();
  for (const e of expenses) {
    for (const d of simplifyDebts(expenseNets(e))) {
      const [low, high] = compareIds(d.from, d.to) < 0 ? [d.from, d.to] : [d.to, d.from];
      const key = `${e.currency}|${low}|${high}`;
      const pair = pairs.get(key) ?? { currency: e.currency, low, high, lowOwes: 0n };
      pair.lowOwes += d.from === low ? d.amountMinor : -d.amountMinor;
      pairs.set(key, pair);
    }
  }
  return [...pairs.values()]
    .filter((p) => p.lowOwes !== 0n)
    .map((p) =>
      p.lowOwes > 0n
        ? { currency: p.currency, from: p.low, to: p.high, amountMinor: p.lowOwes }
        : { currency: p.currency, from: p.high, to: p.low, amountMinor: -p.lowOwes },
    )
    .sort((x, y) => compareIds(x.currency, y.currency) || compareIds(x.from, y.from) || compareIds(x.to, y.to));
}

export interface GroupLedger {
  counted: CountedExpense[];
  balances: BalancesByCurrency;
  debts: CurrencyDebt[];
}

/** The one place both the server and the app work out a group. */
export function computeLedger(expenses: readonly LedgerExpense[], groupCurrency: string, simplify: boolean): GroupLedger {
  const counted = expenses.map((e) => countedExpense(e, groupCurrency));
  const balances = balancesOf(counted);
  const debts = simplify
    ? [...balances].flatMap(([currency, b]) => simplifyDebts(b).map((d) => ({ ...d, currency })))
    : pairDebts(counted);
  return { counted, balances, debts };
}

export interface BalanceLine {
  expenseId: string;
  paid: bigint;
  share: bigint;
  effect: bigint;
  runningTotal: bigint;
}

/** Every expense behind one member's balance in one currency. */
export function explainBalance(counted: readonly CountedExpense[], memberId: string, currency: string): BalanceLine[] {
  let runningTotal = 0n;
  return counted.flatMap((e) => {
    if (e.currency !== currency) return [];
    const paid = e.payers.get(memberId) ?? 0n;
    const share = e.shares.get(memberId) ?? 0n;
    if (paid === 0n && share === 0n) return [];
    const effect = expenseNets(e).get(memberId) ?? 0n;
    runningTotal += effect;
    return [{ expenseId: e.id, paid, share, effect, runningTotal }];
  });
}

/** Every expense behind what `from` owes `to` when debts are not simplified. Negative lines reduce the debt. */
export function explainPair(
  counted: readonly CountedExpense[], from: string, to: string, currency: string,
): { expenseId: string; amountMinor: bigint; runningTotal: bigint }[] {
  let runningTotal = 0n;
  return counted.flatMap((e) => {
    if (e.currency !== currency) return [];
    let amountMinor = 0n;
    for (const d of simplifyDebts(expenseNets(e))) {
      if (d.from === from && d.to === to) amountMinor += d.amountMinor;
      if (d.from === to && d.to === from) amountMinor -= d.amountMinor;
    }
    if (amountMinor === 0n) return [];
    runningTotal += amountMinor;
    return [{ expenseId: e.id, amountMinor, runningTotal }];
  });
}
