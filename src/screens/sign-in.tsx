import { useServerConfig } from '@app/data';
import { ErrorText, Text } from '@app/ui';
import { t } from '@/i18n';
import { AuthFrame, GoogleButton } from '@/components/auth-frame';
import { usePhoneSignIn } from '@/components/phone-form';

/** A phone number or Google. Both make an account for somebody new, so there is no separate page for that. */
export default function SignIn() {
  const config = useServerConfig().data;
  const phone = usePhoneSignIn();
  if (phone.sent) return <AuthFrame welcome icon="comment" title={t('Enter the code')} body={phone.sentTo} onBack={phone.change}>{phone.code}</AuthFrame>;
  const byPhone = config?.phone !== false;
  return (
    <AuthFrame welcome title={byPhone ? t('What’s your number?') : t('Welcome')} body={byPhone ? t('We’ll text you a code. No password needed.') : t('Sign in to continue.')}>
      {byPhone ? phone.form : null}
      <GoogleButton divided={byPhone} />
      {!byPhone && !config?.google ? <ErrorText>{t('Signing in is not set up on this server yet.')}</ErrorText> : null}
      <Text variant="small" tone="textMuted" center>{t('New here? Your account is made when you sign in for the first time.')}</Text>
    </AuthFrame>
  );
}
