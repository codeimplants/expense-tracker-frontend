import { setRandomSource, uuidv7, zExpense, type ExpensePageWire, type ExpenseWire, type GroupWire } from '@app/contract';
import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import { ApiFailure, connected, online, request } from './http';
import { followOverview, notExpenses, staleTime, trimLists } from './fresh';
import { applyOps, applyToList, belongs, callOf, settleOp, type ListKind, type Op } from './ops';
import { applyToEntries, applyToKhatas, type KhataEntryWire, type KhataWire } from './khata-ops';
import { patchOverview, type OverviewWire } from './overlay';
import { createPersister } from './persist';
import { platform } from './platform';
import { ChangeQueue, type QueuedChange, type Sent } from './queue';
import { me } from './who';

if (!platform.isWeb) setRandomSource(platform.randomFill);

/** Timers hold at most 24.8 days. A longer time fires at once, which would empty the cache as soon as it is restored. */
export const CACHE_MAX_AGE = 20 * 24 * 3600_000;
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime, gcTime: CACHE_MAX_AGE, networkMode: 'always', retry: false, refetchOnWindowFocus: true },
    mutations: { networkMode: 'always', retry: false },
  },
});
followOverview(queryClient);
export const persister = createPersister(platform.store);

const LISTS: Record<ListKind, string> = { comment: 'comments', note: 'notes', recurring: 'recurring' };
/** A change made on top of something new did not know its version. By the time it is sent, the server has given one. */
function withVersion(op: Op): Op {
  if (op.version !== 0) return op;
  const o = queryClient.getQueryData<OverviewWire>(['overview']);
  const khata = op.kind === 'khata' ? ['khatas'] : op.kind === 'khata-entry' ? ['khata-entries', op.body.khataId] : null;
  const listed = khata ? queryClient.getQueryData<{ id: string; version: number }[]>(khata) : op.kind === 'note' || op.kind === 'recurring' ? queryClient.getQueryData<{ id: string; version: number }[]>([LISTS[op.kind], op.groupId]) : undefined;
  const found = op.kind === 'group' ? o?.groups.find((g) => g.id === op.id) : op.kind === 'friend' ? o?.friends.find((f) => f.id === op.id)
    : op.kind === 'member' ? o?.groups.find((g) => g.id === op.groupId)?.members.find((m) => m.id === op.id) : listed?.find((x) => x.id === op.id);
  return { ...op, version: found?.version || 1 };
}
async function sendOp(waiting: Op): Promise<unknown> {
  const op = withVersion(waiting);
  const { method, path, body } = callOf(op);
  if ((op.kind === 'receipt' || op.kind === 'photo') && op.act === 'save') {
    const photo = await platform.files.get(op.id, String(op.body.mime));
    if (!photo) throw new ApiFailure(410, 'gone', op.kind === 'photo' ? 'That photo is no longer on this device. Choose it again.' : 'That photo is no longer on this device. Add it again from the expense.');
    const form = new FormData();
    await platform.addFile(form, photo);
    return request(method, path, { form, timeoutMs: 60_000 });
  }
  try {
    return await request(method, path, body === undefined ? {} : { body });
  } catch (e) {
    // It went the first time, and only the answer was lost.
    if (e instanceof ApiFailure && e.status === 404 && (op.act === 'delete' || op.act === 'leave')) return null;
    throw e;
  }
}
async function send(c: QueuedChange): Promise<Sent> {
  return c.op ? { records: [], answer: await sendOp(c.op) } : { records: await sendExpense(c) };
}
async function sendExpense(c: QueuedChange): Promise<ExpenseWire[]> {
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
/**
 * Many changes at once, such as an import, lead to one refresh. So do a change made here and the message with which the
 * server announces it. What was changed is already on screen by then.
 */
export function refreshSoon(groupId?: string): void {
  waiting.add(groupId ?? '');
  soon ??= setTimeout(() => {
    soon = null;
    const ids = [...waiting];
    waiting.clear();
    ids.forEach((id) => refreshGroup(id || undefined));
  }, 300);
}
function refreshGroup(groupId?: string): void {
  for (const key of ['overview', 'activity', 'notifications', 'search', 'spending', 'join-code', 'my-requests', 'deleted-groups']) void queryClient.invalidateQueries({ queryKey: [key] });
  if (!groupId) return;
  trimLists(queryClient, groupId);
  for (const key of ['expenses', 'totals', 'notes', 'recurring', 'invites', 'join-requests', 'live-splits', 'explain']) void queryClient.invalidateQueries({ queryKey: [key, groupId] });
  void queryClient.invalidateQueries({ queryKey: ['expense'] });
  void queryClient.invalidateQueries({ queryKey: ['comments'] });
}

let khataSoon: ReturnType<typeof setTimeout> | null = null;
/** Only the khatas, because nothing else depends on them. */
export function refreshKhata(): void {
  khataSoon ??= setTimeout(() => {
    khataSoon = null;
    for (const key of ['khatas', 'khata-entries', 'deleted-khatas']) void queryClient.invalidateQueries({ queryKey: [key] });
  }, 300);
}
function khataSynced(op: Op, answer: unknown, at: string): void {
  const list = ['khata-entries', op.kind === 'khata' ? op.id : String(op.body.khataId)];
  for (const queryKey of [['khatas'], list]) void queryClient.cancelQueries({ queryKey });
  const saved = <T extends { id: string }>(rows: T[]): T[] => rows.map((r) => (r.id === op.id && op.act === 'save' && answer ? { ...r, ...answer } : r));
  queryClient.setQueryData<KhataWire[]>(['khatas'], (old) => old && (op.act === 'restore' && answer ? [...old.filter((k) => k.id !== op.id), answer as KhataWire] : saved(applyToKhatas(old, op, at))));
  if (op.kind === 'khata-entry') queryClient.setQueryData<KhataEntryWire[]>(list, (old) => old && saved(applyToEntries(old, op, at)));
  else if (op.act === 'delete') queryClient.removeQueries({ queryKey: list });
  else if (op.isNew) queryClient.setQueryData(list, (old: unknown) => old ?? []);
  refreshKhata();
}
/** Moves the effect of a change from the queue into the saved copy, so nothing flickers until the server is asked again. */
function opSynced(op: Op, answer: unknown, at: string): void {
  if (op.kind === 'khata' || op.kind === 'khata-entry') return khataSynced(op, answer, at);
  void queryClient.cancelQueries({ queryKey: ['overview'] });
  queryClient.setQueryData<OverviewWire>(['overview'], (old) => old && settleOp(old, op, answer, at, me()));
  if (op.isNew && (op.kind === 'group' || op.kind === 'friend')) {
    const id = op.kind === 'group' ? op.id : String(op.body.directGroupId);
    queryClient.setQueryData(['expenses', id], (old: unknown) => old ?? { pages: [{ expenses: [], next: null }], pageParams: [''] });
    for (const list of ['notes', 'recurring']) queryClient.setQueryData([list, id], (old: unknown) => old ?? []);
  }
  if (op.kind === 'comment' || op.kind === 'note' || op.kind === 'recurring') {
    const under = String(op.kind === 'comment' ? op.body.expenseId : op.groupId);
    const key = [LISTS[op.kind], under];
    void queryClient.cancelQueries({ queryKey: key });
    if (belongs(op, op.kind, under)) queryClient.setQueryData<unknown[]>(key, (old) => {
      const next = applyToList(old ?? [], op, at, me());
      return next.map((r) => ((r as { id: string }).id === op.id && answer && typeof answer === 'object' && 'id' in answer ? { ...(r as object), ...answer } : r));
    });
  }
  if (op.kind === 'receipt') {
    if (op.act === 'link') cacheExpense(answer as ExpenseWire);
    else {
      const id = String(op.body.expenseId);
      const old = queryClient.getQueryData<ExpenseWire>(['expense', id]) ?? loadedExpenses().find((e) => e.id === id);
      if (old) cacheExpense({ ...old, attachmentIds: op.act === 'delete' ? old.attachmentIds.filter((x) => x !== op.id) : [...new Set([...old.attachmentIds, op.id])] });
    }
    void platform.files.remove(op.id).catch(() => {});
  }
  if (op.kind === 'photo') void platform.files.remove(op.id).catch(() => {});
  if (op.kind === 'group' && (op.act === 'delete' || op.act === 'leave')) queryClient.removeQueries({ queryKey: ['expenses', op.id] });
  if (op.kind === 'group' && (op.act === 'delete' || op.act === 'restore')) void queryClient.invalidateQueries({ queryKey: ['deleted-groups'] });
  if (op.kind !== 'memory' && op.kind !== 'read') refreshSoon(op.kind === 'group' ? op.id : op.groupId ?? undefined);
}

const QUEUE = 'change-queue';
export const queue = new ChangeQueue({
  load: () => platform.store.get(QUEUE),
  persist: (text) => platform.store.set(QUEUE, text),
  send,
  newId: () => uuidv7(),
  online: online.get,
  onSynced: ({ records, answer }, c) => {
    if (c.op) return opSynced(c.op, answer, c.createdAt);
    // An answer already on its way may or may not include this change, so it is dropped and asked for again.
    void queryClient.cancelQueries({ queryKey: ['overview'] });
    queryClient.setQueryData<OverviewWire>(['overview'], (old) => old && patchOverview(old, records, c));
    records.forEach(cacheExpense);
    c.groupIds.forEach((g) => refreshSoon(g));
  },
});

/** The groups on this device, with the changes that still wait. */
export const cachedGroups = (): GroupWire[] => {
  const o = queryClient.getQueryData<OverviewWire>(['overview']);
  return o ? applyOps(o, queue.items.get(), me()).groups : [];
};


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
/** Whatever changed while nobody was telling this app is not announced again. The overview then says which lists of expenses are out of date. */
export const checkAll = (refetchType: 'active' | 'none' = 'active'): void => void queryClient.invalidateQueries({ ...notExpenses, refetchType });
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
    checkAll();
  } else {
    telling = setTimeout(() => connected.set(false), GAP);
    look(0);
  }
});
