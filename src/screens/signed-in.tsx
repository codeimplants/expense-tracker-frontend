import { finishGoogle, messageOf } from '@app/data';
import { Button, ErrorText, Loading } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { useEffect, useRef, useState } from 'react';
import { AuthFrame } from '@/components/auth-frame';
import { t } from '@/i18n';

/** Google sends people back here with a code that works once. */
export default function SignedIn() {
  const { code, path, error: refused, next } = useLocalSearchParams<{ code?: string; path?: string; error?: string; next?: string }>();
  const router = useRouter();
  const [error, setError] = useState<string | null>(refused ? t('Google did not sign you in. Try again, or use another way.') : code ? null : t('This sign-in link is not complete.'));
  const used = useRef(false);
  useEffect(() => {
    if (!code || refused || used.current) return;
    used.current = true;
    // The page to open next is read by AuthFrame, which leaves as soon as the session starts.
    if (path && !next) router.setParams({ next: path, code });
    finishGoogle(code).catch((e: unknown) => setError(messageOf(e)));
  }, [code, refused, path, next, router]);
  return (
    <AuthFrame icon="lock" title={error ? t('Not signed in') : t('Signing you in…')}>
      {error ? <><ErrorText>{error}</ErrorText><Button label={t('Back to sign-in')} onPress={() => router.replace('/sign-in')} /></> : <Loading rows={2} />}
    </AuthFrame>
  );
}
