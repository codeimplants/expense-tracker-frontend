import { signIn, messageOf } from '@app/data';
import { Button, ErrorText, Field, type InputRef } from '@app/ui';
import { useRouter } from '@app/nav';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';
import { AuthFrame, GoogleButton, useNext, useWay } from '@/components/auth-frame';
import { PasswordField } from '@/components/password';
import { usePhoneSignIn } from '@/components/phone-form';

export default function SignIn() {
  const router = useRouter();
  const next = useNext();
  const { way, tabs } = useWay();
  const phone = usePhoneSignIn();
  if (phone.sent) return <AuthFrame welcome icon="comment" title={t('Enter the code')} body={phone.sentTo} onBack={phone.change}>{phone.code}</AuthFrame>;
  return (
    <AuthFrame welcome title={way === 'phone' ? t('What’s your number?') : t('Welcome back')} {...(way === 'phone' ? { body: t('We’ll text you a code. No password needed.') } : {})}>
      {tabs}
      {way === 'phone' ? phone.form : <ByEmail />}
      <GoogleButton />
      <Button kind="plain" small label={t('Create an account')} onPress={() => router.replace(`/sign-up?with=${way}&next=${encodeURIComponent(next)}`)} />
    </AuthFrame>
  );
}
function ByEmail() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const second = useRef<InputRef>(null);
  const go = async () => {
    if (!email.trim() || !password) return setError(t('Enter your email and password.'));
    setBusy(true);
    setError(null);
    try {
      await signIn({ email, password });
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  return (
    <>
      <Field label={t('Email')} value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoComplete="email" autoCorrect={false} placeholder="you@example.com" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => second.current?.focus()} />
      <PasswordField label={t('Password')} value={password} onChangeText={setPassword} current inputRef={second} onSubmit={() => void go()} />
      <View style={{ alignItems: 'flex-end', marginTop: -8 }}><Button kind="plain" small label={t('Forgot password?')} onPress={() => router.push('/forgot')} style={{ paddingHorizontal: 4 }} /></View>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label={t('Sign in')} busy={busy} onPress={() => void go()} />
    </>
  );
}
