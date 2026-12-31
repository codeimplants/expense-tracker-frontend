import type { Session } from '@app/contract';
import { t } from '@/i18n';
import { fromServer } from '@/i18n/server';
import { platform } from './platform';
import { Store } from './store';

export class ApiFailure extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details: unknown = null) {
    super(message);
    this.name = 'ApiFailure';
  }
}
/** The server could not be reached. Nothing is known about whether the request arrived. */
export class OfflineError extends Error {
  constructor() {
    super('You’re offline. Check your connection and try again.');
    this.name = 'OfflineError';
  }
}
export const isOffline = (e: unknown): boolean => e instanceof OfflineError;
/** What to tell the user. A reply that doesn't have the expected shape (a `ZodError`) means the app and the server don't match. */
export const messageOf = (e: unknown): string =>
  !(e instanceof Error) ? t('Something went wrong. Try again.') : 'issues' in e ? t('The app couldn’t read the server’s answer. Reload or update the app, then try again.') : fromServer(e.message);

let base = '';
/** Whether the last request was answered. It can be false for a moment, so people are told through `connected`. */
export const online = new Store(true);
/** Turns false only after a few seconds without a connection. See client.ts. */
export const connected = new Store(true);
export const signedOutByServer = new Store(0);
export function configureApi(url: string): void {
  base = url.replace(/\/$/, '');
}
export const apiBase = () => base;

// ---- The session's tokens -------------------------------------------------
/**
 * The access token lasts 15 minutes and is only kept in memory on web. The refresh token is in a cookie that scripts
 * cannot read on web, and in the phone's encrypted storage in the app.
 */
interface Access {
  token: string;
  until: number;
}
const REFRESH = 'refresh-token';
const ACCESS = 'access-token';
let access: Access | null = null;
let refreshToken: string | null = null;
let renewing: Promise<void> | null = null;

export async function loadTokens(): Promise<void> {
  if (!platform.secrets) return;
  refreshToken = await platform.secrets.get(REFRESH);
  const saved = await platform.secrets.get(ACCESS);
  try {
    access = saved ? (JSON.parse(saved) as Access) : null;
  } catch { access = null; }
}
/** On web nobody can tell before asking the server whether the cookie is there. */
export const mayHaveSession = (): boolean => platform.isWeb || refreshToken !== null;
export async function takeSession(s: Session): Promise<void> {
  access = { token: s.accessToken, until: Date.now() + s.expiresIn * 1000 };
  if (!platform.secrets) return;
  if (s.refreshToken) {
    refreshToken = s.refreshToken;
    await platform.secrets.set(REFRESH, s.refreshToken);
  }
  await platform.secrets.set(ACCESS, JSON.stringify(access));
}
export async function dropTokens(): Promise<void> {
  access = null;
  refreshToken = null;
  await platform.secrets?.remove(REFRESH);
  await platform.secrets?.remove(ACCESS);
}
/** Gets a new access token. Requests that need one at the same time share it. */
function renew(): Promise<void> {
  renewing ??= platform.alone('expense-refresh', async () => {
    const s = await call<Session>('POST', '/v1/auth/refresh', { body: platform.isWeb ? {} : { refreshToken: refreshToken ?? undefined }, open: true });
    await takeSession(s);
  }).finally(() => { renewing = null; });
  return renewing;
}
/** Leaves a minute, so a token does not run out while a request is on its way. */
const fresh = () => access !== null && access.until - Date.now() > 60_000;
export async function authHeaders(): Promise<Record<string, string>> {
  if (!fresh()) await renew();
  return { authorization: `Bearer ${access!.token}` };
}

// ---- Requests --------------------------------------------------------------
type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
interface Options {
  body?: unknown;
  form?: FormData;
  timeoutMs?: number;
  /** Needs no session, and a 401 here is an answer. */
  open?: boolean;
}
async function call<T>(method: Method, path: string, opts: Options, auth: Record<string, string> = {}): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), opts.timeoutMs ?? 20_000);
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...auth, 'x-client': platform.isWeb ? 'web' : 'app', ...(platform.device ? { 'x-device': platform.device.replace(/[^\x20-\x7e]/g, '') } : {}),
        ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      // Only the sign-in addresses use the cookie.
      credentials: platform.isWeb && (path.startsWith('/v1/auth/') || path === '/v1/me/sign-out' || path === '/v1/me/delete') ? 'include' : 'omit',
      signal: abort.signal,
      ...(opts.form ? { body: opts.form } : opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    });
    text = await res.text();
  } catch {
    online.set(false);
    throw new OfflineError();
  } finally {
    clearTimeout(timer);
  }
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch { /* reported below */ }
  // The web server in front answers for an API that is not running. For the app that is the same as no answer.
  if ([502, 503, 504].includes(res.status) && !(data as { error?: unknown } | null)?.error) {
    online.set(false);
    throw new OfflineError();
  }
  online.set(true);
  if (!res.ok) {
    const e = (data as { error?: { code: string; message: string; details: unknown } } | null)?.error;
    throw new ApiFailure(res.status, e?.code ?? 'error', e?.message ?? 'Something went wrong. Try again.', e?.details);
  }
  return data as T;
}
export async function request<T = unknown>(method: Method, path: string, opts: Options = {}): Promise<T> {
  if (opts.open) return call<T>(method, path, opts);
  const used = async () => call<T>(method, path, opts, await authHeaders());
  try {
    return await used();
  } catch (e) {
    if (!(e instanceof ApiFailure) || e.status !== 401) throw e;
    // The token may have been refused because the session ended on another device. Renewing gives the final answer.
    access = null;
    try {
      return await used();
    } catch (again) {
      if (again instanceof ApiFailure && again.status === 401) signedOutByServer.set(signedOutByServer.get() + 1);
      throw again;
    }
  }
}
