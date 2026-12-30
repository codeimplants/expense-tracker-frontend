/** Turns addresses into screens and back. The same addresses work in the browser, in links and inside the app. */
export type Params = Record<string, string | undefined>;
export interface Route {
  name: string;
  path: string;
  /** Can be opened without signing in. */
  open?: boolean;
  /** One of the pages of the bottom bar. */
  tab?: boolean;
}
export const TABS = 'Tabs';
const parts = (path: string) => path.split('/').filter(Boolean);
const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

export function createMatcher(routes: readonly Route[], notFound: string) {
  // Fixed words win over `:id`, so /group/new is not a group called "new".
  const sorted = routes.map((r) => ({ r, p: parts(r.path) })).sort((a, b) => a.p.filter((x) => x.startsWith(':')).length - b.p.filter((x) => x.startsWith(':')).length);
  const byName = new Map(routes.map((r) => [r.name, r]));
  return {
    byName,
    match(href: string): { route: Route; params: Params } {
      const [path = '', search = ''] = href.replace(/#.*$/, '').split('?');
      const at = parts(path);
      const params: Params = {};
      for (const pair of search.split('&').filter(Boolean)) {
        const eq = pair.indexOf('=');
        params[decode(eq < 0 ? pair : pair.slice(0, eq))] = eq < 0 ? '' : decode(pair.slice(eq + 1).replace(/\+/g, ' '));
      }
      for (const { r, p } of sorted) {
        if (p.length !== at.length || !p.every((x, i) => x.startsWith(':') || x === at[i])) continue;
        p.forEach((x, i) => { if (x.startsWith(':')) params[x.slice(1)] = decode(at[i]!); });
        return { route: r, params };
      }
      return { route: byName.get(notFound)!, params: { from: path } };
    },
    href(name: string, params: Params = {}): string {
      const route = byName.get(name);
      if (!route) return '/';
      if (name === notFound) return params.from ?? '/';
      const used = new Set<string>();
      const path = parts(route.path).map((x) => { if (!x.startsWith(':')) return x; used.add(x.slice(1)); return encodeURIComponent(params[x.slice(1)] ?? ''); }).join('/');
      const rest = Object.entries(params).filter(([k, v]) => !used.has(k) && v !== undefined && typeof v === 'string').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v!)}`).join('&');
      return `/${path}${rest ? `?${rest}` : ''}`;
    },
  };
}
export type Matcher = ReturnType<typeof createMatcher>;

interface State {
  index?: number;
  routes: readonly { name: string; key?: string; params?: object; state?: State }[];
}
/** The page in front: the last one of the stack, or the chosen tab. */
export function focused(state: State | undefined): { name: string; params: Params } | null {
  const r = state?.routes[state.index ?? state.routes.length - 1];
  if (!r) return null;
  if (r.state) return focused(r.state) ?? { name: r.name, params: {} };
  const p = (r.params ?? {}) as Params & { screen?: string; params?: Params };
  if (r.name === TABS) return { name: p.screen ?? 'Home', params: p.params ?? {} };
  return { name: r.name, params: p };
}
