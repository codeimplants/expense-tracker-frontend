import { useOnline, useLateChanges, isOffline, type Loaded, messageOf, reloadAll } from '@app/data';
import { Banner, Button, Empty, Loading, Screen, useOverlays, type ScreenProps } from '@app/ui';
import { useIsFocused, usePreventRemove, useRouter, type Href } from '@app/nav';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { plural } from './words';
import { t } from '@/i18n';

/** Goes back when there is somewhere to go, which is not the case after opening a link. */
export function useBack(fallback: Href = '/') {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(fallback));
}

export function SyncNotice() {
  const online = useOnline();
  const queue = useLateChanges();
  const router = useRouter();
  const failed = queue.filter((c) => c.status === 'failed').length;
  const waiting = queue.length - failed;
  const review = { label: t('Review'), onPress: () => router.push('/sync') };
  if (failed) return <Banner icon="alert" tone="negative" action={review}>{t('{count} could not be saved.', { count: plural(failed, 'change') })}</Banner>;
  if (!online) return <Banner icon="offline" tone="warning" {...(waiting ? { action: review } : {})}>{waiting ? t('You’re offline. {count} will sync once you’re online.', { count: plural(waiting, 'change') }) : t('You’re offline. You can keep working, and your changes will sync once you’re online.')}</Banner>;
  if (waiting) return <Banner icon="clock" tone="warning" action={review}>{t('{count} waiting to sync.', { count: plural(waiting, 'change') })}</Banner>;
  return null;
}

/** Every page shows the same offline notice and knows how to go back. */
/** Pulling a page down sends what is waiting and loads everything on screen again. */
export function useRefresh(): { busy: boolean; run: () => void } {
  const [busy, setBusy] = useState(false);
  const run = () => {
    if (busy) return;
    setBusy(true);
    // Long enough to be seen on a fast connection, and never stuck on a missing one.
    const [least, most] = [500, 15_000].map((ms) => new Promise((done) => setTimeout(done, ms)));
    void Promise.all([least, Promise.race([reloadAll().catch(() => {}), most])]).then(() => setBusy(false));
  };
  return { busy, run };
}
/** Forms keep still when pulled, so nobody loses what they are typing. */
export function Page({ back, notice, ...rest }: Omit<ScreenProps, 'onBack' | 'refresh'> & { back?: Href }) {
  const goBack = useBack(back);
  const refresh = useRefresh();
  return <Screen {...rest} {...(rest.footer || rest.closes ? {} : { refresh })} onBack={back ? goBack : undefined} notice={<><SyncNotice />{notice}</>} />;
}

/** Asked before anything that already exists is changed. */
export function useSaveCheck(): (body?: string, title?: string, yes?: string) => Promise<boolean> {
  const { confirm } = useOverlays();
  return (body, title = t('Save changes?'), yes = t('Save changes')) => confirm({ title, ...(body ? { body } : {}), confirm: yes });
}

/** Loading, offline and error states in one place. */
export function Gate<T>({ of, children, rows, compact }: { of: Loaded<T>; children: (data: T) => ReactNode; rows?: number; compact?: boolean }) {
  const online = useOnline();
  if (of.data !== undefined) return <>{children(of.data)}</>;
  const offline = isOffline(of.error);
  // During a short gap the page keeps loading. It is asked for again as soon as there is an answer.
  if (of.error && !(offline && online)) {
    return (
      <Empty icon={offline ? 'offline' : 'alert'} title={offline ? t('Not on this device yet') : t('This didn’t load')} body={offline ? t('Connect to the internet to load this. After that it stays readable offline.') : messageOf(of.error)}>
        <Button kind="secondary" icon="refresh" label={t('Try again')} onPress={of.refetch} />
      </Empty>
    );
  }
  return <Loading rows={rows ?? (compact ? 2 : 5)} />;
}

/**
 * True once the data has been checked with the server, or after a short wait on a slow or missing connection.
 * Forms that fill in an amount use it, so they never start from yesterday's balance.
 */
export function useFresh(of: Loaded<unknown>): boolean {
  const [fresh, setFresh] = useState(false);
  const checked = !of.loading && !of.refreshing;
  useEffect(() => { if (checked) setFresh(true); }, [checked]);
  useEffect(() => {
    const t = setTimeout(() => setFresh(true), 3000);
    return () => clearTimeout(t);
  }, []);
  return fresh;
}

/** Asks before leaving a form with unsaved changes. `leave` runs something that may navigate away without asking. */
export function useUnsavedGuard(dirty: boolean): (then: () => void) => void {
  const { confirm } = useOverlays();
  const [released, setReleased] = useState(false);
  const next = useRef<(() => void) | null>(null);
  const leave = (then: () => void) => {
    next.current = then;
    setReleased(true);
  };
  usePreventRemove(dirty && !released, ({ repeat }) => {
    void confirm({ title: t('Leave without saving?'), body: t('What you typed here will be lost.'), confirm: t('Leave'), cancel: t('Keep editing'), danger: true }).then((yes) => { if (yes) leave(repeat); });
  });
  useEffect(() => {
    if (!released) return;
    const run = next.current;
    next.current = null;
    // Lets the navigator see that leaving is allowed before anything navigates.
    const go = setTimeout(() => run?.(), 0);
    // Navigation finishes later, so the guard only returns if this screen is still here afterwards.
    const rearm = setTimeout(() => setReleased(false), 1500);
    return () => { clearTimeout(go); clearTimeout(rearm); };
  }, [released]);
  return leave;
}

/** Runs one action at a time, and shows its error if it fails. */
export function useAction(): [busy: boolean, run: (work: () => Promise<unknown>) => Promise<boolean>] {
  const { toast } = useOverlays();
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  return [busy, async (work) => {
    if (active.current) return false;
    active.current = true;
    setBusy(true);
    try {
      await work();
      return true;
    } catch (e) {
      toast({ text: messageOf(e), icon: 'alert' });
      return false;
    } finally {
      active.current = false;
      setBusy(false);
    }
  }];
}
export { useIsFocused };
