import type { ReactNode } from 'react';

/** Phones have their own pull to refresh, which the lists use directly. */
export const Pull = ({ children }: { refresh?: { busy: boolean; run: () => void } | undefined; children: ReactNode }) => <>{children}</>;
