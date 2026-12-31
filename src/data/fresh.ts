import type { ExpensePageWire, GroupWire } from '@app/contract';
import type { Query, QueryClient } from '@tanstack/react-query';
import { Store } from './store';

/** Whether the server tells this app at once when something changes. */
export const live = new Store(false);

const [SHORT, LONG, HALF_DAY] = [15_000, 5 * 60_000, 12 * 3600_000];
/** What a message about a change covers: see `refreshGroup`. Nothing announces changes to the rest, so that is asked for more often. */
const ANNOUNCED = new Set(['overview', 'activity', 'notifications', 'spending', 'my-requests', 'expenses', 'expense', 'comments', 'totals', 'notes', 'recurring', 'join-requests', 'explain', 'deleted-groups', 'khatas', 'khata-entries', 'deleted-khatas']);
type Any = Pick<Query, 'queryKey' | 'state'>;
export const staleTime = (q: Pick<Query, 'queryKey'>): number => (live.get() && ANNOUNCED.has(String(q.queryKey[0])) ? LONG : SHORT);

type Pages = { pages: ExpensePageWire[]; pageParams: unknown[] };
/** `same`: nothing happened in the group since the list was loaded. `later`: the list knows more than the overview. */
export function compare(list: ExpensePageWire | undefined, group: Pick<GroupWire, 'changedAt'>): 'same' | 'old' | 'later' {
  // A server from before this has no marks, so then nothing is known.
  if (!list || list.changedAt === undefined || group.changedAt === undefined) return 'old';
  if (list.changedAt === group.changedAt) return 'same';
  return Number(list.changedAt) > Number(group.changedAt) ? 'later' : 'old';
}
/** Everything but the lists of expenses, which the overview speaks for. */
export const notExpenses = { predicate: (q: Any) => q.queryKey[0] !== 'expenses' };

/**
 * The overview says when each group last changed. A list of expenses is only asked for again when that is later than
 * what it was loaded with, so opening the app does not load the lists of groups in which nothing happened.
 */
export function followOverview(client: QueryClient): () => void {
  const check = (q: Any, groups: readonly GroupWire[]) => {
    const g = groups.find((x) => x.id === q.queryKey[1]);
    const data = q.state.data as Pages | undefined;
    if (!g || !data || q.state.fetchStatus === 'fetching' || q.state.isInvalidated) return;
    // A date that arrives changes a list without anybody doing anything.
    if (compare(data.pages[0], g) !== 'old' && Date.now() - q.state.dataUpdatedAt < HALF_DAY) return;
    void client.invalidateQueries({ queryKey: q.queryKey, exact: true });
  };
  return client.getQueryCache().subscribe((e) => {
    if (e.type !== 'updated' || e.action.type !== 'success' || e.action.manual) return;
    const kind = e.query.queryKey[0];
    if (kind !== 'overview' && kind !== 'expenses') return;
    // After the result has reached everybody else.
    queueMicrotask(() => {
      const groups = client.getQueryData<{ groups: GroupWire[] }>(['overview'])?.groups ?? [];
      if (kind === 'overview') client.getQueryCache().findAll({ queryKey: ['expenses'] }).forEach((q) => check(q, groups));
      else if ((e.query.state.data as Pages | undefined)?.pages[0]?.changedAt !== undefined) check(e.query, groups);
    });
  });
}
/** Nobody is looking at the older pages of a closed list, and each of them would be a request of its own. */
export function trimLists(client: QueryClient, groupId: string): void {
  for (const q of client.getQueryCache().findAll({ queryKey: ['expenses', groupId], type: 'inactive' })) {
    const data = q.state.data as Pages | undefined;
    if (data && data.pages.length > 1) client.setQueryData(q.queryKey, { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) }, { updatedAt: q.state.dataUpdatedAt });
  }
}
