import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import type { KeyValue } from './platform.types';

type Saved = PersistedClient['clientState']['queries'][number];
const PREFIX = 'q:';
const META = 'cache-meta';
/** Long lists keep their first pages, so opening the app never means reading a whole history. */
export const KEEP_PAGES = 2;

/** A failed refresh must not cost the device its saved copy, so data is stored as good data even when the last request failed. */
export function tidy(q: Saved): Saved {
  const data = q.state.data as { pages?: unknown[]; pageParams?: unknown[] } | undefined;
  const state = q.state.status === 'error' ? { ...q.state, status: 'success' as const, error: null, fetchFailureCount: 0, fetchFailureReason: null } : q.state;
  if (!data?.pages || data.pages.length <= KEEP_PAGES) return { ...q, state };
  return { ...q, state: { ...state, data: { pages: data.pages.slice(0, KEEP_PAGES), pageParams: data.pageParams!.slice(0, KEEP_PAGES) } } };
}

/**
 * Saves each query on its own, and only when it changed. The usual way writes the whole cache as one text after every
 * change, which gets slower with every group a person opens.
 */
export function createPersister(store: KeyValue, waitMs = 800): Persister & { flush(): Promise<void> } {
  const written = new Map<string, number>();
  let latest: PersistedClient | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let writing: Promise<void> = Promise.resolve();
  const write = async () => {
    const client = latest;
    if (!client) return;
    const now = new Set<string>();
    for (const q of client.clientState.queries) {
      now.add(q.queryHash);
      if (written.get(q.queryHash) === q.state.dataUpdatedAt) continue;
      await store.set(PREFIX + q.queryHash, JSON.stringify(tidy(q)));
      written.set(q.queryHash, q.state.dataUpdatedAt);
    }
    for (const hash of [...written.keys()]) {
      if (now.has(hash)) continue;
      await store.remove(PREFIX + hash);
      written.delete(hash);
    }
    await store.set(META, JSON.stringify({ timestamp: client.timestamp, buster: client.buster }));
  };
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    // A full disk or a private window must not stop the app.
    writing = writing.then(write).catch(() => {});
    return writing;
  };
  return {
    persistClient: (client) => {
      latest = client;
      timer ??= setTimeout(() => void flush(), waitMs);
    },
    restoreClient: async () => {
      const text = await store.get(META).catch(() => null);
      if (!text) return undefined;
      const queries: Saved[] = [];
      for (const key of await store.keys(PREFIX)) {
        const saved = await store.get(key);
        if (!saved) continue;
        try {
          const q = JSON.parse(saved) as Saved;
          queries.push(q);
          written.set(q.queryHash, q.state.dataUpdatedAt);
        } catch {
          await store.remove(key);
        }
      }
      return { ...(JSON.parse(text) as { timestamp: number; buster: string }), clientState: { queries, mutations: [] } };
    },
    removeClient: async () => {
      if (timer) clearTimeout(timer);
      timer = null;
      latest = null;
      await writing;
      written.clear();
      for (const key of await store.keys(PREFIX)) await store.remove(key);
      await store.remove(META);
    },
    flush,
  };
}
