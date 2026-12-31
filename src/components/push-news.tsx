import { endOldPush, markRead, registerPush, unregisterPush, useDeviceSetting, useGroups, useServerConfig, useSession } from '@app/data';
import { useRouter } from '@app/nav';
import { push, type PushNews as News } from '@app/sdk';
import { useOverlays } from '@app/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { t, useSpoken } from '@/i18n';
import { needsName } from './ask-name';
import { newsTarget } from './news';
import { useAction } from './page';

type Choice = 'on' | 'off' | null;
const useChoice = () => useDeviceSetting<Choice>('push', null);
/** One after the other, so signing out and in quickly cannot mix up two people. */
let line: Promise<unknown> = Promise.resolve();
const inLine = <T,>(work: () => Promise<T>): Promise<T> => { const mine = line.then(work, work); line = mine.catch(() => {}); return mine; };

/** Turns notifications on or off for this phone. */
export function usePushSetting(): { shown: boolean; on: boolean; blocked: boolean; busy: boolean; toggle: () => void } {
  const { value, set } = useChoice();
  const config = useServerConfig().data;
  const language = useSpoken();
  const { toast } = useOverlays();
  const [busy, run] = useAction();
  const [allowed, setAllowed] = useState(true);
  useEffect(() => {
    const look = () => void push.allowed().then(setAllowed, () => {});
    look();
    // People may come back from the phone's settings.
    const s = AppState.addEventListener('change', (x) => { if (x === 'active') look(); });
    return () => s.remove();
  }, [value]);
  const on = value === 'on' && allowed;
  return {
    shown: push.supported && config?.push === true, on, blocked: value === 'on' && !allowed, busy,
    toggle: () => void run(async () => {
      if (on) {
        await inLine(unregisterPush);
        await set('off');
        return toast({ text: t('Notifications are off on this phone.'), icon: 'bell' });
      }
      const answer = await push.ask();
      setAllowed(answer === 'yes');
      if (answer === 'blocked') return void Linking.openSettings();
      if (answer === 'no') return;
      await inLine(async () => registerPush(await push.token(), language)).catch(() => { throw new Error(t('Notifications could not be turned on. Check your connection and try again.')); });
      await set('on');
      toast({ text: t('Notifications are on.'), icon: 'bell' });
    }),
  };
}

/** Keeps this phone known to the server, offers notifications once, and opens what somebody tapped. */
export function PushNews() {
  return push.supported ? <Watch /> : null;
}
function Watch() {
  const router = useRouter();
  const { status, profile } = useSession();
  const { value: choice, ready, set } = useChoice();
  const config = useServerConfig().data;
  const groups = useGroups().data;
  const language = useSpoken();
  const { confirm, toast } = useOverlays();
  const signedIn = status === 'signedIn';
  const works = signedIn && config?.push === true;

  const open = useCallback((n: News) => {
    if (n.data.id) void markRead(n.data.id).catch(() => {});
    const to = newsTarget(n.data);
    if (to) router.push(to);
  }, [router]);
  useEffect(() => { if (signedIn) return push.onOpen(open); }, [signedIn, open]);
  useEffect(() => { if (signedIn) return push.onNews((n) => { if (n.title) toast({ text: n.title, icon: 'bell', action: { label: t('Open'), onPress: () => open(n) } }); }); }, [signedIn, open, toast]);
  useEffect(() => { if (status === 'signedOut') void inLine(() => endOldPush(push.forget)).catch(() => {}); }, [status]);

  const userId = profile?.userId;
  useEffect(() => {
    if (!works || !userId || choice !== 'on') return;
    const tell = (token?: string) => void inLine(async () => { if (await push.allowed()) await registerPush(token ?? (await push.token()), language); }).catch(() => {});
    tell();
    return push.onToken(tell);
  }, [works, userId, choice, language]);

  // Asked once, when there is something to hear about, and with a reason: phones let an app ask only a time or two.
  const useful = works && ready && choice === null && !!groups?.length && !!profile && !needsName(profile.name);
  const asked = useRef(false);
  useEffect(() => {
    if (!useful || asked.current) return;
    const wait = setTimeout(() => void (async () => {
      asked.current = true;
      const yes = await confirm({ title: t('Know right away?'), body: t('Get a notification when someone adds an expense you share, pays you, or sends you a reminder. You can turn it off in App settings.'), confirm: t('Turn on notifications'), cancel: t('Not now') });
      await set(yes && (await push.ask()) === 'yes' ? 'on' : 'off');
    })().catch(() => {}), 4000);
    return () => clearTimeout(wait);
  }, [useful, confirm, set]);
  return null;
}
