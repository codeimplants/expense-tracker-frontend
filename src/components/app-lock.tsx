import { APP_NAME } from '@app/contract';
import { signOut, useDeviceSetting, useSession, waitingChanges } from '@app/data';
import { Store, useStore } from '@app/data/store';
import { Fade, Icon, Text, useColors, useOverlays } from '@app/ui';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@/i18n';
import { enroll, lockAllowed, phoneHasLock, unlock } from './device-lock';
import { Mark } from './logo';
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
  const signedIn = useSession().status === 'signedIn';
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [locked, setLocked] = useState(true);
  const [hidden, setHidden] = useState(false);
  const left = useRef<number | null>(null);
  const asking = useRef(false);
  const active = on && signedIn;

  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      if (await unlock(t('Unlock {APP_NAME}', { APP_NAME }))) setLocked(false);
    } finally {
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
    const sure = await confirm({ title: t('Sign out?'), body: waitingChanges() ? t('Changes on this device that have not reached the server will be lost.') : t('Saved data is removed from this device. Your account and groups stay as they are.'), confirm: t('Sign out'), danger: waitingChanges() > 0 });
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
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg, paddingHorizontal: 24, paddingBottom: insets.bottom + 24, paddingTop: insets.top }}>
          <Fade height="100%" />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <View style={{ marginBottom: 16 }}><Mark size={72} /></View>
            <Text variant="display" center>{t('{app} is locked', { app: APP_NAME })}</Text>
            <Text center>{t('Use your face, fingerprint or phone PIN.')}</Text>
          </View>
          {locked ? <><Pressable role="button" onPress={() => void ask()} style={({ pressed }) => ({ minHeight: 54, borderRadius: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brand, opacity: pressed ? 0.8 : 1 })}><Icon name="fingerprint" size={20} color={c.onBrand} /><Text variant="strong" tone="onBrand">{t('Unlock')}</Text></Pressable><Pressable role="button" onPress={() => void leave()} style={{ minHeight: 48, marginTop: 8, alignItems: 'center', justifyContent: 'center' }}><Text variant="strong">{t('Sign out instead')}</Text></Pressable></> : null}
        </View>
      ) : null}
    </>
  );
}
