import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useEffect, type ReactNode } from 'react';
import { CACHE_MAX_AGE, checkAll, persister, queryClient, queue, reconnect } from './client';
import { OverviewProvider } from './hooks';
import { configureApi, online } from './http';
import { restartLive } from './live';
import { platform } from './platform';
import { startSession } from './session';

/** Not worth keeping: results of one moment, or pages that must be checked with the server. */
const PASSING = new Set(['search', 'invite', 'join-code', 'convert', 'live-split', 'devices', 'explain', 'deleted-groups']);
const persistOptions = {
  persister, maxAge: CACHE_MAX_AGE, buster: '1',
  dehydrateOptions: { shouldDehydrateQuery: (q: { state: { data: unknown }; queryKey: readonly unknown[] }) => q.state.data !== undefined && !PASSING.has(String(q.queryKey[0])) },
};
let started = false;
const ASLEEP = 90_000;

export function DataProvider({ apiUrl, children }: { apiUrl: string; children: ReactNode }) {
  configureApi(apiUrl);
  useEffect(() => {
    // The clock of an app that is asleep stands still, which is how a long sleep is noticed.
    let seen = Date.now();
    const look = () => {
      if (Date.now() - seen > ASLEEP) restartLive();
      seen = Date.now();
    };
    const timer = setInterval(look, 10_000);
    const off = platform.onConnection((network) => {
      look();
      // Coming back to the app needs no request of its own while all is well.
      if (network || !online.get() || queue.items.get().length) void reconnect();
    });
    return () => { clearInterval(timer); off(); };
  }, []);
  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions} onSuccess={() => {
      if (started) return;
      started = true;
      // Saved data is shown at once, but every screen checks it with the server, however recent it is.
      checkAll('none');
      void startSession();
    }}>
      <OverviewProvider>{children}</OverviewProvider>
    </PersistQueryClientProvider>
  );
}
