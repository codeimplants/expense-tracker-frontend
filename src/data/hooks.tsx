import {
  addCustomCategories, zActivityPage, zComment, zConvertPreview, zExpense, zExplain, zFriend, zGroup, zInvite, zInvitePreview, zJoinPreview, zJoinRequest, zLiveSplit, zNote, zNotificationPage, zRecurring, zSaveRecurring, zSearchPage, zSpending, zTotals,
  type Activity, type Expense, type ExpensePageWire, type ExpenseWire, type Explain, type Friend, type Group, type GroupType, type GroupWire, type LiveSplit, type Member, type SearchFilter, type Synced, type SyncState,
} from '@app/contract';
import { countedExpense, type CurrencyDebt } from '@app/money';
import { useInfiniteQuery, useQuery, type UseInfiniteQueryResult, type UseQueryResult } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadedExpenses, queryClient, queue } from './client';
import { useOnScreen } from '@/nav/on-screen';
import { live as listening, staleTime } from './fresh';
import { connected, isOffline, online, request } from './http';
import { overlay, synced, withQueued, type OverviewWire } from './overlay';
import { addUp, mainFirst, myBalances, peopleFrom, type CurrencyAmount, type Person } from './people';
import { lateChanges, QUIET } from './late';
import { applyListOps, applyOps, isQuiet, isUnsent, withReceipts, type ListKind } from './ops';
import type { QueuedChange } from './queue';
import { searchLocal } from './search';
import { useSession } from './session';
import { useStore } from './store';

/** What every screen needs to show loading, error, offline and empty states. */
export interface Loaded<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
  refreshing: boolean;
  refetch: () => void;
}
export interface LoadedList<T> extends Loaded<T[]> {
  /** Null when there is nothing older, or it is already loading. */
  loadMore: (() => void) | null;
  loadingMore: boolean;
}
const loaded = <T,>(q: UseQueryResult<unknown>, data: T | undefined): Loaded<T> => ({
  data, loading: q.isPending, error: data === undefined ? q.error : null, refreshing: q.isFetching && !q.isPending, refetch: () => void q.refetch(),
});
const loadedList = <T,>(q: UseInfiniteQueryResult<unknown>, data: T[] | undefined): LoadedList<T> => ({
  data, loading: q.isPending, error: data === undefined ? q.error : null, refreshing: q.isRefetching && !q.isFetchingNextPage, refetch: () => void q.refetch(),
  loadMore: q.hasNextPage && !q.isFetchingNextPage ? () => void q.fetchNextPage() : null, loadingMore: q.isFetchingNextPage,
});
const useGet = <T,>(key: readonly unknown[], path: string, decode: (d: unknown) => T, opts: { enabled?: boolean; refetchInterval?: number } = {}): Loaded<T> => {
  const q = useQuery({ queryKey: key, queryFn: () => request('GET', path), select: decode, subscribed: useOnScreen(), ...opts });
  return loaded(q, q.data);
};
const query = (o: Record<string, string | null | undefined>): string => {
  const text = Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&');
  return text ? `?${text}` : '';
};

/** False once the connection has been gone for a few seconds, so a short gap goes unnoticed. */
export const useOnline = (): boolean => useStore(connected);
const useQueue = (): readonly QueuedChange[] => useStore(queue.items);
/** What waits on this device, without the small things nobody needs to hear about. */
export function useWaiting(): readonly QueuedChange[] {
  const all = useQueue();
  return useMemo(() => all.filter((c) => !isQuiet(c)), [all]);
}
export function useLateChanges(): readonly QueuedChange[] {
  const all = useWaiting();
  const isOnline = useOnline();
  const [now, setNow] = useState(() => Date.now());
  const late = lateChanges(all, isOnline, now);
  const quiet = all.length > late.length;
  useEffect(() => {
    if (!quiet) return;
    const next = Math.min(...all.filter((c) => !late.includes(c)).map((c) => Date.parse(c.createdAt) + QUIET - Date.now()), QUIET);
    const timer = setTimeout(() => setNow(Date.now()), Math.max(50, next + 20));
    return () => clearTimeout(timer);
  }, [all, late, quiet]);
  return late;
}

/**
 * Checks each record once. React Query keeps the object of a record that did not change, so its checked copy is found
 * again here, and rows showing it are not drawn again.
 */
function once<W extends object, T>(parse: (w: W) => T): (w: W) => T {
  const seen = new WeakMap<W, T>();
  return (w) => {
    let v = seen.get(w);
    if (v === undefined) seen.set(w, (v = parse(w)));
    return v;
  };
}
const toGroup = once((w: GroupWire): Group => {
  const g = zGroup.parse(w);
  if (g.categories.length) addCustomCategories(g.categories);
  return { ...g, balances: [...g.balances].sort(mainFirst(g.currency)), debts: [...g.debts].sort(mainFirst(g.currency)) };
});
const toFriend = once((w: object): Friend => zFriend.parse(w));
const toExpense = once((w: ExpenseWire): Expense => zExpense.parse(w));
const toActivity = once((w: object): Synced<Activity> => ({ ...zActivityPage.shape.activity.element.parse(w), syncState: 'synced' }));

const list = {
  comments: (d: unknown) => zComment.array().parse(d), notes: (d: unknown) => zNote.array().parse(d), invites: (d: unknown) => zInvite.array().parse(d), live: (d: unknown) => zLiveSplit.array().parse(d),
  recurring: (d: unknown) => zRecurring.extend({ template: zSaveRecurring.shape.template }).array().parse(d),
  requests: (d: unknown) => zJoinRequest.array().parse(d), mine: (d: unknown) => d as { code: string; groupName: string; groupType: GroupType }[],
  deleted: (d: unknown) => d as { id: string; name: string; deletedAt: string }[],
};
const joinPreview = (d: unknown) => zJoinPreview.parse(d);
const live = (d: unknown) => zLiveSplit.parse(d);
const totals = (d: unknown) => zTotals.parse(d);
const spending = (d: unknown) => zSpending.parse(d);
const preview = (d: unknown) => zConvertPreview.parse(d);
const invite = (d: unknown) => zInvitePreview.parse(d);

type RawPage = ExpensePageWire;
/**
 * At the start the overview is still on its way, and it will say which lists are out of date. After that a list is as
 * fresh as the overview, as long as the server announces changes.
 */
const listStaleTime = (q: Parameters<typeof staleTime>[0]): number => {
  const o = queryClient.getQueryState(['overview']);
  return o?.fetchStatus === 'fetching' || o?.isInvalidated || listening.get() ? Infinity : staleTime(q);
};
/** Whether the list this expense is in still counts as fresh. Then the expense in it does too. */
const listedFresh = (id: string): boolean => queryClient.getQueryCache().findAll({ queryKey: ['expenses'] })
  .some((q) => (q.state.data as { pages: RawPage[] } | undefined)?.pages.some((p) => p.expenses.some((e) => e.id === id)) && !q.isStaleByTime(listStaleTime(q)));
const expensesQuery = (groupId: string, filter: ExpenseFilter = {}) => ({
  queryKey: ['expenses', groupId, ...(filter.kind || filter.memberId ? [filter] : [])], initialPageParam: '',
  queryFn: ({ pageParam }: { pageParam: string }) => request<RawPage>('GET', `/v1/groups/${groupId}/expenses${query({ before: pageParam, kind: filter.kind, memberId: filter.memberId })}`),
  getNextPageParam: (last: RawPage) => last.next ?? undefined,
});

/** A list with the changes that still wait on this device. */
function useListed<T>(kind: ListKind, key: string, under: string, path: string, decode: (d: unknown) => T, enabled = true, /** Known to be empty, so there is nothing to ask. */ none = false): Loaded<T> {
  const changes = useQueue();
  const { profile } = useSession();
  // The server has never heard of it, so there is nothing to ask for yet.
  const unsent = isUnsent(changes, under);
  const q = useQuery({ queryKey: [key, under], queryFn: () => request('GET', path), enabled: enabled && !unsent && !none, subscribed: useOnScreen() });
  const raw = q.data;
  const data = useMemo(() => (raw === undefined && !unsent && !none ? undefined : decode(applyListOps((raw as unknown[] | undefined) ?? [], changes, kind, under, profile))), [raw, unsent, none, changes, kind, under, profile, decode]);
  return loaded(q, data);
}

const stateOf = (changes: readonly QueuedChange[], groupId: string): SyncState => {
  const mine = changes.filter((c) => c.groupIds.includes(groupId));
  return mine.some((c) => c.status === 'failed') ? 'failed' : mine.length ? 'waiting' : 'synced';
};
const syncedGroups = new WeakMap<Group, Synced<Group>>();
const asSynced = (g: Group): Synced<Group> => {
  let s = syncedGroups.get(g);
  if (!s) syncedGroups.set(g, (s = { ...g, syncState: 'synced' }));
  return s;
};

export interface Everything {
  groups: Synced<Group>[];
  friends: Friend[];
}
const Overview = createContext<Loaded<Everything>>({ data: undefined, loading: true, error: null, refreshing: false, refetch: () => {} });
/** Groups, balances and friends are worked out once here, and every screen reads the result. */
export function OverviewProvider({ children }: { children: ReactNode }) {
  const { status, profile } = useSession();
  const signedIn = status === 'signedIn';
  const q = useQuery({ queryKey: ['overview'], queryFn: () => request<OverviewWire>('GET', '/v1/overview'), enabled: signedIn });
  const changes = useQueue();
  const saved = q.data;
  const raw = useMemo(() => saved && applyOps(saved, changes, profile), [saved, changes, profile]);
  const data = useMemo(() => raw && {
    friends: raw.friends.map(toFriend),
    groups: raw.groups.map((w): Synced<Group> => {
      const g = toGroup(w);
      const syncState = stateOf(changes, g.id);
      return syncState === 'synced' ? asSynced(g) : { ...withQueued(g, changes), syncState };
    }),
  }, [raw, changes]);
  useKeepRecent(data?.groups);
  const { isPending, isFetching, error, refetch } = q;
  const value = useMemo<Loaded<Everything>>(() => ({ data, loading: isPending, error: data === undefined ? error : null, refreshing: isFetching && !isPending, refetch: () => void refetch() }), [data, isPending, isFetching, error, refetch]);
  return <Overview.Provider value={value}>{children}</Overview.Provider>;
}
/** Once the app is idle, the first page of your recent groups is loaded, one at a time, so they open at once and work offline. */
function useKeepRecent(groups: Synced<Group>[] | undefined): void {
  const ids = useMemo(() => [...(groups ?? [])].filter((g) => !g.archivedAt).sort(byActivity).slice(0, 12).map((g) => `${g.id} ${g.changedAt}`).join(), [groups]);
  useEffect(() => {
    if (!ids) return;
    let stop = false;
    const t = setTimeout(() => void (async () => {
      for (const id of ids.split(',').map((x) => x.split(' ')[0]!)) {
        if (stop || !online.get()) return;
        await queryClient.prefetchInfiniteQuery({ ...expensesQuery(id), staleTime: listStaleTime }).catch(() => {});
      }
    })(), 2500);
    return () => { stop = true; clearTimeout(t); };
  }, [ids]);
}
export const useOverview = (): Loaded<Everything> => useContext(Overview);

const map = <A, B>(l: Loaded<A>, f: (a: A) => B | undefined): Loaded<B> => ({ ...l, data: l.data === undefined ? undefined : f(l.data) });
const byActivity = (a: Group, b: Group) => ((a.lastExpenseOn ?? a.createdAt) < (b.lastExpenseOn ?? b.createdAt) ? 1 : -1);

/** Your groups, newest activity first. Two-person balances behind friends are left out unless asked for. */
export function useGroups(opts: { hidden?: boolean } = {}): Loaded<Synced<Group>[]> {
  const o = useOverview();
  return useMemo(() => map(o, (d) => d.groups.filter((g) => opts.hidden || !g.hidden).sort(byActivity)), [o, opts.hidden]);
}
export function useGroup(id: string): Loaded<Synced<Group>> {
  const o = useOverview();
  return useMemo(() => {
    const l = map(o, (d) => d.groups.find((g) => g.id === id));
    return o.data && !l.data ? { ...l, error: new Error('That group was not found, or you do not have access.') } : l;
  }, [o, id]);
}
export function useMembers(groupId: string): Loaded<Synced<Member>[]> {
  const g = useGroup(groupId);
  return useMemo(() => map(g, (d) => d.members.map((m) => ({ ...m, syncState: 'synced' as const }))), [g]);
}
export function useFriends(): Loaded<Person[]> {
  const o = useOverview();
  const main = useSession().profile?.defaultCurrency;
  return useMemo(() => map(o, (d) => peopleFrom(d.groups, d.friends, main)), [o, main]);
}
export function usePerson(key: string): Loaded<Person> {
  const f = useFriends();
  return useMemo(() => {
    const l = map(f, (d) => d.find((p) => p.key === key));
    return f.data && !l.data ? { ...l, error: new Error('That person was not found.') } : l;
  }, [f, key]);
}
/** The one answer on the first screen: above zero you are owed, below zero you owe. */
export function useOverall(): Loaded<{ net: CurrencyAmount[]; owed: CurrencyAmount[]; owe: CurrencyAmount[] }> {
  const o = useOverview();
  const main = useSession().profile?.defaultCurrency;
  return useMemo(() => map(o, (d) => {
    const people = peopleFrom(d.groups, d.friends).flatMap((p) => p.balances);
    return { net: addUp(d.groups.flatMap(myBalances), main), owed: addUp(people.filter((b) => b.amountMinor > 0n), main), owe: addUp(people.filter((b) => b.amountMinor < 0n), main) };
  }), [o, main]);
}

export type ExpenseFilter = { kind?: 'expense' | 'income' | 'transfer'; memberId?: string };
/** A group's expenses, newest first, a page at a time. */
export function useExpenses(groupId: string, filter: ExpenseFilter = {}): LoadedList<Synced<Expense>> {
  const { kind, memberId } = filter;
  const changes = useQueue();
  const unsent = isUnsent(changes, groupId);
  const q = useInfiniteQuery({ ...expensesQuery(groupId, { ...(kind ? { kind } : {}), ...(memberId ? { memberId } : {}) }), enabled: groupId !== '' && !unsent, subscribed: useOnScreen(), staleTime: listStaleTime });
  const timezone = useGroup(groupId).data?.timezone;
  const data = useMemo(() => {
    if (!q.data && !unsent) return undefined;
    const rows = overlay((q.data?.pages ?? []).flatMap((p) => p.expenses.map(toExpense)), changes, groupId, timezone);
    return kind || memberId ? rows.filter((e) => (!kind || e.kind === kind) && (!memberId || [...e.payers, ...e.shares].some((l) => l.memberId === memberId))) : rows;
  }, [q.data, unsent, changes, groupId, timezone, kind, memberId]);
  return loadedList(q, data);
}
export interface Latest {
  expense: Synced<Expense>;
  group: Group;
}
/** The newest expenses of the groups used last, for the first screen. They come from the same saved pages the groups use. */
export function useLatest(count: number): Latest[] | undefined {
  const groups = useGroups({ hidden: true }).data;
  const recent = useMemo(() => (groups ?? []).filter((g) => !g.archivedAt && g.lastExpenseOn).slice(0, 4), [groups]);
  const id = (i: number) => recent[i]?.id ?? '';
  const [a, b, c, d] = [useExpenses(id(0)).data, useExpenses(id(1)).data, useExpenses(id(2)).data, useExpenses(id(3)).data];
  return useMemo(() => {
    if (!groups || (recent.length && ![a, b, c, d].some(Boolean))) return undefined;
    return [a, b, c, d].flatMap((list, i) => (recent[i] ? (list ?? []).slice(0, count).map((expense) => ({ expense, group: recent[i]! })) : []))
      .sort((x, y) => (x.expense.occurredOn === y.expense.occurredOn ? (x.expense.id < y.expense.id ? 1 : -1) : x.expense.occurredOn < y.expense.occurredOn ? 1 : -1)).slice(0, count);
  }, [groups, recent, a, b, c, d, count]);
}
export function useExpense(id: string): Loaded<Synced<Expense>> {
  const changes = useQueue();
  const isNew = changes.some((c) => c.saves.some((s) => s.id === id && s.baseVersion === null));
  const q = useQuery({
    queryKey: ['expense', id], queryFn: () => request<ExpenseWire>('GET', `/v1/expenses/${id}`), enabled: !isNew && !!id,
    // Real data, not a placeholder: it has to stay on screen when the request fails offline.
    initialData: () => loadedExpenses().find((e) => e.id === id), initialDataUpdatedAt: () => (listedFresh(id) ? Date.now() : 0), subscribed: useOnScreen(),
  });
  const found = q.data;
  const data = useMemo(() => {
    const server = found && toExpense(found);
    const groupId = server?.groupId ?? changes.find((c) => c.expenseIds.includes(id))?.saves.find((s) => s.id === id)?.groupId;
    if (!groupId) return undefined;
    const row = overlay(server && !server.deletedAt ? [server] : [], changes, groupId).find((e) => e.id === id);
    if (row) {
      const attachmentIds = withReceipts(row.attachmentIds, changes, id);
      return attachmentIds.join() === row.attachmentIds.join() ? row : { ...row, attachmentIds };
    }
    if (!server) return undefined;
    const waiting = changes.some((c) => c.type === 'delete' && c.expenseIds.includes(id) && c.status === 'waiting');
    return { ...server, deletedAt: server.deletedAt ?? new Date().toISOString(), syncState: waiting ? 'waiting' as const : 'synced' as const };
  }, [found, changes, id]);
  return { ...loaded(q, data), loading: q.isLoading && !data };
}

export function useBalances(groupId: string): Loaded<{ memberId: string; currency: string; amountMinor: bigint }[]> {
  const g = useGroup(groupId);
  return useMemo(() => map(g, (d) => d.balances), [g]);
}
export function useDebts(groupId: string): Loaded<CurrencyDebt[]> {
  const g = useGroup(groupId);
  return useMemo(() => map(g, (d) => d.debts), [g]);
}

type ActivityRaw = { activity: object[]; next: string | null };
const activityQuery = (key: string, params: Record<string, string | undefined>) => ({
  queryKey: ['activity', key], initialPageParam: '', getNextPageParam: (last: ActivityRaw) => last.next ?? undefined,
  queryFn: ({ pageParam }: { pageParam: string }) => request<ActivityRaw>('GET', `/v1/activity${query({ ...params, before: pageParam })}`),
});
export function useActivity(groupId?: string): LoadedList<Synced<Activity>> {
  const q = useInfiniteQuery({ ...activityQuery(groupId ?? 'all', { groupId }), subscribed: useOnScreen() });
  const data = useMemo(() => q.data?.pages.flatMap((p) => p.activity.map(toActivity)), [q.data]);
  return loadedList(q, data);
}
export function useEntityHistory(entityId: string): LoadedList<Synced<Activity>> {
  const q = useInfiniteQuery({ ...activityQuery(`entity:${entityId}`, { entityId }), subscribed: useOnScreen() });
  const data = useMemo(() => q.data?.pages.flatMap((p) => p.activity.map(toActivity)), [q.data]);
  return loadedList(q, data);
}
const zNotifications = zNotificationPage;
export function useNotifications(): LoadedList<ReturnType<typeof zNotifications.parse>['notifications'][number]> & { unread: number } {
  const q = useInfiniteQuery({
    queryKey: ['notifications'], subscribed: useOnScreen(), initialPageParam: '', getNextPageParam: (last: { next: string | null }) => last.next ?? undefined,
    queryFn: ({ pageParam }) => request<{ next: string | null; unread: number }>('GET', `/v1/notifications${query({ before: pageParam })}`),
  });
  const pages = useMemo(() => q.data?.pages.map((p) => zNotifications.parse(p)), [q.data]);
  return { ...loadedList(q, pages?.flatMap((p) => p.notifications)), unread: pages?.[0]?.unread ?? 0 };
}
/** `count` is what the expense says. Without comments there is nothing to load. */
export const useComments = (expenseId: string, count: number) => useListed('comment', 'comments', expenseId, `/v1/expenses/${expenseId}/comments`, list.comments, true, count === 0);
export const useNotes = (groupId: string) => useListed('note', 'notes', groupId, `/v1/groups/${groupId}/notes`, list.notes);
export const useRecurring = (groupId: string, enabled = true) => useListed('recurring', 'recurring', groupId, `/v1/groups/${groupId}/recurring`, list.recurring, enabled);
export const useInvites = (groupId: string) => useGet(['invites', groupId], `/v1/groups/${groupId}/invites`, list.invites);
export const useJoinPreview = (code: string) => useGet(['join-code', code], `/v1/join-codes/${encodeURIComponent(code)}`, joinPreview, { enabled: !!code });
/** For admins: the people waiting to be let into a group. */
export const useJoinRequests = (groupId: string, enabled: boolean) => useGet(['join-requests', groupId], `/v1/groups/${groupId}/join-requests`, list.requests, { enabled });
/** The groups you asked to join yourself. */
export const useMyRequests = () => useGet(['my-requests'], '/v1/me/join-requests', list.mine);
export const useInvitePreview = (token: string) => useGet(['invite', token], `/v1/invites/token/${encodeURIComponent(token)}`, invite, { enabled: !!token });
export const useTotals = (groupId: string) => useGet(['totals', groupId], `/v1/groups/${groupId}/totals`, totals);
/** Your own share of everything, over the last year. */
export const useSpending = () => useGet(['spending'], '/v1/me/spending', spending);
export const useConvertPreview = (groupId: string, currency: string) => useGet(['convert', groupId, currency], `/v1/groups/${groupId}/convert-preview?currency=${currency}`, preview);
export const useLiveSplit = (id: string): Loaded<LiveSplit> => useGet(['live-split', id], `/v1/live-splits/${id}`, live, { enabled: !!id, refetchInterval: 10_000 });
export const useLiveSplits = (groupId: string): Loaded<LiveSplit[]> => useGet(['live-splits', groupId], `/v1/groups/${groupId}/live-splits`, list.live);
export const useDeletedGroups = () => useGet(['deleted-groups'], '/v1/groups/deleted', list.deleted);

/** The expenses behind one balance, or behind what one person owes another. */
export function useExplain(p: { groupId: string; memberId: string; otherId?: string | undefined; currency: string }): LoadedList<Explain['lines'][number]> {
  const q = useInfiniteQuery({
    queryKey: ['explain', p.groupId, p.memberId, p.otherId ?? '', p.currency], initialPageParam: '', getNextPageParam: (last: { next: string | null }) => last.next ?? undefined, enabled: !!p.memberId && !!p.currency, subscribed: useOnScreen(),
    queryFn: ({ pageParam }) => request<{ next: string | null }>('GET', `/v1/groups/${p.groupId}/explain${query({ memberId: p.memberId, otherId: p.otherId, currency: p.currency, before: pageParam })}`),
  });
  const data = useMemo(() => q.data?.pages.flatMap((x) => zExplain.parse(x).lines), [q.data]);
  return loadedList(q, data);
}

export interface SearchResult {
  expenses: Synced<Expense>[];
  /** What everything found adds up to, not only the rows loaded so far. */
  totals: (CurrencyAmount & { count: number })[];
  /** Searched only what this device has saved. */
  offline: boolean;
}
type SearchRaw = { expenses: ExpenseWire[]; next: string | null; totals: unknown; offline?: boolean };
export function useSearch(text: string, filter: SearchFilter): Loaded<SearchResult> & Pick<LoadedList<unknown>, 'loadMore' | 'loadingMore'> {
  const params = query({ q: text.trim(), ...filter });
  const q = useInfiniteQuery({
    queryKey: ['search', params], enabled: params !== '', subscribed: useOnScreen(), initialPageParam: '', getNextPageParam: (last: SearchRaw) => last.next ?? undefined, placeholderData: (old) => old, gcTime: 5 * 60_000,
    queryFn: async ({ pageParam }): Promise<SearchRaw> => {
      try {
        return await request<SearchRaw>('GET', `/v1/search${params}${pageParam ? `&before=${encodeURIComponent(pageParam)}` : ''}`);
      } catch (e) {
        if (!isOffline(e)) throw e;
        const found = searchLocal(loadedExpenses().map(toExpense), text, filter);
        const ids = new Set(found.map((x) => x.id));
        return { expenses: loadedExpenses().filter((x) => ids.delete(x.id)), next: null, totals: [], offline: true };
      }
    },
  });
  const data = useMemo((): SearchResult | undefined => {
    const first = q.data?.pages[0];
    if (!q.data || !first) return undefined;
    return { expenses: q.data.pages.flatMap((p) => p.expenses.map((w) => synced(toExpense(w)))), totals: zSearchPage.shape.totals.parse(first.totals), offline: !!first.offline };
  }, [q.data]);
  const { loadMore, loadingMore } = loadedList(q, []);
  return { ...loaded(q as unknown as UseQueryResult<unknown>, data), loading: q.isLoading, loadMore, loadingMore };
}

/** Adds up expenses in the currency each one counts in. */
export function sumCounted(expenses: readonly Expense[], groups: readonly Group[]): CurrencyAmount[] {
  return addUp(expenses.map((e) => {
    const c = countedExpense(e, groups.find((g) => g.id === e.groupId)?.currency ?? e.currency);
    return { currency: c.currency, amountMinor: c.amountMinor };
  }));
}
