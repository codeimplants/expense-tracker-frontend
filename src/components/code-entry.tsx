import type { OtpSent } from '@app/contract';
import { messageOf } from '@app/data';
import { Banner, Button, ErrorText, Input, Stack, tabular, Text, useColors } from '@app/ui';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';

const DIGITS = 6;
/** Types a code that was sent by message. A new one can be sent once the wait is over. */
export function CodeEntry({ sent, to, action, onCode, onResend }: { sent: OtpSent; /** Left out where the page already says it. */ to?: string; action: string; onCode: (code: string) => Promise<unknown>; onResend: () => Promise<unknown> }) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const wait = Math.max(0, Math.ceil((Date.parse(sent.resendAfter) - now) / 1000));
  const waiting = wait > 0;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [waiting, sent.challengeId]);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const go = (value: string) => {
    if (value.length !== DIGITS) return setError(t('Enter the {DIGITS} digits from the message.', { DIGITS }));
    void run(() => onCode(value)).then((ok) => { if (!ok) setCode(''); });
  };
  return (
    <Stack>
      {to ? <Text>{t('We sent a code to {to}.', { to })}</Text> : null}
      {sent.devCode ? <Banner icon="key">{t('Test mode: nothing was sent. The code is {devCode}.', { devCode: sent.devCode })}</Banner> : null}
      <View>
        <View aria-hidden style={{ flexDirection: 'row', gap: 8 }}>
          {Array.from({ length: DIGITS }, (_, i) => <View key={i} style={{ flex: 1, maxWidth: 58, aspectRatio: 1, borderRadius: 16, borderWidth: 1.5, borderColor: error ? c.negative : focused && i === Math.min(code.length, DIGITS - 1) ? c.accent : c.edge, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}><Text variant="display" role="none" style={[tabular, { fontSize: 22.5 }]}>{code[i] ?? ''}</Text></View>)}
        </View>
        {/* One field over all the boxes, so codes from messages fill in and screen readers hear one input. */}
        <Input
          bare aria-label={t('Code')} value={code} inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={DIGITS} editable={!busy} caretHidden onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.02, fontSize: 21.5 }}
          onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, DIGITS); setCode(d); setError(null); if (d.length === DIGITS && d !== code) go(d); }} onSubmitEditing={() => go(code)}
        />
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label={action} busy={busy} onPress={() => go(code)} />
      <Button kind="plain" small label={waiting ? t('Send a new code in {wait} s', { wait }) : t('Send a new code')} disabled={waiting || busy} onPress={() => void run(onResend).then(() => setNow(Date.now()))} />
    </Stack>
  );
}
