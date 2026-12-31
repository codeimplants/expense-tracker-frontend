import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { compare, followOverview, live, staleTime, trimLists } from '../src/data/fresh';

const page = (changedAt?: string | null) => ({ expenses: [], next: null, ...(changedAt === undefined ? {} : { changedAt }) });
const list = (...marks: (string | undefined)[]) => ({ pages: marks.map((m) => page(m)), pageParams: marks.map((_, i) => String(i)) });
let client: QueryClient;
let off: () => void;
beforeEach(() => { client = new QueryClient(); off = followOverview(client); live.set(false); });
afterEach(() => { off(); client.clear(); });
const overview = (marks: Record<string, string | undefined>) => client.fetchQuery({ queryKey: ['overview'], staleTime: 0, queryFn: async () => ({ groups: Object.entries(marks).map(([id, changedAt]) => ({ id, changedAt })) }) }).then(() => Promise.resolve());
const old = (id: string) => client.getQueryState(['expenses', id])!.isInvalidated;

it('compares the marks of a list and its group', () => {
  expect(compare(page('5'), { changedAt: '5' })).toBe('same');
  expect(compare(page('5'), { changedAt: '6' })).toBe('old');
  expect(compare(page('6'), { changedAt: '5' })).toBe('later');
  expect(compare(page(null), { changedAt: null })).toBe('same');
  expect(compare(page(), {})).toBe('old');
  expect(compare(undefined, { changedAt: '5' })).toBe('old');
});
it('asks again only for the lists of groups that changed', async () => {
  const load = vi.fn(async () => list('7'));
  for (const id of ['a', 'b', 'c']) client.setQueryData(['expenses', id], list('5'));
  const stop = new QueryObserver(client, { queryKey: ['expenses', 'b'], queryFn: load, staleTime: Infinity }).subscribe(() => {});
  await overview({ a: '5', b: '7', c: undefined });
  await vi.waitFor(() => expect(client.getQueryState(['expenses', 'b'])!.fetchStatus).toBe('idle'));
  expect(load).toHaveBeenCalledTimes(1);
  expect([old('a'), old('b'), old('c')]).toEqual([false, false, true]);
  stop();
});
it('checks a list half a day old even without a change', async () => {
  client.setQueryData(['expenses', 'a'], list('5'), { updatedAt: Date.now() - 13 * 3600_000 });
  await overview({ a: '5' });
  expect(old('a')).toBe(true);
});
it('notices a list that was read before the overview but arrives after it', async () => {
  await overview({ a: '7' });
  await client.fetchQuery({ queryKey: ['expenses', 'a'], queryFn: async () => list('5') });
  await Promise.resolve();
  expect(old('a')).toBe(true);
});
it('keeps what the server announces for longer, but only while it is listening', () => {
  expect(staleTime({ queryKey: ['overview'] })).toBe(15_000);
  live.set(true);
  expect([staleTime({ queryKey: ['overview'] }), staleTime({ queryKey: ['devices'] })]).toEqual([300_000, 15_000]);
});
it('drops the older pages of a list nobody has open', () => {
  client.setQueryData(['expenses', 'a'], list('5', undefined, undefined));
  trimLists(client, 'a');
  expect((client.getQueryData(['expenses', 'a']) as { pages: unknown[] }).pages).toHaveLength(1);
});
