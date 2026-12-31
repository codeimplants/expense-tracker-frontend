import type { Group } from '@app/contract';
import { discardChange, readAmount, recordTransfer, useSession } from '@app/data';
import { formatMoney, getCurrency, type CurrencyDebt } from '@app/money';
import { useRouter } from '@app/nav';
import { wentWell } from '@app/sdk';
import { Button, ErrorText, Input, Row, Segments, Sheet, SwipeButton, tabular, Text, today, useColors, useOverlays, Panel } from '@app/ui';
import { useState } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';
import { useAction } from './page';
import { PayArrow } from './pay-arrow';
import { UpiPay } from './upi';
import { amountText, keptWords } from './words';

type Way = 'cash' | 'upi' | 'bank';
/** Records a payment from the list of who pays whom. The full amount is filled in, and can be changed to what was really paid. */
export function PaymentSheet({ group, debt, onClose }: { group: Group; debt: CurrencyDebt | null; onClose: () => void }) {
  return <Sheet open={!!debt} onClose={onClose} title={t('Record a payment')}>{debt ? <Body key={`${debt.from}${debt.to}${debt.currency}`} group={group} debt={debt} onClose={onClose} /> : null}</Sheet>;
}
function Body({ group, debt, onClose }: { group: Group; debt: CurrencyDebt; onClose: () => void }) {
  // Kept as it was opened, so an update from someone else does not change the amount being typed.
  const [{ g, d }] = useState({ g: group, d: debt });
  const c = useColors();
  const router = useRouter();
  const { toast } = useOverlays();
  const { profile } = useSession();
  const [busy, run] = useAction();
  const full = amountText(d.amountMinor, d.currency);
  const [typed, setTyped] = useState(full);
  const [way, setWay] = useState<Way>('cash');
  const [tried, setTried] = useState(false);
  const amount = readAmount(typed, d.currency) ?? 0n;
  const left = d.amountMinor - amount;
  const receiving = d.to === g.myMemberId;
  const half = d.amountMinor / 2n;
  const save = () => {
    setTried(true);
    if (amount <= 0n) return;
    void run(async () => {
      const r = await recordTransfer({ groupId: g.id, from: d.from, to: d.to, amountMinor: amount, currency: d.currency, occurredOn: today(), notes: { cash: 'Cash', upi: 'UPI', bank: 'Bank transfer' }[way] });
      if (r.state === 'failed') {
        await discardChange(r.changeId);
        throw new Error(r.message ?? t('That could not be saved.'));
      }
      if (left <= 0n && r.state === 'synced') wentWell();
      toast(`${left > 0n ? t('Recorded. {amount} is still owed.', { amount: formatMoney(left, d.currency) }) : t('Recorded.')}${r.state === 'waiting' ? ` ${keptWords()}` : ''}`);
      onClose();
    });
  };
  const other = g.members.find((m) => m.id === d.to);
  const pick = (label: string, minor: bigint) => <Button small kind="secondary" label={`${label} ${formatMoney(minor, d.currency)}`} onPress={() => setTyped(amountText(minor, d.currency))} style={{ flex: 1 }} />;
  return (
    <>
      <Panel style={{ backgroundColor: c.surface, borderRadius: 22, padding: 16, gap: 14, borderWidth: 1, borderColor: c.edge }}>
        <PayArrow g={g} from={d.from} to={d.to} size={56} word={t('paid')} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 18, paddingHorizontal: 18, backgroundColor: c.subtle }}>
          <Text variant="display" role="none" tone="textMuted" style={{ fontSize: 21.5 }}>{getCurrency(d.currency).symbol}</Text>
          <Input bare aria-label={t('Amount')} value={typed} onChangeText={setTyped} inputMode="decimal" number="sum" maxLength={18} selectTextOnFocus style={[{ flex: 1, minHeight: 72, fontSize: 35.9, fontFamily: 'Figtree_700Bold' }, tabular]} />
        </View>
        <Text center testID="payment-effect" tone={amount > 0n && left <= 0n ? 'positive' : 'textMuted'} style={{ fontFamily: 'Figtree_600SemiBold' }}>{amount <= 0n ? t('{amount} is owed.', { amount: formatMoney(d.amountMinor, d.currency) }) : left === 0n ? t('This clears everything') : left > 0n ? t('{amount} will still be owed', { amount: formatMoney(left, d.currency) }) : t('This is {amount} more than what is owed', { amount: formatMoney(-left, d.currency) })}</Text>
        <Row gap={10}>{pick(t('Full'), d.amountMinor)}{half > 0n ? pick(t('Half'), half) : null}</Row>
      </Panel>
      <Segments<Way> label={t('How was it paid?')} value={way} onChange={setWay} options={[{ key: 'cash', label: t('Cash') }, { key: 'upi', label: t('UPI') }, { key: 'bank', label: t('Bank') }]} />
      {way === 'upi' && d.currency === 'INR' && (receiving || d.from === g.myMemberId) ? <UpiPay receiving={receiving} upiId={(receiving ? profile?.upiId : other?.upiId) ?? null} name={(receiving ? profile?.name : other?.name) ?? ''} amountMinor={amount} note={g.hidden ? 'Shared expenses' : g.name} onPaid={save} /> : null}
      {tried && amount <= 0n ? <ErrorText>{t('Enter an amount above zero.')}</ErrorText> : null}
      <SwipeButton label={amount > 0n ? t('Record {amount}', { amount: formatMoney(amount, d.currency) }) : t('Record')} busy={busy} onDone={save} />
      <Text variant="small" tone="textMuted" center>{t('This only notes the payment. No money moves here.')}</Text>
      <Button kind="plain" small label={t('Change the date, people or note')} onPress={() => { onClose(); setTimeout(() => router.push(`/group/${g.id}/settle?from=${d.from}&to=${d.to}&currency=${d.currency}`), 250); }} />
    </>
  );
}
