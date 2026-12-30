import { zPhone, type OtpSent } from '@app/contract';
import { currentProfile, messageOf, saveProfile, sendCode, signInWithCode } from '@app/data';
import { Button, ErrorText, Field, Text } from '@app/ui';
import { useState, type ReactNode } from 'react';
import { t } from '@/i18n';
import { needsName } from './ask-name';
import { CodeEntry } from './code-entry';
import { guessCurrency } from './pickers';

export interface Sent {
  to: string;
  otp: OtpSent;
}
/** A number, then the code sent to it. A new number gets an account, so signing in and joining work the same way. */
export function usePhoneSignIn(name?: string) {
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState<Sent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (name !== undefined && !name.trim()) return setError(t('Enter your name.'));
    const p = zPhone.safeParse(phone);
    if (!p.success) return setError(t(p.error.issues[0]!.message));
    setBusy(true);
    setError(null);
    try {
      setSent({ to: p.data, otp: await sendCode(p.data) });
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  };
  const enter = async (code: string) => {
    await signInWithCode({ challengeId: sent!.otp.challengeId, code, currency: guessCurrency() });
    const profile = currentProfile();
    if (name?.trim() && profile && needsName(profile.name)) await saveProfile({ name: name.trim(), defaultCurrency: profile.defaultCurrency, locale: profile.locale, timezone: profile.timezone, upiId: profile.upiId }).catch(() => {});
  };
  const form: ReactNode = (
    <>
      <Field label={t('Phone number')} value={phone} onChangeText={(v) => { setPhone(v); setError(null); }} inputMode="tel" autoComplete="tel" textContentType="telephoneNumber" placeholder="98765 43210" help={t('Outside India, start with + and the country code.')} onSubmitEditing={() => void send()} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label={t('Send code')} busy={busy} onPress={() => void send()} />
    </>
  );
  const code: ReactNode = sent ? <CodeEntry sent={sent.otp} action={t('Continue')} onCode={enter} onResend={async () => setSent({ to: sent.to, otp: await sendCode(sent.to) })} /> : null;
  return { sent, form, code, change: () => setSent(null), sentTo: sent ? <Text>{t('Sent to {number}.', { number: sent.to })} <Text role="button" onPress={() => setSent(null)} style={{ textDecorationLine: 'underline', fontFamily: 'Figtree_600SemiBold' }}>{t('Change')}</Text></Text> : null };
}
