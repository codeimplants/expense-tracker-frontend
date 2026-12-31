import { t } from '@/i18n';
import { Button, Empty, Loading, Screen } from '@app/ui';
import { useEffect, useState, type ComponentType } from 'react';

type Load = () => Promise<{ default: ComponentType }>;
export interface LazyScreen {
  Page: ComponentType;
  preload: () => Promise<void>;
}
/**
 * A page whose code loads when it is first needed. Once loaded it is drawn at once, with no empty frame in between.
 * A failed download is tried once more, and then the person can try again instead of looking at a spinner.
 */
export function lazyScreen(load: Load): LazyScreen {
  let Ready: ComponentType | null = null;
  let pending: Promise<void> | null = null;
  const get = async () => { Ready = (await load().catch(() => new Promise((r) => setTimeout(r, 1000)).then(load))).default; };
  const preload = () => (pending ??= get().catch((e: unknown) => { pending = null; throw e; }));
  function Page() {
    const [state, setState] = useState<'loading' | 'ready' | 'failed'>(Ready ? 'ready' : 'loading');
    useEffect(() => {
      if (state !== 'loading') return;
      let here = true;
      preload().then(() => { if (here) setState('ready'); }, () => { if (here) setState('failed'); });
      return () => { here = false; };
    }, [state]);
    if (Ready) return <Ready />;
    if (state === 'failed') return <Screen><Empty icon="offline" title={t('This page didn’t load')} body={t('Check your connection, then try again.')}><Button label={t('Try again')} onPress={() => setState('loading')} /></Empty></Screen>;
    return <Screen><Loading /></Screen>;
  }
  return { Page, preload };
}
