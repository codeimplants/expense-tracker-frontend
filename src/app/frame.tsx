import { useSession } from '@app/data';
import { matcher, useGlobalSearchParams, usePathname, useRouter, useScreenName } from '@app/nav';
import { ToastSpot, useColors, useWide } from '@app/ui';
import { useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import { isWeb } from '@/components/device';
import { SettingsSheet } from '@/components/settings-sheet';
import { Sidebar } from '@/components/sidebar';
import { TAB_OF, TabBar } from '@/components/tab-bar';

/** `n` starts an expense and `/` searches, unless someone is typing or a dialog is open. */
function useShortcuts(on: boolean) {
  const router = useRouter();
  const path = usePathname();
  const { id, key } = useGlobalSearchParams<{ id?: string; key?: string }>();
  const now = useRef({ on, path, id, key });
  useEffect(() => { now.current = { on, path, id, key }; });
  useEffect(() => {
    if (!isWeb) return;
    const press = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const at = now.current;
      if (!at.on || e.ctrlKey || e.metaKey || e.altKey || t?.closest('input, textarea, [contenteditable]') || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (e.key === 'n' && !at.path.startsWith('/expense/new')) {
        e.preventDefault();
        router.push(at.path.startsWith('/group/') && at.id ? `/expense/new?group=${at.id}` : at.path.startsWith('/friend/') && at.key ? `/expense/new?person=${encodeURIComponent(at.key)}` : '/expense/new');
      }
      if (e.key === '/') {
        e.preventDefault();
        router.push('/search');
      }
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [router]);
}
/** Around every page of the app, but not around sign-in or shared links: a side menu on wide screens, a bar at the bottom of phones. */
export function Frame({ children }: { children: ReactNode }) {
  const c = useColors();
  const wide = useWide();
  const name = useScreenName();
  const inside = useSession().status === 'signedIn' && !matcher.byName.get(name)?.open;
  const front = TAB_OF[name];
  useShortcuts(inside);
  // The page stays in the same place of the tree, so resizing the window never loses what someone typed.
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
      {wide && inside ? <Sidebar key="side" /> : null}
      <View key="page" style={{ flex: 1, minWidth: 0 }}>
        <View key="body" style={{ flex: 1, overflow: 'hidden' }}>{children}<ToastSpot tabs={!wide && inside && !!front} /></View>
        {!wide && inside && front ? <TabBar key="bar" front={front} /> : null}
      </View>
      {inside ? <SettingsSheet key="settings" /> : null}
    </View>
  );
}
