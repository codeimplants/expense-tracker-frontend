import { requestPasswordReset, useServerConfig, messageOf } from '@app/data';
import { Banner, Button, ErrorText, Field, Text } from '@app/ui';
import { useState } from 'react';
import { AuthFrame } from '@/components/auth-frame';
import { useBack } from '@/components/page';
import { t } from '@/i18n';

export default Forgot;
function Forgot() {
  const back = useBack('/sign-in');
  const config = useServerConfig();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(t('Enter a valid email address.'));
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  };
  const noEmail = config.data?.email === false;
  return (
    <AuthFrame icon="key" title={t('Reset your password')} body={t('We’ll send you a link to choose a new one.')}>
      {sent ? (
        <Text>{t('If that address has an account, a reset link is on its way. It works for one hour.')}</Text>
      ) : (
        <>
          {noEmail ? <Banner icon="alert" tone="warning">{t('Sending email isn’t set up yet, so the link may not reach you. If your phone number is on your account, sign in with that.')}</Banner> : null}
          <Field label={t('Email')} value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoComplete="email" autoCorrect={false} onSubmitEditing={() => void go()} />
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button label={t('Send the link')} busy={busy} onPress={() => void go()} />
        </>
      )}
      <Button kind="plain" label={t('Back to sign in')} onPress={back} />
    </AuthFrame>
  );
}
