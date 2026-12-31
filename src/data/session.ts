import { categoryPhrase, zDevice, zOtpSent, zProfile, zServerConfig, type Device, type OtpSent, type Profile, type SaveProfile, type Session } from '@app/contract';
import { useQuery } from '@tanstack/react-query';
import type { z } from 'zod';
import { persister, queryClient, queue } from './client';
import { ApiFailure, apiBase, dropTokens, isOffline, loadTokens, mayHaveSession, request, signedOutByServer, takeSession } from './http';
import { perform } from './perform';
import { startLive, stopLive } from './live';
import { platform } from './platform';
import { useStore } from './store';
import { isQuiet } from './ops';
import { session, type SessionState } from './who';

type ProfileWire = z.input<typeof zProfile>;
export type { SessionState } from './who';
const PROFILE = 'profile';
export const useSession = (): SessionState => useStore(session);
export const currentProfile = (): Profile | null => session.get().profile;
/** For the services that follow who is signed in, such as analytics. */
export const onSession = (listener: (s: SessionState) => void): (() => void) => {
  listener(session.get());
  return session.subscribe(() => listener(session.get()));
};

/** What was changed on this device and has not reached the server stays as it was changed. */
function withWaiting(p: ProfileWire): ProfileWire {
  return queue.items.get().reduce((now, { op, status }) => (status !== 'waiting' ? now : op?.kind === 'profile' ? { ...now, ...(op.body as unknown as SaveProfile) }
    : op?.kind === 'memory' ? { ...now, categoryMemory: { ...now.categoryMemory, [categoryPhrase(String(op.body.description))]: String(op.body.categoryId) } } : now), p);
}
async function remember(fromServer: ProfileWire): Promise<Profile> {
  const p = withWaiting(fromServer);
  const profile = zProfile.parse(p);
  await platform.store.set(PROFILE, JSON.stringify(p));
  session.set({ status: 'signedIn', profile });
  startLive();
  return profile;
}
export const refreshProfile = async (): Promise<Profile> => remember(await request<ProfileWire>('GET', '/v1/me'));

/** Opens straight from the saved profile, so the app is readable offline, then checks with the server. */
export async function startSession(): Promise<void> {
  const [saved] = await Promise.all([platform.store.get(PROFILE), loadTokens(), queue.restore()]);
  if (saved) {
    const parsed = zProfile.safeParse(JSON.parse(saved));
    if (parsed.success) session.set({ status: 'signedIn', profile: parsed.data });
  }
  void sweepFiles();
  if (!mayHaveSession()) return forget();
  try {
    await refreshProfile();
    void queue.flush();
  } catch (e) {
    if (e instanceof ApiFailure && e.status === 401) await forget();
    else if (session.get().status === 'loading') session.set({ status: 'signedOut', profile: null });
  }
}

/** Photos of forms that were never saved. */
async function sweepFiles(): Promise<void> {
  const wanted = new Set(queue.items.get().map((c) => c.op?.id));
  for (const id of await platform.files.list().catch(() => [])) if (!wanted.has(id)) await platform.files.remove(id).catch(() => {});
}
async function forget(): Promise<void> {
  stopLive();
  await dropTokens();
  await platform.store.remove(PROFILE);
  await queue.clear();
  await sweepFiles();
  queryClient.clear();
  await persister.removeClient();
  session.set({ status: 'signedOut', profile: null });
}
signedOutByServer.subscribe(() => {
  if (session.get().status === 'signedIn') void forget();
});

// ---- Signing in ------------------------------------------------------------
const zone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const auth = <T = { ok: true }>(path: string, body: object = {}) => request<T>('POST', `/v1/auth/${path}`, { body, open: true });
/** True when the account was just made. */
async function enter(s: Session): Promise<boolean> {
  await takeSession(s);
  await refreshProfile();
  return s.isNew;
}

export const signUp = async (p: { name: string; email: string; password: string; currency: string }) =>
  enter(await auth<Session>('sign-up', { name: p.name.trim(), email: p.email.trim(), password: p.password, currency: p.currency, timezone: zone() }));
export const signIn = async (p: { email: string; password: string }) => enter(await auth<Session>('sign-in', { email: p.email.trim(), password: p.password }));
export const sendCode = async (phone: string): Promise<OtpSent> => zOtpSent.parse(await auth('otp/send', { phone }));
export const signInWithCode = async (p: { challengeId: string; code: string; currency: string }) => enter(await auth<Session>('otp/verify', { ...p, timezone: zone() }));
/** Opens Google's page. The answer comes back to the `signed-in` page. */
export const signInWithGoogle = (path: string) => platform.openSignIn(`${apiBase()}/v1/auth/google/start?to=${platform.isWeb ? 'web' : 'app'}&path=${encodeURIComponent(path)}`);
export const finishGoogle = async (code: string) => enter(await auth<Session>('google/finish', { code }));
export const requestPasswordReset = (email: string) => auth('password/forgot', { email: email.trim() });
export const resetPassword = (token: string, password: string) => auth('password/reset', { token, password });
export const waitingChanges = (): number => queue.items.get().filter((c) => !isQuiet(c)).length;

export async function signOut(): Promise<void> {
  // Offline, the session ends here and on the server when it expires. Everything saved on this device goes either way.
  await request('POST', '/v1/me/sign-out', { body: {} }).catch((e: unknown) => { if (!isOffline(e) && !(e instanceof ApiFailure)) throw e; });
  await forget();
}

// ---- The account -------------------------------------------------------------
const savedProfile = async (): Promise<ProfileWire | null> => { const s = await platform.store.get(PROFILE); return s ? (JSON.parse(s) as ProfileWire) : null; };
export async function saveProfile(p: SaveProfile): Promise<void> {
  const id = currentProfile()?.userId ?? '';
  const { waiting, answer } = await perform({ kind: 'profile', id, body: { ...p, name: p.name.trim() } });
  const now = waiting ? await savedProfile() : (answer as ProfileWire);
  if (now) await remember(now);
}
export async function rememberCategory(description: string, categoryId: string): Promise<void> {
  const { waiting } = await perform({ kind: 'memory', id: currentProfile()?.userId ?? '', body: { description, categoryId } });
  const saved = waiting ? await savedProfile() : null;
  if (saved) await remember(saved);
  else await refreshProfile();
}
export async function setPassword(p: { current: string | null; email?: string; password: string }): Promise<void> {
  await request('PUT', '/v1/me/password', { body: { current: p.current, ...(p.email ? { email: p.email.trim() } : {}), password: p.password } });
  await refreshProfile();
}
export const sendPhoneCode = async (phone: string): Promise<OtpSent> => zOtpSent.parse(await request('POST', '/v1/me/phone/send', { body: { phone } }));
export async function confirmPhone(challengeId: string, code: string): Promise<void> {
  await request('POST', '/v1/me/phone/verify', { body: { challengeId, code } });
  await refreshProfile();
}
export async function removePhone(): Promise<void> {
  await request('DELETE', '/v1/me/phone');
  await refreshProfile();
}
export const useDevices = () => useQuery({ queryKey: ['devices'], queryFn: () => request('GET', '/v1/me/devices'), select: (d): Device[] => zDevice.array().parse(d) });
export async function endDevice(id: string): Promise<void> {
  await request('DELETE', `/v1/me/devices/${id}`);
  await queryClient.invalidateQueries({ queryKey: ['devices'] });
}
export async function endOtherDevices(): Promise<void> {
  await request('POST', '/v1/me/devices/sign-out-others', { body: {} });
  await queryClient.invalidateQueries({ queryKey: ['devices'] });
}
export const sendDeleteCode = async (): Promise<OtpSent> => zOtpSent.parse(await request('POST', '/v1/me/delete/send', { body: {} }));
export async function deleteAccount(proof: { password: string } | { challengeId: string; code: string }): Promise<void> {
  await request('POST', '/v1/me/delete', { body: proof });
  await forget();
}

export const useServerConfig = () => useQuery({ queryKey: ['config'], queryFn: () => request('GET', '/v1/config', { open: true }), select: (d) => zServerConfig.parse(d), staleTime: 300_000 });
