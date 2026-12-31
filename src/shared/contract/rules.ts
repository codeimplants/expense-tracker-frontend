import {
  checkExpense, compareIds, computeShares, contributionOf, countedExpense, debtsFrom, difference, mergeContributions, MoneyError, pairsFrom, PERCENT_TOTAL, type Contribution, type CountedExpense,
} from '@app/money';
import { uuidv7 } from './ids';
import { todayIn } from './schedule';
import type { DefaultSplit, Expense, Group, SaveExpense, SaveRecurring } from './schemas';

/* Rules that the server enforces and the app uses to work out what will happen before the server answers. */

/** Something in the request is not allowed. The message is meant for the user. */
export class RuleError extends Error {
  constructor(message: string, readonly code = 'invalid') {
    super(message);
    this.name = 'RuleError';
  }
}

/** What a user could see or change, for spotting a repeated request. */
export const fingerprint = (e: Expense | SaveExpense) => JSON.stringify([
  e.kind, e.description, e.categoryId, String(e.amountMinor), e.currency, e.rate, e.splitType, e.occurredOn, e.notes,
  [...e.payers].sort((a, b) => compareIds(a.memberId, b.memberId)).map((p) => [p.memberId, String(p.amountMinor)]),
  [...e.shares].sort((a, b) => compareIds(a.memberId, b.memberId)).map((p) => [p.memberId, String(p.inputValue), String(p.amountMinor), p.locked]),
  e.items.map((i) => [i.name, i.kind, String(i.amountMinor), i.members.map((m) => [m.memberId, String(m.weight)]).sort()]),
  e.parts.map((p) => [p.kind, String(p.amountMinor), p.mode]), e.entryMode,
]);

/** Works the shares out again with the shared engine and refuses anything that does not match. */
export function verifyMoney(input: SaveExpense, groupCurrency: string): CountedExpense {
  if (input.amountMinor <= 0n) throw new RuleError('Enter an amount above zero.', 'bad_amount');
  if (new Set(input.payers.map((p) => p.memberId)).size !== input.payers.length) throw new RuleError('The same person is listed twice as a payer.');
  if (input.payers.some((p) => p.amountMinor < 0n)) throw new RuleError('An amount paid cannot be negative.');
  if (input.kind === 'transfer' && (input.payers.length !== 1 || input.shares.length !== 1 || input.payers[0]!.memberId === input.shares[0]!.memberId)) {
    throw new RuleError('A payment goes from one person to one other person.');
  }
  if (input.currency === groupCurrency && input.rate !== null) throw new RuleError('This expense is already in the group’s currency, so it has no rate.', 'bad_rate');
  const shares = computeShares({
    totalMinor: input.amountMinor, splitType: input.splitType, seed: input.id,
    people: input.shares.map((s) => ({ memberId: s.memberId, inputValue: s.inputValue })), items: input.items, parts: input.parts,
  });
  if (shares.size !== input.shares.length || input.shares.some((s) => shares.get(s.memberId) !== s.amountMinor)) {
    throw new MoneyError('shares_mismatch', 'The shares do not match the way this expense is split.');
  }
  checkExpense(input);
  if (input.kind === 'transfer' && input.parts.length) throw new RuleError('A payment has no tip or tax.');
  return countedExpense(input, groupCurrency);
}

/**
 * People already on the expense may stay after they leave the group. Nobody else outside it can be added, except to a
 * payment: somebody who was removed can still owe money, or be owed.
 */
export function checkPeople(input: SaveExpense, members: ReadonlyMap<string, { name: string; active: boolean }>, before: Expense | null): void {
  const already = new Set(before ? [...before.payers, ...before.shares].map((l) => l.memberId) : []);
  const mentioned = new Set([...input.payers, ...input.shares, ...input.items.flatMap((i) => i.members)].map((l) => l.memberId));
  for (const id of mentioned) {
    const m = members.get(id);
    if (!m) throw new RuleError('Someone in this expense is not in the group.', 'not_a_member');
    if (!m.active && input.kind !== 'transfer' && !already.has(id)) throw new RuleError(`${m.name} is no longer in the group.`, 'inactive_member');
  }
}

export function checkDefaultSplit(split: DefaultSplit | null, memberIds: ReadonlySet<string>): void {
  if (!split) return;
  if (split.people.some((p) => !memberIds.has(p.memberId) || p.inputValue < 0n)) throw new RuleError('The default split includes someone who is not in the group.');
  const total = split.people.reduce((s, p) => s + p.inputValue, 0n);
  if (split.splitType === 'percent' && total !== PERCENT_TOTAL) throw new RuleError('The percentages must add up to exactly 100.');
  if (total === 0n) throw new RuleError('At least one share must be more than zero.');
}

export type Template = SaveRecurring['template'];
/** The leftover paise move with each expense's ID, so shares are worked out afresh every time. */
export function expenseFromTemplate(t: Template, groupId: string, occurredOn: string, id = uuidv7()): SaveExpense {
  const shares = computeShares({
    totalMinor: t.amountMinor, splitType: t.splitType, seed: id,
    people: t.shares.map((s) => ({ memberId: s.memberId, inputValue: s.inputValue })), items: t.items, parts: t.parts,
  });
  return {
    ...t, id, groupId, occurredOn, baseVersion: null, batchId: null, importKey: null,
    shares: t.shares.map((s) => ({ ...s, amountMinor: shares.get(s.memberId) ?? 0n })),
    items: t.items.map((i) => ({ ...i, id: uuidv7() })),
  };
}
export function checkTemplate(t: Template, groupId: string, groupCurrency: string): void {
  if (t.kind === 'transfer') throw new RuleError('Payments cannot repeat.');
  verifyMoney(expenseFromTemplate(t, groupId, '2000-01-01'), groupCurrency);
}

/** The parts of a group that its history shows. */
export const groupSnapshot = (g: Group) => ({
  name: g.name, type: g.type, currency: g.currency, color: g.color, simplifyDebts: g.simplifyDebts, defaultSplit: g.defaultSplit,
});

/** Future-dated entries wait for their date. The group's own time zone decides, so everyone sees the same balances. */
export const isCounted = (occurredOn: string, timezone: string, now = new Date()): boolean => occurredOn <= todayIn(timezone, now);

const NONE: Contribution = { balances: [], pairs: [] };
const added = (e: Expense | null, currency: string) => (e && e.counted && !e.deletedAt ? contributionOf(countedExpense(e, currency)) : NONE);
/** The group's balances and debts after one expense changes, without needing any other expense. */
export function applyChange(group: Group, before: Expense | null, after: Expense | null): Group {
  const change = difference(added(before, group.currency), added(after, group.currency));
  if (!change.balances.length && !change.pairs.length) return group;
  const totals = mergeContributions([{ c: { balances: group.balances, pairs: group.simplifyDebts ? [] : pairsFrom(group.debts) }, sign: 1n }, { c: change, sign: 1n }]);
  const last = after && !after.deletedAt && after.occurredOn > (group.lastExpenseOn ?? '') ? after.occurredOn : group.lastExpenseOn;
  return { ...group, balances: totals.balances, debts: debtsFrom(totals, group.simplifyDebts), lastExpenseOn: last };
}
