import { signUp, messageOf } from '@app/data';
import { CURRENCIES } from '@app/money';
import { Button, ErrorText, Field, SelectButton } from '@app/ui';
import { useRouter } from '@app/nav';
import { useState } from 'react';
import { currencyName, t } from '@/i18n';
import { AuthFrame, GoogleButton, useNext, useWay } from '@/components/auth-frame';
import { PasswordField } from '@/components/password';
import { usePhoneSignIn } from '@/components/phone-form';
import { CurrencySheet, guessCurrency } from '@/components/pickers';

export default function SignUp() {
  const router = useRouter();
  const next = useNext();
  const { way, tabs } = useWay();
  const [name, setName] = useState('');
  const phone = usePhoneSignIn(name);
  if (phone.sent) return <AuthFrame welcome icon="comment" title={t('Enter the code')} body={phone.sentTo} onBack={phone.change}>{phone.code}</AuthFrame>;
  return (
    <AuthFrame welcome title={t('Create your account')}>
      {tabs}
      <Field label={t('Your name')} value={name} onChangeText={setName} autoComplete="name" autoCapitalize="words" maxLength={80} help={t('This is how other people will see you.')} />
      {way === 'phone' ? phone.form : <ByEmail name={name} />}
      <GoogleButton />
      <Button kind="plain" small label={t('I already have an account')} onPress={() => router.replace(`/sign-in?with=${way}&next=${encodeURIComponent(next)}`)} />
    </AuthFrame>
  );
}
function ByEmail({ name }: { name: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currency, setCurrency] = useState(guessCurrency);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!name.trim()) return setError(t('Enter your name.'));
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(t('Enter a valid email address.'));
    if (password.length < 8) return setError(t('Use at least 8 characters for your password.'));
    setBusy(true);
    setError(null);
    try {
      await signUp({ name, email, password, currency });
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  const c = CURRENCIES.find((x) => x.code === currency)!;
  return (
    <>
      <Field label={t('Email')} value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoComplete="email" autoCorrect={false} placeholder="you@example.com" />
      <PasswordField label={t('Password')} value={password} onChangeText={setPassword} help={t('At least 8 characters.')} onSubmit={() => void go()} />
      <SelectButton label={t('Your usual currency')} value={`${currencyName(c)} (${c.symbol})`} onPress={() => setPicking(true)} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label={t('Create account')} busy={busy} onPress={() => void go()} />
      <CurrencySheet open={picking} onClose={() => setPicking(false)} value={currency} onPick={setCurrency} first={[currency]} />
    </>
  );
}
