import type { Comment, FriendWire, GroupWire, Member, Note, Profile, SaveFriend, SaveGroup, SaveMember, SaveNote } from '@app/contract';
import type { OverviewWire } from './overlay';
import type { QueuedChange } from './queue';

/**
 * Every change that is not an expense: groups, people, friends, notes and so on. It is kept as plain data, so it can
 * wait on the device, be shown before the server has it, and be sent later.
 */
export interface Op {
  kind: 'group' | 'member' | 'role' | 'reminders' | 'archive' | 'category' | 'friend' | 'comment' | 'note' | 'recurring' | 'khata' | 'khata-entry' | 'receipt' | 'photo' | 'profile' | 'memory' | 'read';
  act: 'save' | 'delete' | 'restore' | 'leave' | 'link';
  /** What it changes. */
  id: string;
  groupId: string | null;
  /** The version it was based on. Null: something new, or something without versions. Zero: based on a change that is still waiting. */
  version: number | null;
  isNew: boolean;
  /** Everything this makes, for the changes that build on it. */
  makes: string[];
  /** What to call it in the list of waiting changes. */
  name: string;
  body: Record<string, unknown>;
}
type Me = Pick<Profile, 'userId' | 'name'> | null;

/** Small things nobody needs to hear about, such as "this was read". */
export const isQuiet = (c: QueuedChange): boolean => c.op?.kind === 'memory' || c.op?.kind === 'read';
/** Two changes of the same thing are sent in order, and the second one builds on the first. */
export const opKey = (op: Op): string => `${op.kind === 'role' ? 'member' : op.kind}:${op.id}`;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
/** What has to be there before this can be sent. */
export function needs(c: QueuedChange): Set<string> {
  const ids = new Set(JSON.stringify([c.expenseIds, c.groupIds, c.saves, c.op ?? null]).match(UUID) ?? []);
  c.expenseIds.forEach((id) => ids.add(`expense:${id}`));
  if (c.op) ids.add(opKey(c.op));
  return ids;
}
/** What is not there while this is stuck. */
export function gives(c: QueuedChange): string[] {
  return [...c.expenseIds.map((id) => `expense:${id}`), ...c.saves.filter((s) => s.baseVersion === null).map((s) => s.id), ...(c.op ? [opKey(c.op), ...c.op.makes] : [])];
}

// ---- Sending ---------------------------------------------------------------
export interface Call {
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
}
const versioned = (path: string, version: number | null) => (version ? `${path}?version=${version}` : path);
export function callOf(op: Op): Call {
  const { id, groupId: g, version } = op;
  const save = { ...op.body, baseVersion: op.isNew ? null : version };
  switch (`${op.kind}.${op.act}`) {
    case 'group.save': return { method: 'PUT', path: `/v1/groups/${id}`, body: save };
    case 'group.delete': return { method: 'DELETE', path: `/v1/groups/${id}` };
    case 'group.restore': return { method: 'POST', path: `/v1/groups/${id}/restore`, body: {} };
    case 'group.leave': return { method: 'POST', path: `/v1/groups/${id}/leave`, body: {} };
    case 'member.save': return { method: 'PUT', path: `/v1/groups/${g}/members/${id}`, body: save };
    case 'role.save': return { method: 'PUT', path: `/v1/groups/${g}/members/${id}/role`, body: op.body };
    case 'reminders.save': return { method: 'PUT', path: `/v1/groups/${g}/reminders`, body: op.body };
    case 'archive.save': return { method: 'PUT', path: `/v1/groups/${g}/archive`, body: op.body };
    case 'category.save': return { method: 'PUT', path: `/v1/groups/${g}/categories/${id}`, body: op.body };
    case 'category.delete': return { method: 'DELETE', path: `/v1/groups/${g}/categories/${id}` };
    case 'friend.save': return { method: 'PUT', path: `/v1/friends/${id}`, body: save };
    case 'comment.save': return { method: 'PUT', path: `/v1/comments/${id}`, body: op.body };
    case 'comment.delete': return { method: 'DELETE', path: `/v1/comments/${id}` };
    case 'note.save': return { method: 'PUT', path: `/v1/notes/${id}`, body: save };
    case 'note.delete': return { method: 'DELETE', path: versioned(`/v1/notes/${id}`, version) };
    case 'recurring.save': return { method: 'PUT', path: `/v1/recurring/${id}`, body: save };
    case 'recurring.delete': return { method: 'DELETE', path: versioned(`/v1/recurring/${id}`, version) };
    case 'khata.save': return { method: 'PUT', path: `/v1/khatas/${id}`, body: save };
    case 'khata.delete': return { method: 'DELETE', path: versioned(`/v1/khatas/${id}`, version) };
    case 'khata.restore': return { method: 'POST', path: `/v1/khatas/${id}/restore`, body: {} };
    case 'khata-entry.save': return { method: 'PUT', path: `/v1/khata-entries/${id}`, body: { ...save, was: undefined, counted: undefined } };
    case 'khata-entry.delete': return { method: 'DELETE', path: versioned(`/v1/khata-entries/${id}`, version) };
    case 'receipt.save': return { method: 'PUT', path: `/v1/attachments/${id}?groupId=${g}&expenseId=${String(op.body.expenseId)}` };
    case 'receipt.link': return { method: 'POST', path: `/v1/expenses/${id}/attachments`, body: op.body };
    case 'receipt.delete': return { method: 'DELETE', path: `/v1/attachments/${id}` };
    case 'photo.save': return { method: 'PUT', path: `/v1/attachments/${id}?groupId=${g}&use=group` };
    case 'photo.delete': return { method: 'DELETE', path: `/v1/attachments/${id}` };
    case 'profile.save': return { method: 'PUT', path: '/v1/me', body: op.body };
    case 'memory.save': return { method: 'PUT', path: '/v1/me/category-memory', body: op.body };
    case 'read.save': return { method: 'POST', path: '/v1/notifications/read', body: op.body };
    default: throw new Error(`Nothing sends ${op.kind}.${op.act}`);
  }
}
/** The key order does not matter, and an empty value is the same as none. */
const plain = (v: unknown): unknown => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x != null).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, plain(x)])) : v ?? null);
/**
 * The server may have saved a change whose answer never arrived. Sent again it looks like a clash with somebody else,
 * although the record is exactly what was asked for.
 */
export function alreadySaved(op: Op, current: unknown): boolean {
  if (op.act !== 'save' || op.isNew || !current || typeof current !== 'object') return false;
  const now = current as Record<string, unknown>;
  if (typeof now.version !== 'number' || now.version !== (op.version ?? 0) + 1) return false;
  return Object.entries(op.body).every(([k, v]) => (k === 'archived' ? v === (now.archivedAt != null) : !(k in now) || JSON.stringify(plain(v)) === JSON.stringify(plain(now[k]))));
}
/** The version of the changed record after the server saved it. */
export function versionAfter(op: Op, answer: unknown): number | null {
  const a = answer as { version?: number; members?: Pick<Member, 'id' | 'version'>[] } | null;
  if (op.kind === 'role') return a?.members?.find((m) => m.id === op.id)?.version ?? null;
  return typeof a?.version === 'number' ? a.version : null;
}

// ---- Showing it before the server has it -------------------------------------
/** Something new stays visible even when it was refused, because other changes may be built on it. An edit that was refused does not count. */
const shows = (c: QueuedChange): c is QueuedChange & { op: Op } => !!c.op && (c.status === 'waiting' || (c.op.isNew && ['group', 'friend', 'member'].includes(c.op.kind)));

const blankMember = (id: string, groupId: string, name: string): Member => ({
  id, groupId, userId: null, friendId: null, name, email: null, phone: null, upiId: null, defaultWeight: 1000, role: 'write', active: true, remindersEnabled: true, version: 0,
});
const blankGroup = (id: string, at: string, me: Me, myMemberId: string): GroupWire => ({
  id, name: '', type: 'other', currency: 'INR', color: '#4F46E5', photoId: null, simplifyDebts: false, hidden: false, defaultSplit: null, archivedAt: null, createdBy: me?.userId ?? null, createdAt: at, updatedAt: at, version: 0,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', publicLink: false, joinCode: null, joinRequests: 0, expenseCount: 0, categories: [], myMemberId, myRole: 'owner',
  members: [{ ...blankMember(myMemberId, id, me?.name ?? ''), userId: me?.userId ?? null, role: 'owner' }], balances: [], debts: [], lastExpenseOn: null,
});
/** A new person gets the details of the friend or the member they were copied from, as on the server. */
function newMember(o: OverviewWire, groupId: string, m: { id: string; name: string; friendId?: string | null | undefined; sourceMemberId?: string | null | undefined }): Member {
  const friend = m.friendId ? o.friends.find((f) => f.id === m.friendId) : undefined;
  const source = m.sourceMemberId ? o.groups.flatMap((g) => g.members).find((x) => x.id === m.sourceMemberId) : undefined;
  return {
    ...blankMember(m.id, groupId, m.name), friendId: friend?.id ?? m.friendId ?? null, userId: friend?.userId ?? source?.userId ?? null,
    ...(friend ? { email: friend.email, phone: friend.phone, upiId: friend.upiId } : {}),
  };
}
export function applyOp(o: OverviewWire, op: Op, at: string, me: Me): OverviewWire {
  const inGroup = (id: string | null, f: (g: GroupWire) => GroupWire): OverviewWire => ({ ...o, groups: o.groups.map((g) => (g.id === id ? f(g) : g)) });
  const people = (f: (m: Member) => Member) => inGroup(op.groupId, (g) => ({ ...g, members: g.members.map((m) => (m.id === op.id ? f(m as Member) : m)) }));
  switch (op.kind) {
    case 'group': {
      if (op.act === 'delete' || op.act === 'leave') return { ...o, groups: o.groups.filter((g) => g.id !== op.id) };
      if (op.act !== 'save') return o;
      const { members, myMemberId, archived, timezone: _t, baseVersion: _b, ...fields } = op.body as unknown as SaveGroup;
      if (!op.isNew) return inGroup(op.id, (g) => ({ ...g, ...(fields as unknown as Partial<GroupWire>), archivedAt: (archived ?? g.archivedAt !== null) ? g.archivedAt ?? at : null }));
      if (o.groups.some((g) => g.id === op.id)) return o;
      const g = blankGroup(op.id, at, me, myMemberId!);
      return { ...o, groups: [...o.groups, { ...g, ...(fields as unknown as Partial<GroupWire>), members: [...g.members, ...(members ?? []).map((m) => newMember(o, op.id, m))] }] };
    }
    case 'member': {
      const { sourceMemberId, baseVersion: _b, records: _r, ...fields } = op.body as unknown as SaveMember;
      if (!op.isNew) return people((m) => ({ ...m, ...fields, friendId: m.friendId }));
      return inGroup(op.groupId, (g) => {
        if (g.members.some((m) => m.id === op.id)) return g;
        const m = newMember(o, g.id, { id: op.id, name: fields.name, friendId: fields.friendId, sourceMemberId });
        // Someone who was here before comes back as the same member.
        const back = m.userId ? g.members.find((x) => x.userId === m.userId) : undefined;
        if (back) return { ...g, members: g.members.map((x) => (x === back ? { ...x, active: true } : x)) };
        return { ...g, members: [...g.members, { ...m, email: fields.email ?? m.email, phone: fields.phone ?? m.phone, upiId: fields.upiId ?? m.upiId, defaultWeight: fields.defaultWeight }] };
      });
    }
    case 'role': return people((m) => ({ ...m, role: op.body.role as Member['role'] }));
    case 'photo': return inGroup(op.groupId, (g) => ({ ...g, photoId: op.act === 'save' ? op.id : g.photoId === op.id ? null : g.photoId ?? null }));
    case 'reminders': return inGroup(op.groupId, (g) => ({ ...g, members: g.members.map((m) => (m.id === g.myMemberId ? { ...m, remindersEnabled: !!op.body.enabled } : m)) }));
    case 'archive': return inGroup(op.groupId, (g) => ({ ...g, archivedAt: op.body.archived ? g.archivedAt ?? at : null }));
    case 'category': return inGroup(op.groupId, (g) => {
      if (op.act === 'delete') return { ...g, categories: g.categories.filter((c) => c.id !== op.id) };
      const mine = { id: op.id, key: 'custom', ...(op.body as { name: string; icon: string; color: string }) };
      return { ...g, categories: g.categories.some((c) => c.id === op.id) ? g.categories.map((c) => (c.id === op.id ? mine : c)) : [...g.categories, mine] };
    });
    case 'friend': {
      const { name, email, phone, upiId, directGroupId, currency, myMemberId, memberId } = op.body as unknown as SaveFriend;
      const details = { name, email, phone, upiId };
      if (!op.isNew) {
        return {
          friends: o.friends.map((f) => (f.id === op.id ? { ...f, ...details } : f)),
          groups: o.groups.map((g) => (g.members.some((m) => m.friendId === op.id && !m.userId) ? { ...g, members: g.members.map((m) => (m.friendId === op.id && !m.userId ? { ...m, ...details } : m)) } : g)),
        };
      }
      if (o.friends.some((f) => f.id === op.id)) return o;
      const friend: FriendWire = { id: op.id, ...details, userId: null, directGroupId: directGroupId!, version: 0 };
      const g = blankGroup(directGroupId!, at, me, myMemberId!);
      return { friends: [...o.friends, friend], groups: [...o.groups, { ...g, name, currency: currency ?? 'INR', hidden: true, members: [...g.members, { ...blankMember(memberId!, g.id, name), ...details, friendId: op.id }] }] };
    }
    default: return o;
  }
}
export function applyOps(o: OverviewWire, changes: readonly QueuedChange[], me: Me): OverviewWire {
  return changes.reduce((now, c) => (shows(c) ? applyOp(now, c.op, c.createdAt, me) : now), o);
}
/** Puts the server's own record in the place of the guess. */
export function settleOp(o: OverviewWire, op: Op, answer: unknown, at: string, me: Me): OverviewWire {
  const next = applyOp(o, op, at, me);
  const a = answer as { id?: string } | null;
  if (!a?.id) return next;
  if ((op.kind === 'group' && op.act !== 'delete' && op.act !== 'leave') || op.kind === 'role') {
    const g = a as GroupWire;
    return { ...next, groups: next.groups.some((x) => x.id === g.id) ? next.groups.map((x) => (x.id === g.id ? g : x)) : [...next.groups, g] };
  }
  if (op.kind === 'friend') return { ...next, friends: next.friends.map((f) => (f.id === op.id ? { ...f, ...(a as FriendWire) } : f)) };
  if (op.kind === 'member') return { ...next, groups: next.groups.map((g) => (g.id === op.groupId ? { ...g, members: g.members.map((m) => (m.id === a.id ? { ...m, ...(a as Member) } : m)) } : g)) };
  return next;
}

type Row = { id: string };
/** The lists that are loaded apart from the overview: the comments of an expense, and the notes and repeating expenses of a group. */
export type ListKind = 'comment' | 'note' | 'recurring';
/** `under`: the expense or the group the list belongs to. */
export const belongs = (op: Op, kind: ListKind, under: string): boolean => op.kind === kind && (kind === 'comment' ? op.body.expenseId === under : op.groupId === under);
export function applyToList(rows: readonly unknown[], op: Op, at: string, me: Me): unknown[] {
  const old = (rows as Row[]).find((r) => r.id === op.id);
  if (op.act === 'delete') return rows.filter((r) => r !== old);
  let row: Partial<Comment> | Partial<Note> | Record<string, unknown>;
  if (op.kind === 'comment') row = { ...op.body, id: op.id, userId: me?.userId ?? null, authorName: me?.name ?? '', createdAt: at };
  else if (op.kind === 'note') row = { ...(op.body as unknown as SaveNote), id: op.id, updatedByName: me?.name ?? '', updatedAt: at, version: op.version ?? 0 };
  else {
    const t = op.body.template as Record<string, unknown>;
    row = {
      createdCount: 0, nextOn: op.body.startOn, ...(old ?? {}), ...op.body, id: op.id, pausedReason: null, version: op.version ?? 0,
      description: t.description, categoryId: t.categoryId, amountMinor: t.amountMinor, currency: t.currency, splitType: t.splitType,
    };
  }
  return old ? rows.map((r) => (r === old ? { ...old, ...row } : r)) : op.kind === 'note' ? [row, ...rows] : [...rows, row];
}
export const applyListOps = (rows: readonly unknown[], changes: readonly QueuedChange[], kind: ListKind, under: string, me: Me): unknown[] =>
  changes.reduce<unknown[]>((now, c) => (c.op && c.status === 'waiting' && belongs(c.op, kind, under) ? applyToList(now, c.op, c.createdAt, me) : now), rows as unknown[]);

/** The photos of an expense, with the ones that still wait on this device. */
export const withReceipts = (ids: readonly string[], changes: readonly QueuedChange[], expenseId: string): string[] =>
  changes.reduce<string[]>((now, { op, status }) => {
    if (op?.kind !== 'receipt' || status !== 'waiting') return now;
    if (op.act === 'delete') return now.filter((x) => x !== op.id);
    const more = op.act === 'link' ? (op.id === expenseId ? (op.body.attachmentIds as string[]) : []) : op.body.expenseId === expenseId ? [op.id] : [];
    return [...now, ...more.filter((x) => !now.includes(x))];
  }, [...ids]);
/** True until the server knows this group, so nothing about it is asked for. */
export const isUnsent = (changes: readonly QueuedChange[], id: string): boolean => changes.some((c) => c.op?.makes.includes(id) || c.saves.some((s) => s.id === id && s.baseVersion === null));
