import { describe, expect, it, vi } from 'vitest';
import { entriesWith, khatasWith, type KhataEntryWire, type KhataWire } from '../src/data/khata-ops';
import { callOf, isUnsent, type Op } from '../src/data/ops';
import { ChangeQueue, type QueuedChange } from '../src/data/queue';
import { OfflineError } from '../src/data/http';
import { newsTarget } from '../src/components/news';

vi.mock('../src/data/platform', () => ({ platform: { isWeb: true } }));
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [K, E, F] = [id(1), id(2), id(3)];
const d = new Date();
const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const khata: KhataWire = { id: K, name: 'Sunita', kind: 'maid', phone: null, note: null, currency: 'INR', keepsBalance: true, monthlyMinor: null, nextDueOn: null, archivedAt: null, updatedAt: '', version: 1, balanceMinor: '1000', monthMinor: '200' };
const row: KhataEntryWire = { id: E, khataId: K, kind: 'paid', amountMinor: '200', occurredOn: today, note: null, auto: false, counted: true, createdAt: '2026-01-01T00:00:00.000Z', version: 1 };
const op = (o: Partial<Op> & Pick<Op, 'kind' | 'id'>): Op => ({ act: 'save', groupId: null, version: null, isNew: false, makes: [], name: 'Sunita', body: {}, ...o });
const add = (entry: string, kind: string, amountMinor: string, over: object = {}) => op({ kind: 'khata-entry', id: entry, isNew: true, body: { khataId: K, kind, amountMinor, occurredOn: today, note: null, counted: true, was: null, ...over } });
const wait = (...ops: Op[]) => ops.map((x, i) => ({ id: `c${i}`, type: 'op', op: x, status: 'waiting', createdAt: new Date().toISOString(), expenseIds: [], groupIds: [], saves: [] }) as unknown as QueuedChange);
const totals = (list: KhataWire[]) => list.map((k) => [k.balanceMinor, k.monthMinor]);

describe('a khata without a connection', () => {
  it('moves the totals with an entry that is added, changed and deleted', () => {
    const was = { kind: 'paid', amountMinor: '200', occurredOn: today, counted: true };
    expect(totals(khatasWith([khata], wait(add(F, 'paid', '300'))))).toEqual([['700', '500']]);
    expect(totals(khatasWith([khata], wait(add(F, 'due', '300'))))).toEqual([['1300', '200']]);
    expect(totals(khatasWith([khata], wait(add(F, 'received', '50'))))).toEqual([['1050', '150']]);
    expect(totals(khatasWith([khata], wait(add(F, 'paid', '300', { occurredOn: '2020-01-01' }))))).toEqual([['700', '200']]);
    expect(totals(khatasWith([khata], wait(add(F, 'paid', '300', { counted: false }))))).toEqual([['1000', '500']]);
    const edit = { ...add(E, 'paid', '500', { was }), isNew: false, version: 1 };
    const gone = op({ kind: 'khata-entry', act: 'delete', id: E, version: 0, body: { khataId: K, was: { ...was, amountMinor: '500' } } });
    expect(totals(khatasWith([khata], wait(edit)))).toEqual([['700', '500']]);
    expect(totals(khatasWith([khata], wait(edit, gone)))).toEqual([['1200', '0']]);
    expect(entriesWith([row], wait(edit), K)).toMatchObject([{ id: E, amountMinor: '500', auto: false }]);
    expect(entriesWith([row], wait(edit, gone), K)).toEqual([]);
    expect(entriesWith([row], wait(add(F, 'paid', '1')), id(9))).toEqual([row]);
  });
  it('shows a new one with its entries, and sends both in order without what only the app needs', async () => {
    let up = false;
    const sent: string[] = [];
    let n = 0;
    const q = new ChangeQueue({ load: async () => null, persist: async () => {}, online: () => up, onSynced: () => {}, newId: () => `c${++n}`, send: async (c) => { if (!up) throw new OfflineError(); sent.push(`${c.op!.kind}.${c.op!.act}`); return { records: [] }; } });
    const { id: _i, balanceMinor: _b, monthMinor: _m, archivedAt: _a, updatedAt: _u, version: _v, ...body } = khata;
    const made = op({ kind: 'khata', id: K, isNew: true, makes: [K], body: { ...body, archived: false } });
    await q.add({ type: 'op', op: made, expenseIds: [], groupIds: [] });
    await q.add({ type: 'op', op: add(E, 'due', '700'), expenseIds: [], groupIds: [] });
    expect(isUnsent(q.items.get(), K)).toBe(true);
    expect(khatasWith([], q.items.get())).toMatchObject([{ name: 'Sunita', balanceMinor: '700', monthMinor: '0', version: 0 }]);
    up = true;
    await q.flush();
    expect(sent).toEqual(['khata.save', 'khata-entry.save']);
    const call = callOf(add(E, 'due', '700'));
    expect([call.method, call.path, JSON.parse(JSON.stringify(call.body))]).toEqual(['PUT', `/v1/khata-entries/${E}`, { khataId: K, kind: 'due', amountMinor: '700', occurredOn: today, note: null, baseVersion: null }]);
  });
  it('opens from its notification', () => expect(newsTarget({ entityType: 'khata', entityId: K, groupId: null })).toBe(`/khata/${K}`));
});
