import { resetPassword, messageOf } from '@app/data';
import { Button, ErrorText, Text, useOverlays } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { useState } from 'react';
import { AuthFrame } from '@/components/auth-frame';
import { PasswordField } from '@/components/password';
import { t } from '@/i18n';

export default ResetPassword;
function ResetPassword() {
  const { token, error: linkError } = useLocalSearchParams<{ token?: string; error?: string }>();
  const router = useRouter();
  const { toast } = useOverlays();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (password.length < 8) return setError(t('Use at least 8 characters for your password.'));
    setBusy(true);
    setError(null);
    try {
      await resetPassword(token!, password);
      toast(t('Password changed. Sign in with the new one.'));
      router.replace('/sign-in');
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  if (!token || linkError) {
    return <AuthFrame icon="lock" title={t('This link no longer works')} guestOnly={false}><Text>{t('Reset links work once and expire after an hour. Ask for a new one.')}</Text><Button label={t('Send a new link')} onPress={() => router.replace('/forgot')} /></AuthFrame>;
  }
  return (
    <AuthFrame icon="lock" title={t('Choose a new password')} guestOnly={false}>
      <PasswordField label={t('New password')} value={password} onChangeText={setPassword} help={t('At least 8 characters.')} onSubmit={() => void go()} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label={t('Save new password')} busy={busy} onPress={() => void go()} />
    </AuthFrame>
  );
}
