import { CommonActions, createNavigationContainerRef, StackActions, useFocusEffect, useIsFocused, usePreventRemove as usePrevent, useRoute, type LinkingOptions, type NavigationAction, type ParamListBase } from '@react-navigation/native';
import { APP_SCHEME } from '@app/contract';
import { Store, useStore } from '@app/data/store';
import { useCallback } from 'react';
import { useBackCloses } from '@/ui/back-closes';
import { routes, NOT_FOUND } from './routes';
import { createMatcher, focused, TABS, type Params } from './match';

/**
 * Addresses for navigation: `router.push('/group/123')`. It works like the router of the app this UI comes from, on top
 * of React Navigation.
 */
export type Href = string;
export { routes };
export const matcher = createMatcher(routes, NOT_FOUND);
export const navigation = createNavigationContainerRef<ParamListBase>();

const place = new Store<{ path: string; params: Params; name: string }>({ path: '/', params: {}, name: 'Home' });
/** Called when the page in front changes. */
export function syncPlace(): void {
  const f = focused(navigation.getRootState());
  if (!f) return;
  const now = matcher.href(f.name, f.params);
  const old = place.get();
  if (matcher.href(old.name, old.params) !== now || old.name !== f.name) place.set({ path: now.split('?')[0]!, params: f.params, name: f.name });
}
export const onPlace = (listener: (p: { path: string; name: string }) => void) => place.subscribe(() => listener(place.get()));
export const currentPlace = () => place.get();
export const usePathname = (): string => useStore(place).path;
export const useScreenName = (): string => useStore(place).name;
export const useGlobalSearchParams = <T extends Params>(): T => useStore(place).params as T;
export const useLocalSearchParams = <T extends Params>(): T => (useRoute().params ?? {}) as T;

const target = (href: Href): { name: string; params: object } => {
  const { route, params } = matcher.match(href);
  return route.tab ? { name: TABS, params: { screen: route.name, params } } : { name: route.name, params };
};
const send = (action: NavigationAction) => { if (navigation.isReady()) navigation.dispatch(action); };
const popTo = (href: Href) => { const t = target(href); send(StackActions.popTo(t.name, t.params)); };
const router = {
  push(href: Href): void {
    const t = target(href);
    send(t.name === TABS ? CommonActions.navigate({ ...t, pop: true } as never) : StackActions.push(t.name, t.params));
  },
  /** Goes to the page, or back to it when it is already in front. */
  navigate(href: Href): void {
    const t = target(href);
    if (t.name === TABS) return popTo(href);
    const now = place.get();
    if (matcher.href(now.name, now.params).split('?')[0] === href.split('?')[0]) return;
    send(StackActions.push(t.name, t.params));
  },
  replace(href: Href): void {
    const t = target(href);
    if (t.name === TABS) return popTo(href);
    send(StackActions.replace(t.name, t.params));
  },
  /** Back to the page if it is open below, or in place of this one. */
  dismissTo: popTo,
  /** After signing in: back to the page somebody was sent away from, or straight to it with the main page below. */
  enter(href: Href): void {
    const t = target(href);
    const s = navigation.isReady() ? navigation.getRootState() : undefined;
    const below = s?.routes.some((r, i) => i < s.index && r.name === t.name && (t.name === TABS || matcher.href(r.name, (r.params ?? {}) as Params) === href));
    if (below) return popTo(href);
    if (navigation.isReady()) navigation.reset(stateFromPath(href) as never);
  },
  back: (): void => { if (navigation.canGoBack()) navigation.goBack(); },
  canGoBack: (): boolean => {
    const s = navigation.isReady() ? navigation.getRootState() : undefined;
    return !!s && s.routes.length > 1;
  },
  setParams(params: Params): void {
    // The page in front may be inside the tabs, so go down to it. Its parent would ignore the change.
    type Level = { index?: number; routes: readonly { key?: string; state?: Level }[] };
    let level: Level | undefined = navigation.getRootState() as Level | undefined;
    let key: string | undefined;
    while (level) {
      const r: Level['routes'][number] | undefined = level.routes[level.index ?? level.routes.length - 1];
      key = r?.key ?? key;
      level = r?.state;
    }
    if (key) send({ ...CommonActions.setParams(params), source: key });
  },
};
export type Router = typeof router;
export const useRouter = (): Router => router;

export function Redirect({ href }: { href: Href }) {
  useFocusEffect(useCallback(() => router.replace(href), [href]));
  return null;
}
/** Asks before a page with unsaved changes closes. `repeat` closes it after all. */
export function usePreventRemove(on: boolean, ask: (p: { repeat: () => void }) => void): void {
  usePrevent(on, ({ data }) => ask({ repeat: () => send(data.action) }));
  // A browser would already have left the page's address by the time it is asked, and the next Back would leave the app.
  const front = useIsFocused();
  useBackCloses(on && front, router.back, true);
}
export { useFocusEffect, useIsFocused };

/** A page opened from a link gets the main page below it, so Back always leads somewhere. */
export function stateFromPath(address: string) {
  // The history of a group used to be part of the Activity page.
  const path = address.replace(/^\/?activity\?(?:.*&)?group=([^&#]+).*$/, '/group/$1/history');
  const { route, params } = matcher.match(path);
  if (route.tab) return { routes: [{ name: TABS, state: { index: 0, routes: [{ name: route.name, params }] } }] };
  const page = { name: route.name, params, path };
  return { routes: route.open ? [page] : [{ name: TABS }, page] };
}
export const linking: LinkingOptions<ParamListBase> = {
  prefixes: [`${APP_SCHEME}://`, 'https://*', 'http://*'],
  getStateFromPath: stateFromPath,
  getPathFromState: (state) => { const f = focused(state as never); return f ? matcher.href(f.name, f.params) : '/'; },
};
