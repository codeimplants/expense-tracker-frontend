import { zKhata, zKhataEntry, type Khata, type KhataEntry, type KhataKind, type SaveKhata, type SaveKhataEntry } from '@app/contract';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useOnScreen } from '@/nav/on-screen';
import { queue } from './client';
import type { Loaded } from './hooks';
import { request } from './http';
import { entriesWith, khatasWith, type KhataEntryWire, type KhataWire } from './khata-ops';
import { isUnsent } from './ops';
import { perform } from './perform';
import { useStore } from './store';

/** Your own khatas, with what still waits on this device. Nobody else sees them. */
export function useKhatas(): Loaded<Khata[]> {
  const changes = useStore(queue.items);
  const q = useQuery({ queryKey: ['khatas'], queryFn: () => request<KhataWire[]>('GET', '/v1/khatas'), subscribed: useOnScreen() });
  const data = useMemo(() => q.data && khatasWith(q.data, changes).map((k) => zKhata.parse(k)), [q.data, changes]);
  return { data, loading: q.isPending, error: data === undefined ? q.error : null, refreshing: q.isFetching && !q.isPending, refetch: () => void q.refetch() };
}
export function useKhata(id: string): Loaded<Khata | null> {
  const all = useKhatas();
  return { ...all, data: all.data && (all.data.find((k) => k.id === id) ?? null) };
}
export function useKhataEntries(khataId: string): Loaded<KhataEntry[]> {
  const changes = useStore(queue.items);
  // The server has never heard of it, so there is nothing to ask for yet.
  const unsent = isUnsent(changes, khataId);
  const q = useQuery({ queryKey: ['khata-entries', khataId], queryFn: () => request<KhataEntryWire[]>('GET', `/v1/khatas/${khataId}/entries`), enabled: !unsent, subscribed: useOnScreen() });
  const raw = q.data ?? (unsent ? NONE : undefined);
  const data = useMemo(() => raw && entriesWith(raw, changes, khataId).map((e) => zKhataEntry.parse(e)), [raw, changes, khataId]);
  return { data, loading: q.isPending, error: data === undefined ? q.error : null, refreshing: q.isFetching && !q.isPending, refetch: () => void q.refetch() };
}
const NONE: KhataEntryWire[] = [];

const asBody = (v: object): object => JSON.parse(JSON.stringify(v, (_k, x: unknown) => (typeof x === 'bigint' ? String(x) : x))) as object;
export async function saveKhata(id: string, { baseVersion, ...body }: SaveKhata): Promise<void> {
  const isNew = baseVersion === null;
  await perform({ kind: 'khata', id, version: baseVersion, isNew, makes: isNew ? [id] : [], name: body.name, body: asBody(body) });
}
/** The same khata with something changed. */
export const khataWith = (k: Khata, over: Partial<SaveKhata>): SaveKhata => ({
  name: k.name, kind: k.kind, phone: k.phone, note: k.note, currency: k.currency, keepsBalance: k.keepsBalance, monthlyMinor: k.monthlyMinor, nextDueOn: k.nextDueOn, archived: k.archivedAt !== null, baseVersion: k.version, ...over,
});
export async function deleteKhata(k: Khata): Promise<void> {
  await perform({ kind: 'khata', act: 'delete', id: k.id, version: k.version, name: k.name });
}
export interface DeletedKhata { id: string; name: string; kind: KhataKind; deletedAt: string }
export function useDeletedKhatas(): Loaded<DeletedKhata[]> {
  const q = useQuery({ queryKey: ['deleted-khatas'], queryFn: () => request<DeletedKhata[]>('GET', '/v1/khatas/deleted'), subscribed: useOnScreen() });
  return { data: q.data, loading: q.isPending, error: q.data === undefined ? q.error : null, refreshing: q.isFetching && !q.isPending, refetch: () => void q.refetch() };
}
export async function restoreKhata(id: string, name: string): Promise<void> {
  // The deletion never left this device, so taking it back is enough.
  const here = queue.items.get().find((c) => c.op?.kind === 'khata' && c.op.act === 'delete' && c.op.id === id && !queue.isSending(c.id));
  if (here) return queue.discard(here.id);
  await perform({ kind: 'khata', act: 'restore', id, name });
}
const counts = (e: KhataEntry) => ({ kind: e.kind, amountMinor: e.amountMinor, occurredOn: e.occurredOn, counted: e.counted });
export async function saveKhataEntry(k: Khata, id: string, { baseVersion, ...body }: Omit<SaveKhataEntry, 'khataId'>, before: KhataEntry | null): Promise<void> {
  await perform({ kind: 'khata-entry', id, version: baseVersion, isNew: baseVersion === null, name: k.name, body: asBody({ ...body, khataId: k.id, counted: before?.counted ?? k.keepsBalance, was: before && counts(before) }) });
}
export async function deleteKhataEntry(k: Khata, e: KhataEntry): Promise<void> {
  await perform({ kind: 'khata-entry', act: 'delete', id: e.id, version: e.version, name: k.name, body: asBody({ khataId: k.id, was: counts(e) }) });
}
