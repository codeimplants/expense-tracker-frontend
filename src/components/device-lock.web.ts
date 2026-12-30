import { APP_NAME } from '@app/contract';
import { platform } from '@app/data';

/**
 * Browsers reach the phone's fingerprint, face or PIN through a passkey made for this device. It only answers "is this
 * the owner", as in the phone app. It is not used to sign in, and the server never hears of it.
 */
const KEY = 'setting:app-lock-key';
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const toText = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const toBytes = (s: string) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));

export const phoneHasLock = async (): Promise<boolean> => 'PublicKeyCredential' in window && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false));
/** Browsers only allow this on https addresses, and on this computer itself. */
export const lockAllowed = (): boolean => window.isSecureContext;
export async function enroll(_reason: string): Promise<boolean> {
  const made = await navigator.credentials.create({ publicKey: {
    challenge: random(32), rp: { name: APP_NAME }, user: { id: random(16), name: APP_NAME, displayName: APP_NAME },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60_000,
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
  } }).catch(() => null);
  if (!made) return false;
  await platform.store.set(KEY, toText((made as PublicKeyCredential).rawId));
  return true;
}
export async function unlock(_reason: string): Promise<boolean> {
  const id = await platform.store.get(KEY);
  if (!id) return false;
  const found = await navigator.credentials.get({ publicKey: { challenge: random(32), userVerification: 'required', timeout: 60_000, allowCredentials: [{ type: 'public-key', id: toBytes(id), transports: ['internal'] }] } }).catch(() => null);
  return !!found;
}
