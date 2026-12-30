import type { Expense, SearchFilter } from '@app/contract';
import { tryParseAmount } from '@app/money';

/** The same filters as the server, for expenses already on this device. */
export function searchLocal(expenses: readonly Expense[], q: string, f: SearchFilter): Expense[] {
  const text = q.trim().toLowerCase();
  const people = f.memberIds ? new Set(f.memberIds.split(',')) : null;
  return expenses.filter((e) => {
    const limit = (v: string | undefined) => (v ? tryParseAmount(v, e.currency) : null);
    const [min, max] = [limit(f.min), limit(f.max)];
    return (!text || e.description.toLowerCase().includes(text) || (e.notes ?? '').toLowerCase().includes(text)) &&
      (!f.groupId || e.groupId === f.groupId) && (!f.categoryId || e.categoryId === f.categoryId) &&
      (!f.from || e.occurredOn >= f.from) && (!f.to || e.occurredOn <= f.to) &&
      (min === null || e.amountMinor >= min) && (max === null || e.amountMinor <= max) &&
      (!people || [...e.payers, ...e.shares].some((l) => people.has(l.memberId)));
  }).sort((a, b) => (a.occurredOn < b.occurredOn ? 1 : -1));
}
