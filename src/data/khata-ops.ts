import type { Khata, KhataEntry, KhataEntryKind, SaveKhata, SaveKhataEntry, Wire } from '@app/contract';
import type { Op } from './ops';
import type { QueuedChange } from './queue';

export type KhataWire = Wire<Khata>;
export type KhataEntryWire = Wire<KhataEntry>;
/** The part of an entry that moves the totals. */
export interface Counts { kind: KhataEntryKind; amountMinor: string; occurredOn: string; counted: boolean }

const localMonth = (at: string): string => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
function effect(e: Counts | null | undefined, month: string): { balance: bigint; month: bigint } {
  if (!e) return { balance: 0n, month: 0n };
  const amount = BigInt(e.amountMinor);
  return {
    balance: !e.counted ? 0n : e.kind === 'paid' ? -amount : amount,
    month: e.kind === 'due' || !e.occurredOn.startsWith(month) ? 0n : e.kind === 'paid' ? amount : -amount,
  };
}
/** A change of a khata, or of an entry in one, laid over the list of khatas. The totals move with the entry. */
export function applyToKhatas(rows: readonly KhataWire[], op: Op, at: string): KhataWire[] {
  if (op.kind === 'khata-entry') {
    const { khataId, was, ...now } = op.body as unknown as Counts & { khataId: string; was: Counts | null };
    // The month it is now. The change may have waited since the last one.
    const month = localMonth(new Date().toISOString());
    const [before, after] = [effect(was, month), effect(op.act === 'delete' ? null : now, month)];
    return rows.map((k) => (k.id !== khataId ? k : { ...k, balanceMinor: String(BigInt(k.balanceMinor) + after.balance - before.balance), monthMinor: String(BigInt(k.monthMinor) + after.month - before.month) }));
  }
  if (op.act === 'delete') return rows.filter((k) => k.id !== op.id);
  // What was in it is only known to the server.
  if (op.act !== 'save') return [...rows];
  const { archived, baseVersion: _b, ...fields } = op.body as unknown as Wire<SaveKhata>;
  const old = rows.find((k) => k.id === op.id);
  const next: KhataWire = { balanceMinor: '0', monthMinor: '0', ...old, ...fields, id: op.id, archivedAt: archived ? old?.archivedAt ?? at : null, updatedAt: at, version: op.version ?? 0 };
  return old ? rows.map((k) => (k === old ? next : k)) : [...rows, next];
}
const newestFirst = (a: KhataEntryWire, b: KhataEntryWire) => (a.occurredOn !== b.occurredOn ? (a.occurredOn < b.occurredOn ? 1 : -1) : a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0);
export function applyToEntries(rows: readonly KhataEntryWire[], op: Op, at: string): KhataEntryWire[] {
  if (op.act === 'delete') return rows.filter((e) => e.id !== op.id);
  const { was: _w, baseVersion: _b, ...fields } = op.body as unknown as Wire<SaveKhataEntry> & { was: Counts | null; counted: boolean };
  const old = rows.find((e) => e.id === op.id);
  return [...rows.filter((e) => e !== old), { auto: false, createdAt: at, ...old, ...fields, id: op.id, version: op.version ?? 0 }].sort(newestFirst);
}
const waits = (c: QueuedChange): c is QueuedChange & { op: Op } => !!c.op && c.status === 'waiting';
export const khatasWith = (rows: readonly KhataWire[], changes: readonly QueuedChange[]): KhataWire[] =>
  changes.reduce<KhataWire[]>((now, c) => (waits(c) && (c.op.kind === 'khata' || c.op.kind === 'khata-entry') ? applyToKhatas(now, c.op, c.createdAt) : now), rows as KhataWire[]);
export const entriesWith = (rows: readonly KhataEntryWire[], changes: readonly QueuedChange[], khataId: string): KhataEntryWire[] =>
  changes.reduce<KhataEntryWire[]>((now, c) => (waits(c) && c.op.kind === 'khata-entry' && c.op.body.khataId === khataId ? applyToEntries(now, c.op, c.createdAt) : now), rows as KhataEntryWire[]);
