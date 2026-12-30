import { setRandomSource, uuidv7, zExpense, type ExpensePageWire, type ExpenseWire, type GroupWire } from '@app/contract';
import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import { connected, online, request } from './http';
import { patchOverview, type OverviewWire } from './overlay';
import { createPersister } from './persist';
import { platform } from './platform';
import { ChangeQueue, type QueuedChange } from './queue';

if (!platform.isWeb) setRandomSource(platform.randomFill);

/** Timers hold at most 24.8 days. A longer time fires at once, which would empty the cache as soon as it is restored. */
export const CACHE_MAX_AGE = 20 * 24 * 3600_000;
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, gcTime: CACHE_MAX_AGE, networkMode: 'always', retry: false, refetchOnWindowFocus: true },
    mutations: { networkMode: 'always', retry: false },
  },
});
export const persister = createPersister(platform.store);

async function send(c: QueuedChange): Promise<ExpenseWire[]> {
  const id = c.expenseIds[0]!;
  if (c.type === 'save') return [await request<ExpenseWire>('PUT', `/v1/expenses/${id}`, { body: c.saves[0] })];
  if (c.type === 'transfers') return request<ExpenseWire[]>('POST', '/v1/transfers', { body: c.saves });
  if (c.type === 'delete') return [await request<ExpenseWire>('DELETE', `/v1/expenses/${id}${c.baseVersion ? `?version=${c.baseVersion}` : ''}`)];
  return [await request<ExpenseWire>('POST', `/v1/expenses/${id}/restore`, { body: {} })];
}

// ---- Lists that load a page at a time --------------------------------------
export type Pages<T> = InfiniteData<T, string>;
const newer = (a: ExpenseWire, b: ExpenseWire) =>
  a.occurredOn !== b.occurredOn ? a.occurredOn > b.occurredOn : a.createdAt !== b.createdAt ? a.createdAt > b.createdAt : a.id > b.id;

/** Puts one record in its place in the loaded pages. One that belongs after the last loaded page is left for its own page. */
export function placeExpense(old: Pages<ExpensePageWire> | undefined, e: ExpenseWire): Pages<ExpensePageWire> | undefined {
  if (!old) return old;
  const pages = old.pages.map((p) => (p.expenses.some((x) => x.id === e.id) ? { ...p, expenses: p.expenses.filter((x) => x.id !== e.id) } : p));
  if (e.deletedAt) return { ...old, pages };
  const at = pages.findIndex((p, i) => p.expenses.some((x) => newer(e, x)) || (i === pages.length - 1 && !p.next));
  if (at < 0) return { ...old, pages };
  const list = pages[at]!.expenses;
  const before = list.findIndex((x) => newer(e, x));
  pages[at] = { ...pages[at]!, expenses: before < 0 ? [...list, e] : [...list.slice(0, before), e, ...list.slice(before)] };
  return { ...old, pages };
}
export const loadedExpenses = (): ExpenseWire[] => queryClient.getQueriesData<Pages<ExpensePageWire>>({ queryKey: ['expenses'] }).flatMap(([, d]) => d?.pages.flatMap((p) => p.expenses) ?? []);

/** Puts a saved record straight into the cache. */
export function cacheExpense(e: ExpenseWire): void {
  zExpense.parse(e);
  queryClient.setQueryData<ExpenseWire>(['expense', e.id], e);
  for (const [key, data] of queryClient.getQueriesData<Pages<ExpensePageWire>>({ queryKey: ['expenses', e.groupId] })) {
    const filter = key[2] as { kind?: string; memberId?: string } | undefined;
    const fits = (!filter?.kind || filter.kind === e.kind) && (!filter?.memberId || [...e.payers, ...e.shares].some((l) => l.memberId === filter.memberId));
    queryClient.setQueryData(key, placeExpense(data, fits ? e : { ...e, deletedAt: e.updatedAt }));
  }
}

const waiting = new Set<string>();
let soon: ReturnType<typeof setTimeout> | null = null;
/** Many changes at once, such as an import, lead to one refresh. */
export function refreshSoon(groupId?: string): void {
  waiting.add(groupId ?? '');
  soon ??= setTimeout(() => {
    soon = null;
    const ids = [...waiting];
    waiting.clear();
    ids.forEach((id) => refreshGroup(id || undefined));
  }, 300);
}
export function refreshGroup(groupId?: string): void {
  for (const key of ['overview', 'activity', 'notifications', 'search', 'spending', 'join-code', 'my-requests']) void queryClient.invalidateQueries({ queryKey: [key] });
  if (!groupId) return;
  for (const key of ['expenses', 'totals', 'notes', 'recurring', 'invites', 'join-requests', 'live-splits', 'explain']) void queryClient.invalidateQueries({ queryKey: [key, groupId] });
  void queryClient.invalidateQueries({ queryKey: ['expense'] });
  void queryClient.invalidateQueries({ queryKey: ['comments'] });
}

const QUEUE = 'change-queue';
export const queue = new ChangeQueue({
  load: () => platform.store.get(QUEUE),
  persist: (text) => platform.store.set(QUEUE, text),
  send,
  newId: () => uuidv7(),
  onSynced: (records, c) => {
    // An answer already on its way may or may not include this change, so it is dropped and asked for again.
    void queryClient.cancelQueries({ queryKey: ['overview'] });
    queryClient.setQueryData<OverviewWire>(['overview'], (old) => old && patchOverview(old, records, c));
    records.forEach(cacheExpense);
    c.groupIds.forEach((g) => refreshGroup(g));
  },
});

export const cachedGroups = (): GroupWire[] => queryClient.getQueryData<OverviewWire>(['overview'])?.groups ?? [];

/** While offline, keep checking for the server. When it answers, send what is waiting. */
let probe: ReturnType<typeof setTimeout> | null = null;
/** How long the connection has to be gone before anybody is told. */
const GAP = 4000;
let telling: ReturnType<typeof setTimeout> | undefined;
export async function reconnect(): Promise<void> {
  try {
    await request('GET', '/health', { timeoutMs: 5000, open: true });
  } catch {
    return;
  }
  await queue.flush();
}
/** Sends what is waiting, then loads everything on screen again. */
export async function reloadAll(): Promise<void> {
  await queue.flush();
  await queryClient.refetchQueries({ type: 'active' });
}
/** Often at first, because most gaps are short. */
function look(times: number): void {
  const mine = setTimeout(() => void reconnect().then(() => { if (probe === mine) look(times + 1); }), times < 3 ? 1000 : 5000);
  probe = mine;
}
online.subscribe(() => {
  if (online.get()) {
    if (probe) clearTimeout(probe);
    probe = null;
    clearTimeout(telling);
    connected.set(true);
    void queue.flush();
    void queryClient.invalidateQueries();
  } else {
    telling = setTimeout(() => connected.set(false), GAP);
    look(0);
  }
});
