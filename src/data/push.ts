import { request } from './http';
import { platform } from './platform';
import { currentProfile } from './session';
import { PUSH_SENT } from './who';

const WEEK = 7 * 86400_000;
/** Tells the server where to send this person's news. It is asked only when something is new, and once a week to be sure. */
export async function registerPush(token: string, language: string): Promise<void> {
  const now = `${currentProfile()?.userId}|${language}|${Math.floor(Date.now() / WEEK)}|${token}`;
  if ((await platform.store.get(PUSH_SENT)) === now) return;
  await request('PUT', '/v1/me/push', { body: { token, language } });
  await platform.store.set(PUSH_SENT, now);
}
export async function unregisterPush(): Promise<void> {
  await request('DELETE', '/v1/me/push');
  await platform.store.remove(PUSH_SENT);
}
/** After signing out, maybe offline: the phone must stop getting that person's news. `drop` is tried until it works. */
export async function endOldPush(drop: () => Promise<void>): Promise<void> {
  if ((await platform.store.get(PUSH_SENT)) !== 'old') return;
  await drop();
  await platform.store.remove(PUSH_SENT);
}
