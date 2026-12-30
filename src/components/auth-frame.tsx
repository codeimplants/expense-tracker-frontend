import { APP_NAME } from '@app/contract';
import { useServerConfig, signInWithGoogle, useSession } from '@app/data';
import { Button, Row, Segments, Text, useColors, type IconName } from '@app/ui';
import { useFocusEffect, useLocalSearchParams, useRouter } from '@app/nav';
import { useCallback, type ReactNode } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';
import { AskName, needsName } from './ask-name';
import { useAction } from './page';
import { Wall } from './wall';

/** Only paths inside this app, so a link can never send someone elsewhere after signing in. */
export function useNext(): string {
  const { next } = useLocalSearchParams<{ next?: string }>();
  return next && /^\/(?!\/|\\)/.test(next) ? next : '/';
}
/** Returns to the page that asked for sign-in when it is still open below, so it does not appear twice. */
function Continue({ to }: { to: string }) {
  const router = useRouter();
  useFocusEffect(useCallback(() => router.enter(to), [router, to]));
  return null;
}
/** `welcome` asks somebody who just joined by phone for their name before going on. */
export function AuthFrame({ title, body, children, icon, onBack, guestOnly = true, welcome = false }: { title: string; body?: ReactNode; children: ReactNode; icon?: IconName; onBack?: () => void; guestOnly?: boolean; welcome?: boolean }) {
  const next = useNext();
  const session = useSession();
  const router = useRouter();
  const ask = welcome && session.status === 'signedIn' && needsName(session.profile.name);
  if (guestOnly && session.status === 'signedIn' && !ask) return <Continue to={next} />;
  return <Wall title={ask ? t('What’s your name?') : title} {...(body && !ask ? { body } : {})} {...(icon ? { icon } : {})} onBack={onBack ?? (router.canGoBack() ? router.back : undefined)}>{ask ? <AskName /> : children}</Wall>;
}
export type Way = 'phone' | 'email';
/** Phone or email. Without a way to send codes, only email is offered. */
export function useWay(): { way: Way; tabs: ReactNode } {
  const router = useRouter();
  const asked = useLocalSearchParams<{ with?: string }>().with;
  const phone = useServerConfig().data?.phone !== false;
  const way: Way = asked === 'email' || !phone ? 'email' : 'phone';
  return { way, tabs: phone ? <Segments<Way> role="tablist" label={t('Phone or email')} value={way} onChange={(v) => router.setParams({ with: v })} options={[{ key: 'phone', label: t('Phone') }, { key: 'email', label: t('Email') }]} /> : null };
}
/** Appears only when the server has Google keys. */
export function GoogleButton() {
  const config = useServerConfig();
  const [busy, run] = useAction();
  const next = useNext();
  const line = { flex: 1, height: 1, backgroundColor: useColors().border };
  if (!config.data?.google) return null;
  return (
    <>
      <Row><View style={line} /><Text variant="small" tone="textMuted">{t('or')}</Text><View style={line} /></Row>
      <Button kind="neutral" busy={busy} label={t('Continue with Google')} hint={t('Signs in to {APP_NAME} with your Google account', { APP_NAME })} onPress={() => void run(() => signInWithGoogle(next))} />
    </>
  );
}
