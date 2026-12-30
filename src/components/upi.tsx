import { upiLink, zUpiId } from '@app/contract';
import { formatMoney } from '@app/money';
import { Button, Card, Field, Qr, Sheet, Stack, Text, useOverlays } from '@app/ui';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { isWeb } from './device';
import { t } from '@/i18n';

/** Opens a UPI app on phones and shows a code on computers. The app cannot see the bank, so the person says whether it worked. */
export function UpiPay({ upiId, name, amountMinor, note, onPaid, receiving }: { upiId: string | null; name: string; amountMinor: bigint; note: string; onPaid: () => void; receiving?: boolean }) {
  const { confirm, toast } = useOverlays();
  const [typed, setTyped] = useState('');
  const [code, setCode] = useState(false);
  const opened = useRef(false);
  const id = upiId ?? typed.trim();
  const valid = zUpiId.safeParse(id).success;
  const paid = useRef(onPaid);
  useEffect(() => { paid.current = onPaid; });
  useEffect(() => {
    const s = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !opened.current) return;
      opened.current = false;
      void confirm({ title: t('Did the payment go through?'), body: t('This app can’t check with your bank. Record it only if your UPI app says it succeeded.'), confirm: t('Yes, record it'), cancel: t('No, not yet') }).then((yes) => { if (yes) paid.current(); });
    });
    return () => s.remove();
  }, [confirm]);
  const link = valid ? upiLink({ upiId: id, name, amountMinor, note }) : '';
  const open = async () => {
    opened.current = true;
    try {
      await Linking.openURL(link);
    } catch {
      opened.current = false;
      toast({ text: t('No UPI app was found on this phone. Show the code instead and scan it with another phone.'), icon: 'alert' });
    }
  };
  return (
    <Card>
      <Stack gap={12}>
        <Text variant="heading">{receiving ? t('Let them pay you by UPI') : t('Pay by UPI')}</Text>
        {upiId ? <Text tone="textMuted">{t('{x} UPI ID: {upiId}', { x: receiving ? t('Your') : `${name}’s`, upiId })}</Text> : <Field label={receiving ? t('Your UPI ID') : t('{name}’s UPI ID', { name })} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} placeholder={t('name@bank')} error={typed.trim() && !valid ? t('A UPI ID looks like name@bank.') : null} help={receiving ? t('Save it in your profile so you don’t have to type it again.') : t('Ask them for it. It’s used for this payment only.')} />}
        {!isWeb && !receiving ? <Button icon="phone" label={t('Open a UPI app')} disabled={!valid || amountMinor <= 0n} onPress={() => void open()} /> : null}
        <Button kind="secondary" icon="qr" label={t('Show a UPI code')} disabled={!valid || amountMinor <= 0n} onPress={() => setCode(true)} />
      </Stack>
      <Sheet open={code} onClose={() => setCode(false)} title={t('Scan with any UPI app')} footer={<Button label={receiving ? t('I’ve received it. Record it') : t('I’ve paid. Record it')} onPress={() => { setCode(false); onPaid(); }} />}>
        {valid ? <Qr value={link} size={240} label={t('UPI code to pay {name}', { name })} /> : null}
        <Text variant="title" center>{formatMoney(amountMinor, 'INR')}</Text>
        <Text tone="textMuted" center>{t('To {name}, {id}. Record it only after your UPI app says it succeeded. This app can’t check.', { name, id })}</Text>
      </Sheet>
    </Card>
  );
}
