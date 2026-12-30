import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { CrashGuardQuiet } from './quiet';
import { Support } from './support';

/** Wraps the app with the CodeImplants services. Only the support contact is needed at once; the rest waits for the first page. */
export function Services({ children }: { children: ReactNode }) {
  const [Watchers, setWatchers] = useState<ComponentType | null>(null);
  useEffect(() => {
    const t = setTimeout(() => void import('./watchers').then((m) => setWatchers(() => m.default)).catch(() => {}), 1000);
    return () => clearTimeout(t);
  }, []);
  return <Support>{children}{Watchers ? <CrashGuardQuiet><Watchers /></CrashGuardQuiet> : null}</Support>;
}
