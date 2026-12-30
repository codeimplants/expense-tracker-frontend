import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useEffect, type ReactNode } from 'react';
import { CACHE_MAX_AGE, persister, queryClient, reconnect } from './client';
import { OverviewProvider } from './hooks';
import { configureApi } from './http';
import { platform } from './platform';
import { startSession } from './session';

/** Not worth keeping: results of one moment, or pages that must be checked with the server. */
const PASSING = new Set(['search', 'invite', 'join-code', 'convert', 'live-split', 'devices', 'explain', 'deleted-groups']);
const persistOptions = {
  persister, maxAge: CACHE_MAX_AGE, buster: '1',
  dehydrateOptions: { shouldDehydrateQuery: (q: { state: { data: unknown }; queryKey: readonly unknown[] }) => q.state.data !== undefined && !PASSING.has(String(q.queryKey[0])) },
};
let started = false;

export function DataProvider({ apiUrl, children }: { apiUrl: string; children: ReactNode }) {
  configureApi(apiUrl);
  useEffect(() => platform.onConnection(() => void reconnect()), []);
  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions} onSuccess={() => {
      if (started) return;
      started = true;
      // Saved data is shown at once, but every screen checks it with the server, however recent it is.
      void queryClient.invalidateQueries({ refetchType: 'none' });
      void startSession();
    }}>
      <OverviewProvider>{children}</OverviewProvider>
    </PersistQueryClientProvider>
  );
}
