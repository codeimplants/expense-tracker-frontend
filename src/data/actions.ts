import {
  isCounted, LIMITS, toWire, uuidv7, zExpense, zGroup, zLiveSplit, zMemberRecords, type BulkRate, type Expense, type ExpenseWire, type Group, type LiveSplit, type Note, type Role, type SaveCategory, type SaveExpense,
  type SaveFriend, type SaveGroup, type SaveLiveSplit, type SaveMember, type SaveNote, type SaveRecurring, type Wire,
} from '@app/contract';
import type { z } from 'zod';
import { cachedGroups, loadedExpenses, queryClient, queue, refreshGroup } from './client';
import { apiBase, authHeaders, isOffline, request } from './http';
import { draftRecord } from './overlay';
import { perform } from './perform';
import { platform } from './platform';
import type { PickedImage } from './platform.types';
import type { Outcome } from './queue';
import { currentProfile, refreshProfile } from './session';

/** `failed` with `current` means someone else changed it first: ask which edit to keep. */
export interface SaveResult {
  state: Outcome['state'];
  changeId: string;
  message: string | null;
  code: string | null;
  current: Expense | null;
}
const result = (o: Outcome): SaveResult => ({
  state: o.state, changeId: o.changeId, message: o.error?.message ?? null, code: o.error?.code ?? null, current: o.current ? zExpense.parse(o.current) : null,
});
const zoneOf = (groupId: string) => cachedGroups().find((g) => g.id === groupId)?.timezone ?? 'UTC';
const cachedExpense = (id: string): ExpenseWire | null => {
  const queued = queue.items.get().filter((c) => c.expenseIds.includes(id)).flatMap((c) => c.saves.filter((s) => s.id === id).map((s) => draftRecord(s, c.before, isCounted(s.occurredOn, zoneOf(s.groupId))))).at(-1);
  return queued ?? queryClient.getQueryData<ExpenseWire>(['expense', id]) ?? loadedExpenses().find((e) => e.id === id) ?? null;
};

export async function saveExpense(edited: SaveExpense): Promise<SaveResult> {
  // Version 0 means the form was opened before the expense reached the server. It may have arrived since.
  const input = edited.baseVersion === 0 ? { ...edited, baseVersion: cachedExpense(edited.id)?.version ?? 0 } : edited;
  return result(await queue.add({ type: 'save', expenseIds: [input.id], groupIds: [input.groupId], saves: [toWire(input) as Wire<SaveExpense>], before: input.baseVersion === null ? null : cachedExpense(input.id) }));
}
export async function deleteExpense(id: string): Promise<SaveResult> {
  const before = cachedExpense(id);
  if (!before) throw new Error('That expense is not on this device. Open it again and try once more.');
  return result(await queue.add({ type: 'delete', expenseIds: [id], groupIds: [before.groupId], before, baseVersion: before.version || null }));
}
export async function restoreExpense(id: string): Promise<SaveResult> {
  const before = cachedExpense(id) ?? (await request<ExpenseWire>('GET', `/v1/expenses/${id}`));
  return result(await queue.add({ type: 'restore', expenseIds: [id], groupIds: [before.groupId], before }));
}
export interface TransferInput {
  groupId: string;
  from: string;
  to: string;
  amountMinor: bigint;
  currency: string;
  occurredOn: string;
  notes?: string | null;
  batchId?: string | null;
  rate?: { rate: string; date: string; source: string } | null;
}
/** One or more payments, saved together or not at all. */
export async function recordTransfer(input: TransferInput | TransferInput[]): Promise<SaveResult & { ids: string[] }> {
  const saves = (Array.isArray(input) ? input : [input]).map((t): SaveExpense => ({
    id: uuidv7(), groupId: t.groupId, kind: 'transfer', description: 'Payment', categoryId: null, amountMinor: t.amountMinor, currency: t.currency,
    rate: t.rate?.rate ?? null, rateDate: t.rate?.date ?? null, rateSource: t.rate?.source ?? null, splitType: 'exact', occurredOn: t.occurredOn, notes: t.notes ?? null,
    payers: [{ memberId: t.from, amountMinor: t.amountMinor }], shares: [{ memberId: t.to, inputValue: t.amountMinor, amountMinor: t.amountMinor, locked: false }], items: [], parts: [], entryMode: 'total', batchId: t.batchId ?? null, importKey: null, baseVersion: null,
  }));
  const ids = saves.map((s) => s.id);
  return { ...result(await queue.add({ type: 'transfers', expenseIds: ids, groupIds: [...new Set(saves.map((s) => s.groupId))], saves: toWire(saves) as Wire<SaveExpense>[] })), ids };
}
/** Removes everything that was saved together: a settle-up of several balances, or an import. */
export async function undoBatch(batchId: string): Promise<void> {
  // Still on this device only: then nothing has to be asked of the server.
  const here = queue.items.get().filter((c) => !queue.isSending(c.id) && c.saves.some((s) => s.batchId === batchId));
  if (here.length) {
    for (const c of here) await queue.discard(c.id);
    return;
  }
  const r = await request<{ groupIds: string[] }>('DELETE', `/v1/batches/${batchId}`);
  r.groupIds.forEach((g) => refreshGroup(g));
}
export const retryChange = (id: string, overVersion?: number) => queue.retry(id, overVersion);
export async function discardChange(id: string): Promise<void> {
  const op = queue.items.get().find((c) => c.id === id)?.op;
  await queue.discard(id);
  if (op?.kind === 'receipt' || op?.kind === 'photo') await platform.files.remove(op.id).catch(() => {});
  if (op?.kind === 'profile') await refreshProfile().catch(() => {});
}

// ---- Groups, people and friends. Without a connection these wait on this device, like expenses. ----
const memberName = (groupId: string, id: string) => cachedGroups().find((g) => g.id === groupId)?.members.find((m) => m.id === id)?.name ?? '';
export async function saveGroup(id: string, { baseVersion, ...body }: SaveGroup): Promise<void> {
  const isNew = baseVersion === null;
  await perform({
    kind: 'group', id, version: baseVersion, isNew, name: body.name, body: toWire({ ...body, ...(isNew ? { timezone: body.timezone ?? currentProfile()?.timezone } : {}) }),
    makes: isNew ? [id, body.myMemberId!, ...(body.members ?? []).map((m) => m.id)] : [],
  });
}
export const groupInput = (g: Group, over: Partial<SaveGroup> = {}): SaveGroup => ({
  name: g.name, type: g.type, currency: g.currency, color: g.color as SaveGroup['color'], simplifyDebts: g.simplifyDebts, defaultSplit: g.defaultSplit, baseVersion: g.version, ...over,
});
export async function saveMember(groupId: string, memberId: string, { baseVersion, ...body }: SaveMember): Promise<void> {
  const isNew = baseVersion === null;
  await perform({ kind: 'member', id: memberId, groupId, version: baseVersion, isNew, name: body.name, body, makes: isNew ? [memberId] : [] });
}
/** How many expenses and payments somebody is in. Null: there is no connection to ask. */
export async function countRecords(groupId: string, memberId: string): Promise<number | null> {
  try {
    return zMemberRecords.parse(await request('GET', `/v1/groups/${groupId}/members/${memberId}/records`)).count;
  } catch (e) {
    if (isOffline(e)) return null;
    throw e;
  }
}
/** Makes somebody without an account the same person as you. Needs a connection, because it changes many expenses at once. */
export async function takeOver(groupId: string, memberId: string): Promise<void> {
  await request('POST', `/v1/groups/${groupId}/members/${memberId}/take-over`, { body: {}, timeoutMs: 60_000 });
  await queryClient.invalidateQueries({ queryKey: ['overview'] });
  refreshGroup(groupId);
}
/** Only for the person who does it. Everyone else keeps the group where it is. */
export async function setArchived(groupId: string, archived: boolean): Promise<void> {
  await perform({ kind: 'archive', id: groupId, groupId, name: groupName(groupId), body: { archived } });
}
export async function leaveGroup(id: string): Promise<void> {
  await perform({ kind: 'group', act: 'leave', id, name: groupName(id) });
}
// ---- Things that need a connection ----
export async function convertGroup(id: string, body: { currency: string; rates: Record<string, { rate: string; date: string; source: string }>; baseVersion: number } | { keepSeparate: true; baseVersion: number }): Promise<void> {
  await request('POST', `/v1/groups/${id}/convert`, { body });
  await queryClient.invalidateQueries({ queryKey: ['overview'] });
  refreshGroup(id);
}
export const lookUpRate = (from: string, to: string) => request<{ rate: { rate: string; date: string; source: string } | null }>('GET', `/v1/rates?from=${from}&to=${to}`).then((r) => r.rate);

export async function saveFriend(id: string, { baseVersion, ...given }: SaveFriend): Promise<void> {
  const isNew = baseVersion === null;
  // A new friend comes with a balance between the two of you. Its ids are made here, so an expense can be added at once.
  const ids = isNew ? { directGroupId: given.directGroupId ?? uuidv7(), myMemberId: uuidv7(), memberId: uuidv7() } : null;
  await perform({ kind: 'friend', id, groupId: ids?.directGroupId ?? null, version: baseVersion, isNew, name: given.name, body: { ...given, ...ids }, makes: ids ? [id, ...Object.values(ids)] : [] });
}
export async function openDirectGroup(memberId: string): Promise<string> {
  const g = await request<{ id: string }>('POST', '/v1/friends/direct', { body: { memberId, groupId: uuidv7() } });
  await queryClient.invalidateQueries({ queryKey: ['overview'] });
  return g.id;
}
export async function connectFriend(id: string): Promise<number> {
  const r = await request<{ connected: number }>('POST', `/v1/friends/${id}/connect`, { body: {} });
  refreshGroup();
  return r.connected;
}
export const sendReminder = (body: { groupId: string; memberId: string; message: string }) =>
  request<{ emailed: boolean; inApp: boolean; emailConfigured: boolean; hasEmail: boolean }>('POST', '/v1/reminders', { body });

// ---- Invites ----
const inviteKey = (groupId: string, memberId: string | null) => `invite:${groupId}:${memberId ?? ''}`;
export interface InviteLink {
  id: string;
  url: string;
  expiresAt: string;
}
/** The server cannot show a link twice, so this device keeps the one it made. */
export async function getInvite(groupId: string, memberId: string | null, fresh = false): Promise<InviteLink> {
  const key = inviteKey(groupId, memberId);
  const saved = await platform.store.get(key);
  const old = saved ? (JSON.parse(saved) as InviteLink) : null;
  if (old && !fresh && old.expiresAt > new Date(Date.now() + 86400_000).toISOString()) {
    const active = await request<{ id: string }[]>('GET', `/v1/groups/${groupId}/invites`);
    if (active.some((i) => i.id === old.id)) return old;
  }
  if (old && fresh) await cancelInvite(groupId, old.id);
  const made = await request<{ invite: { id: string; expiresAt: string }; url: string }>('POST', `/v1/groups/${groupId}/invites`, { body: { memberId } });
  const link = { id: made.invite.id, url: made.url, expiresAt: made.invite.expiresAt };
  await platform.store.set(key, JSON.stringify(link));
  void queryClient.invalidateQueries({ queryKey: ['invites', groupId] });
  return link;
}
export async function cancelInvite(groupId: string, id: string): Promise<void> {
  await request('DELETE', `/v1/invites/${id}`);
  void queryClient.invalidateQueries({ queryKey: ['invites', groupId] });
}
export async function acceptInvite(token: string, memberId: string | null): Promise<Group> {
  const g = zGroup.parse(await request('POST', `/v1/invites/token/${encodeURIComponent(token)}/accept`, { body: { memberId } }));
  await queryClient.invalidateQueries({ queryKey: ['overview'] });
  return g;
}

// ---- Joining with a group's ID ----
export async function askToJoin(code: string): Promise<void> {
  const path = `/v1/join-codes/${encodeURIComponent(code)}`;
  queryClient.setQueryData(['join-code', code], await request('POST', `${path}/request`, { body: {} }));
  void queryClient.invalidateQueries({ queryKey: ['my-requests'] });
}
export async function takeBackRequest(code: string): Promise<void> {
  queryClient.setQueryData(['join-code', code], await request('DELETE', `/v1/join-codes/${encodeURIComponent(code)}/request`));
  void queryClient.invalidateQueries({ queryKey: ['my-requests'] });
}
/** `memberId`: the name on the list that this person takes over. */
export async function answerRequest(groupId: string, requestId: string, yes: boolean, memberId: string | null = null): Promise<void> {
  await request('POST', `/v1/groups/${groupId}/join-requests/${requestId}/${yes ? 'approve' : 'decline'}`, { body: yes ? { memberId } : {} });
  void queryClient.invalidateQueries({ queryKey: ['join-requests', groupId] });
  await overviewAgain();
}
/** A new ID, or none. */
export async function changeJoinCode(groupId: string, on: boolean): Promise<void> {
  await request(on ? 'POST' : 'DELETE', `/v1/groups/${groupId}/join-code`, on ? { body: {} } : {});
  await overviewAgain();
}

// ---- Comments, notes, notifications ----
export async function addComment(expenseId: string, body: string, id = uuidv7()): Promise<void> {
  await perform({ kind: 'comment', id, groupId: cachedExpense(expenseId)?.groupId ?? null, isNew: true, name: body.slice(0, 60), body: { expenseId, body } });
}
export async function deleteComment(expenseId: string, id: string): Promise<void> {
  await perform({ kind: 'comment', act: 'delete', id, groupId: cachedExpense(expenseId)?.groupId ?? null, body: { expenseId } });
}
export async function saveNote(id: string, { baseVersion, ...body }: SaveNote): Promise<void> {
  await perform({ kind: 'note', id, groupId: body.groupId, version: baseVersion, isNew: baseVersion === null, name: body.title, body });
}
export async function deleteNote(n: Note): Promise<void> {
  await perform({ kind: 'note', act: 'delete', id: n.id, groupId: n.groupId, version: n.version, name: n.title });
}
interface NotificationPages { pages: { notifications: { id: string; readAt: string | null }[]; unread: number }[] }
export async function markRead(id: string | null): Promise<void> {
  const readAt = new Date().toISOString();
  await queryClient.cancelQueries({ queryKey: ['notifications'] });
  queryClient.setQueryData<NotificationPages>(['notifications'], (old) => old && {
    ...old, pages: old.pages.map((p) => ({ ...p, unread: id ? Math.max(0, p.unread - 1) : 0, notifications: p.notifications.map((n) => (!n.readAt && (!id || n.id === id) ? { ...n, readAt } : n)) })),
  });
  const { waiting } = await perform({ kind: 'read', id: id ?? 'all', body: { id } });
  if (!waiting) await queryClient.invalidateQueries({ queryKey: ['notifications'] });
}

// ---- Receipts ----
export async function uploadReceipt(groupId: string, image: PickedImage, expenseId?: string): Promise<string> {
  const id = uuidv7();
  const form = new FormData();
  await platform.addFile(form, image);
  await request('PUT', `/v1/attachments/${id}?groupId=${groupId}${expenseId ? `&expenseId=${expenseId}` : ''}`, { form, timeoutMs: 60_000 });
  if (expenseId) refreshGroup(groupId);
  return id;
}
/** Adds photos that are already on the server to an expense. */
export async function linkReceipts(expenseId: string, attachmentIds: string[]): Promise<void> {
  await perform({ kind: 'receipt', act: 'link', id: expenseId, groupId: cachedExpense(expenseId)?.groupId ?? null, body: { attachmentIds } });
}
/** Keeps a photo on this device, for an expense that is not saved yet or while there is no connection. */
export async function keepPhoto(image: PickedImage): Promise<string> {
  const id = uuidv7();
  await platform.files.keep(id, image);
  return id;
}
/** Sends a photo that is kept on this device, now or later. */
export async function sendKeptPhoto(id: string, groupId: string, expenseId: string, mime: string): Promise<void> {
  await perform({ kind: 'receipt', id, groupId, isNew: true, makes: [id], body: { expenseId, mime } });
}
export async function addReceipt(groupId: string, expenseId: string, image: PickedImage): Promise<void> {
  await sendKeptPhoto(await keepPhoto(image), groupId, expenseId, image.mime);
}
/** Makes a photo the picture of a group, for everyone in it. */
export async function setGroupPhoto(group: Pick<Group, 'id' | 'name'>, image: PickedImage): Promise<void> {
  const id = await keepPhoto(image);
  await perform({ kind: 'photo', id, groupId: group.id, isNew: true, makes: [id], name: group.name, body: { mime: image.mime } });
}
export async function removeGroupPhoto(group: Pick<Group, 'id' | 'name'>, photoId: string): Promise<void> {
  await perform({ kind: 'photo', act: 'delete', id: photoId, groupId: group.id, name: group.name });
}
export async function deleteReceipt(id: string, groupId: string, expenseId?: string): Promise<void> {
  // Never sent, so there is nothing to delete on the server.
  if (!expenseId && (await platform.files.get(id, 'image/jpeg'))) return platform.files.remove(id);
  await perform({ kind: 'receipt', act: 'delete', id, groupId, body: { expenseId: expenseId ?? null } });
}
/** Browsers can't send a token with an image address, so there the photo is loaded first and shown from memory. */
const photos = new Map<string, Promise<string>>();
export async function receiptSource(id: string, size: 'small' | 'large'): Promise<{ uri: string; headers?: Record<string, string> }> {
  const kept = await platform.files.get(id, 'image/jpeg').catch(() => null);
  if (kept) return { uri: kept.uri };
  const uri = `${apiBase()}/v1/attachments/${id}?size=${size}`;
  const headers = await authHeaders();
  if (!platform.isWeb) return { uri, headers };
  let found = photos.get(uri);
  if (!found) {
    found = fetch(uri, { headers }).then(async (r) => { if (!r.ok) throw new Error('That photo could not be loaded.'); return URL.createObjectURL(await r.blob()); });
    found.catch(() => photos.delete(uri));
    photos.set(uri, found);
    if (photos.size > 40) {
      const [oldest, address] = photos.entries().next().value!;
      photos.delete(oldest);
      void address.then((a) => URL.revokeObjectURL(a)).catch(() => {});
    }
  }
  return { uri: await found };
}

// ---- Repeating expenses ----
export async function saveRecurring(id: string, { baseVersion, ...body }: SaveRecurring): Promise<void> {
  await perform({ kind: 'recurring', id, groupId: body.groupId, version: baseVersion, isNew: baseVersion === null, name: body.template.description, body: toWire(body) });
}
export async function deleteRecurring(r: { id: string; groupId: string; version: number; description?: string }): Promise<void> {
  await perform({ kind: 'recurring', act: 'delete', id: r.id, groupId: r.groupId, version: r.version, name: r.description ?? '' });
}

// ---- Live bill split ----
const billKey = (id: string) => `bill:${id}`;
type LiveWire = z.input<typeof zLiveSplit>;
export async function startLiveSplit(body: SaveLiveSplit): Promise<LiveSplit> {
  const id = uuidv7();
  const r = await request<{ liveSplit: LiveWire; url: string }>('POST', `/v1/live-splits/${id}`, { body: toWire(body) });
  await platform.store.set(billKey(id), r.url);
  void queryClient.invalidateQueries({ queryKey: ['live-splits', body.groupId] });
  return zLiveSplit.parse(r.liveSplit);
}
export const liveSplitUrl = (id: string) => platform.store.get(billKey(id));
export async function renewLiveSplit(id: string): Promise<string> {
  const r = await request<{ url: string }>('POST', `/v1/live-splits/${id}/link`, { body: {} });
  await platform.store.set(billKey(id), r.url);
  void queryClient.invalidateQueries({ queryKey: ['live-split', id] });
  return r.url;
}
export async function finishLiveSplit(id: string, groupId: string, expenseId: string | null): Promise<void> {
  await request('POST', `/v1/live-splits/${id}/finish`, { body: { expenseId } });
  void queryClient.invalidateQueries({ queryKey: ['live-split', id] });
  void queryClient.invalidateQueries({ queryKey: ['live-splits', groupId] });
}

export type PublicBill = Omit<LiveSplit, 'groupId' | 'expenseId'>;
const zBill = zLiveSplit.omit({ groupId: true, expenseId: true });
export interface Guest {
  guestId: string;
  guestToken: string;
}
const guestKey = (token: string) => `guest:${token.slice(0, 16)}`;
export const savedGuest = async (token: string): Promise<Guest | null> => {
  const s = await platform.store.get(guestKey(token));
  return s ? (JSON.parse(s) as Guest) : null;
};
export const loadBill = async (token: string): Promise<PublicBill> => zBill.parse(await request('GET', `/v1/bills/${encodeURIComponent(token)}`, { open: true }));
export async function joinBill(token: string, name: string): Promise<Guest & { bill: PublicBill }> {
  const r = await request<Guest & { bill: unknown }>('POST', `/v1/bills/${encodeURIComponent(token)}/join`, { body: { name }, open: true });
  await platform.store.set(guestKey(token), JSON.stringify({ guestId: r.guestId, guestToken: r.guestToken }));
  return { ...r, bill: zBill.parse(r.bill) };
}
export const claimItem = async (token: string, itemId: string, guestToken: string, mine: boolean): Promise<PublicBill> =>
  zBill.parse(await request('PUT', `/v1/bills/${encodeURIComponent(token)}/items/${itemId}`, { body: { guestToken, mine }, open: true }));

// ---- Export ----
export async function exportFile(what: { groupId: string } | { person: string }, format: 'csv' | 'xlsx'): Promise<string> {
  const f = await request<{ name: string; mime: string; encoding: 'utf8' | 'base64'; data: string }>('GET', `${'groupId' in what ? `/v1/groups/${what.groupId}/export` : `/v1/people/${encodeURIComponent(what.person)}/export`}?format=${format}`, { timeoutMs: 60_000 });
  await platform.saveFile(f);
  return f.name;
}

// ---- Looking after a group ----
const overviewAgain = () => queryClient.invalidateQueries({ queryKey: ['overview'] });
/** Copies the people and settings, without the expenses. */
export async function cloneGroup(id: string, name: string): Promise<Group> {
  const g = zGroup.parse(await request('POST', `/v1/groups/${id}/clone`, { body: { id: uuidv7(), name } }));
  await overviewAgain();
  return g;
}
export async function deleteGroup(id: string): Promise<void> {
  await perform({ kind: 'group', act: 'delete', id, name: groupName(id) });
}
export async function restoreGroup(id: string, name = ''): Promise<void> {
  // The deletion never left this device, so taking it back is enough.
  const here = queue.items.get().find((c) => c.op?.kind === 'group' && c.op.act === 'delete' && c.op.id === id && !queue.isSending(c.id));
  if (here) return queue.discard(here.id);
  await perform({ kind: 'group', act: 'restore', id, name });
}
export async function setRole(groupId: string, memberId: string, role: Role): Promise<void> {
  await perform({ kind: 'role', id: memberId, groupId, name: memberName(groupId, memberId), body: { role } });
}
/** Whether the server reminds you about money you owe in this group. */
export async function setReminders(groupId: string, enabled: boolean): Promise<void> {
  await perform({ kind: 'reminders', id: groupId, groupId, body: { enabled } });
}
export async function saveCategory(groupId: string, id: string, body: SaveCategory): Promise<void> {
  const isNew = !cachedGroups().find((g) => g.id === groupId)?.categories.some((c) => c.id === id);
  await perform({ kind: 'category', id, groupId, isNew, name: body.name, body, makes: isNew ? [id] : [] });
}
export async function deleteCategory(groupId: string, id: string): Promise<void> {
  await perform({ kind: 'category', act: 'delete', id, groupId, name: cachedGroups().find((g) => g.id === groupId)?.categories.find((c) => c.id === id)?.name ?? '' });
}
/** Anyone with this link can read the group without an account. Making a new one stops the old one. */
export async function makePublicLink(groupId: string): Promise<string> {
  const { url } = await request<{ url: string }>('POST', `/v1/groups/${groupId}/public-link`, { body: {} });
  await platform.store.set(`public:${groupId}`, url);
  await overviewAgain();
  return url;
}
export const savedPublicLink = (groupId: string) => platform.store.get(`public:${groupId}`);
export async function stopPublicLink(groupId: string): Promise<void> {
  await request('DELETE', `/v1/groups/${groupId}/public-link`);
  await platform.store.remove(`public:${groupId}`);
  await overviewAgain();
}
/** Changes the rate of every expense in one currency, or only of those between two dates. */
export async function changeRates(groupId: string, body: BulkRate, baseVersion: number): Promise<number> {
  const r = await request<{ changed: number }>('POST', `/v1/groups/${groupId}/rates?version=${baseVersion}`, { body, timeoutMs: 60_000 });
  refreshGroup(groupId);
  return r.changed;
}
export async function importExpenses(groupId: string, batchId: string, expenses: readonly SaveExpense[]): Promise<{ added: number; skipped: number }> {
  let [added, skipped] = [0, 0];
  for (let i = 0; i < expenses.length; i += LIMITS.importRows) {
    const r = await request<{ added: number; skipped: number }>('POST', `/v1/groups/${groupId}/import`, { body: { batchId, expenses: toWire(expenses.slice(i, i + LIMITS.importRows)) }, timeoutMs: 60_000 });
    added += r.added;
    skipped += r.skipped;
  }
  refreshGroup(groupId);
  return { added, skipped };
}
export const groupName = (id: string) => cachedGroups().find((g) => g.id === id)?.name ?? '';
