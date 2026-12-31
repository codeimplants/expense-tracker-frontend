import type { SaveExpense, Wire } from '@app/contract';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiFailure, OfflineError } from '../src/data/http';
import { applyOps, type Op } from '../src/data/ops';
import { ChangeQueue, type QueuedChange, type Sent } from '../src/data/queue';

vi.mock('../src/data/platform', () => ({ platform: { isWeb: true } }));

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [GROUP, ME, ASHA, EXPENSE, NOTE] = [id(1), id(2), id(3), id(4), id(5)] as [string, string, string, string, string];
const op = (o: Partial<Op> & Pick<Op, 'kind' | 'id'>): Op => ({ act: 'save', groupId: GROUP, version: null, isNew: false, makes: [], name: '', body: {}, ...o });
const newGroup = op({ kind: 'group', id: GROUP, groupId: null, isNew: true, makes: [GROUP, ME, ASHA], name: 'Goa', body: { name: 'Goa', currency: 'INR', myMemberId: ME, members: [{ id: ASHA, name: 'Asha' }] } });
const expense = { id: EXPENSE, groupId: GROUP, baseVersion: null, payers: [{ memberId: ME, amountMinor: '100' }], shares: [{ memberId: ASHA, amountMinor: '100' }] } as unknown as Wire<SaveExpense>;

let up: boolean;
let sent: string[];
let saved: string | null;
let answer: (c: QueuedChange) => Sent;
let next: number;
const make = () => new ChangeQueue({
  load: async () => saved, persist: async (text) => { saved = text; }, online: () => up, onSynced: () => {}, newId: () => `change${++next}`,
  send: async (c) => { if (!up) throw new OfflineError(); sent.push(c.op ? `${c.op.kind}.${c.op.act}@${c.op.version}` : c.type); return answer(c); },
});
beforeEach(() => { [up, sent, saved, next] = [true, [], null, 0]; answer = () => ({ records: [] }); });

describe('without a connection', () => {
  it('keeps a new group and its expense, through a restart, and sends both in order afterwards', async () => {
    up = false;
    const q = make();
    expect((await q.add({ type: 'op', op: newGroup, expenseIds: [], groupIds: [GROUP] })).state).toBe('waiting');
    expect((await q.add({ type: 'save', saves: [expense], expenseIds: [EXPENSE], groupIds: [GROUP] })).state).toBe('waiting');
    expect(sent).toEqual([]);
    const later = make();
    await later.restore();
    expect(later.items.get()).toHaveLength(2);
    up = true;
    await later.flush();
    expect(sent).toEqual(['group.save@null', 'save']);
    expect(later.items.get()).toEqual([]);
    expect(saved).toBe('[]');
  });
  it('shows the new group with its people before the server has it', async () => {
    up = false;
    const q = make();
    await q.add({ type: 'op', op: newGroup, expenseIds: [], groupIds: [GROUP] });
    const shown = applyOps({ groups: [], friends: [] } as unknown as Parameters<typeof applyOps>[0], q.items.get(), { userId: id(9), name: 'Me' });
    expect(shown.groups.map((g) => [g.name, g.members.map((m) => m.name)])).toEqual([['Goa', ['Me', 'Asha']]]);
  });
  it('shows a picture for a new group at once, and sends it after the group', async () => {
    up = false;
    const q = make();
    const photo = op({ kind: 'photo', id: NOTE, isNew: true, makes: [NOTE], name: 'Goa', body: { mime: 'image/jpeg' } });
    await q.add({ type: 'op', op: newGroup, expenseIds: [], groupIds: [GROUP] });
    await q.add({ type: 'op', op: photo, expenseIds: [], groupIds: [GROUP] });
    const shown = () => applyOps({ groups: [], friends: [] } as unknown as Parameters<typeof applyOps>[0], q.items.get(), { userId: id(9), name: 'Me' }).groups[0]!.photoId;
    expect(shown()).toBe(NOTE);
    await q.add({ type: 'op', op: op({ kind: 'photo', act: 'delete', id: NOTE }), expenseIds: [], groupIds: [GROUP] });
    expect(shown()).toBeNull();
    up = true;
    await q.flush();
    expect(sent).toEqual(['group.save@null', 'photo.save@null', 'photo.delete@null']);
  });
  it('archives a group at once for yourself, and an edit after it leaves the archive alone', async () => {
    up = false;
    const q = make();
    await q.add({ type: 'op', op: newGroup, expenseIds: [], groupIds: [GROUP] });
    await q.add({ type: 'op', op: op({ kind: 'archive', id: GROUP, body: { archived: true } }), expenseIds: [], groupIds: [GROUP] });
    await q.add({ type: 'op', op: op({ kind: 'group', id: GROUP, groupId: null, version: 0, body: { name: 'Goa 2' } }), expenseIds: [], groupIds: [GROUP] });
    const shown = () => applyOps({ groups: [], friends: [] } as unknown as Parameters<typeof applyOps>[0], q.items.get(), { userId: id(9), name: 'Me' }).groups[0]!;
    expect([shown().name, shown().archivedAt !== null]).toEqual(['Goa 2', true]);
    await q.add({ type: 'op', op: op({ kind: 'archive', id: GROUP, body: { archived: false } }), expenseIds: [], groupIds: [GROUP] });
    expect(shown().archivedAt).toBeNull();
    up = true;
    await q.flush();
    expect(sent).toEqual(['group.save@null', 'archive.save@null', 'group.save@0', 'archive.save@null']);
  });
  it('gives a second edit the version that the first one got', async () => {
    up = false;
    const q = make();
    await q.add({ type: 'op', op: op({ kind: 'note', id: NOTE, version: 3, body: { title: 'a' } }), expenseIds: [], groupIds: [GROUP] });
    await q.add({ type: 'op', op: op({ kind: 'note', id: NOTE, version: 0, body: { title: 'b' } }), expenseIds: [], groupIds: [GROUP] });
    up = true;
    answer = (c) => ({ records: [], answer: { version: (c.op?.version ?? 0) + 1 } });
    await q.flush();
    expect(sent).toEqual(['note.save@3', 'note.save@4']);
  });
});
describe('a change that the server refuses', () => {
  const refuse = (what: string) => { answer = (c) => { if ((c.op ? c.op.kind : c.type) === what) throw new ApiFailure(422, 'invalid', 'No'); return { records: [] }; }; };
  it('holds back only what is built on it', async () => {
    up = false;
    const q = make();
    await q.add({ type: 'op', op: newGroup, expenseIds: [], groupIds: [GROUP] });
    await q.add({ type: 'save', saves: [expense], expenseIds: [EXPENSE], groupIds: [GROUP] });
    await q.add({ type: 'op', op: op({ kind: 'profile', id: 'me', groupId: null }), expenseIds: [], groupIds: [] });
    up = true;
    refuse('group');
    await q.flush();
    expect(sent).toEqual(['group.save@null', 'profile.save@null']);
    expect(q.items.get().map((c) => c.status)).toEqual(['failed', 'waiting']);
    await q.discard(q.items.get()[0]!.id);
    expect(q.items.get()).toEqual([]);
  });
});
it('does not take its own saved change for somebody else’s when the answer was lost', async () => {
  const q = make();
  answer = () => { throw new ApiFailure(409, 'stale_version', 'Changed', { current: { id: NOTE, version: 4, title: 'a' } }); };
  const o = await q.add({ type: 'op', op: op({ kind: 'note', id: NOTE, version: 3, body: { title: 'a' } }), expenseIds: [], groupIds: [GROUP] });
  expect(o.state).toBe('synced');
});
it('says so when somebody else really changed it', async () => {
  const q = make();
  answer = () => { throw new ApiFailure(409, 'stale_version', 'Changed', { current: { id: NOTE, version: 4, title: 'theirs' } }); };
  const o = await q.add({ type: 'op', op: op({ kind: 'note', id: NOTE, version: 3, body: { title: 'a' } }), expenseIds: [], groupIds: [GROUP] });
  expect([o.state, q.items.get()[0]?.status]).toEqual(['failed', 'failed']);
});
