import { APP_NAME } from '@app/contract';
import { mayLoseAccount, signOut, useDeviceSetting, useSession, waitingChanges } from '@app/data';
import { Store, useStore } from '@app/data/store';
import { useOverlays } from '@app/ui';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { t } from '@/i18n';
import { enroll, lockAllowed, phoneHasLock, unlock } from './device-lock';
import { LockScreen, type LockState } from './lock-screen';
import { useAction } from './page';

const AWAY_MS = 30_000;
export const LOCK = 'app-lock';
const asked = new Store(0);
/** Covers the app at once, before handing the phone to somebody. */
export const lockNow = () => asked.set(asked.get() + 1);

/** Turns the lock on or off, after the owner of the phone has shown it is them. */
export function useLockSetting(): { on: boolean; busy: boolean; change: (on: boolean) => void } {
  const lock = useDeviceSetting(LOCK, false);
  const { toast } = useOverlays();
  const [busy, run] = useAction();
  return {
    on: lock.value, busy,
    change: (on) => void run(async () => {
      if (on && !lockAllowed()) throw new Error(t('The app lock needs a secure address that starts with https.'));
      if (on && !(await phoneHasLock())) throw new Error(t('Set up a screen lock in your phone’s settings first.'));
      if (!(await (on ? enroll(t('Turn on the app lock')) : unlock(t('Turn off the app lock'))))) return;
      await lock.set(on);
      toast({ text: on ? t('App lock is on.') : t('App lock is off.'), icon: 'lock' });
    }),
  };
}

export function AppLock({ children }: { children: ReactNode }) {
  const { value: on, ready, set } = useDeviceSetting(LOCK, false);
  const { confirm } = useOverlays();
  const { status, profile } = useSession();
  const signedIn = status === 'signedIn';
  const [locked, setLocked] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [state, setState] = useState<LockState>('ready');
  const left = useRef<number | null>(null);
  const asking = useRef(false);
  const active = on && signedIn;

  /** `pressed` when the person asked for it. Only then does it say that it did not work: browsers refuse to ask by themselves. */
  const ask = useCallback(async (pressed = false) => {
    if (asking.current) return;
    asking.current = true;
    setState('asking');
    let ok = false;
    try {
      ok = await unlock(t('Unlock {APP_NAME}', { APP_NAME }));
      if (ok) setLocked(false);
    } finally {
      setState(ok || !pressed ? 'ready' : 'failed');
      asking.current = false;
    }
  }, []);
  // Turning the setting on, or signing in, does not lock the screen in front of the person using it.
  const settled = useRef(false);
  useEffect(() => {
    if (!ready || settled.current) return;
    settled.current = true;
    if (!on) setLocked(false);
    else void ask();
  }, [ready, on, ask]);
  useEffect(() => {
    if (!active) return;
    const s = AppState.addEventListener('change', (state) => {
      if (asking.current) return;
      if (state === 'active') {
        if (left.current !== null && Date.now() - left.current > AWAY_MS) {
          setLocked(true);
          void ask();
        }
        left.current = null;
        setHidden(false);
      } else {
        left.current ??= Date.now();
        setHidden(true);
      }
    });
    return () => s.remove();
  }, [active, ask]);

  /** The way out when the phone's own lock no longer works here. */
  const leave = async () => {
    const sure = await confirm({ title: t('Sign out?'), body: mayLoseAccount() ? t('This account has no phone number or Google sign-in yet, so you may not be able to get back in. Unlock the app and add your phone number first.') : waitingChanges() ? t('Changes on this device that have not reached the server will be lost.') : t('Saved data is removed from this device. Your account and groups stay as they are.'), confirm: t('Sign out'), danger: mayLoseAccount() || waitingChanges() > 0 });
    if (!sure) return;
    await signOut();
    await set(false);
    setLocked(false);
  };
  const times = useStore(asked);
  useEffect(() => { if (times && active) setLocked(true); }, [times, active]);

  const cover = active && (locked || hidden);
  return (
    <>
      {ready && !(active && locked) ? children : null}
      {cover ? (
        <LockScreen curtain={!locked} name={profile?.name ?? ''} id={`u_${profile?.userId ?? ''}`} state={state} onUnlock={() => void ask(true)} onLeave={() => void leave()} />
      ) : null}
    </>
  );
}
