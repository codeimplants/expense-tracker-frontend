import { uuidv7 } from '@app/contract';
import { discardChange, recordTransfer, undoBatch, messageOf, usePerson, useSession, type Person } from '@app/data';
import { formatMoney } from '@app/money';
import { wentWell } from '@app/sdk';
import { Card, DateField, Empty, List, ListRow, Loading, Row, Stack, SwipeButton, tabular, Text, Tick, today, useOverlays } from '@app/ui';
import { Redirect, useLocalSearchParams } from '@app/nav';
import { useState } from 'react';
import { Gate, Page, useAction, useBack, useFresh } from '@/components/page';
import { UpiPay } from '@/components/upi';
import { abs, canWrite } from '@/components/words';
import { t } from '@/i18n';

export default function SettleFriend() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const person = usePerson(key);
  const fresh = useFresh(person);
  return person.data && fresh ? <Everything person={person.data} /> : <Page back="/friends" title={t('Settle up')}><Gate of={person}>{() => <Loading rows={3} />}</Gate></Page>;
}
function Everything({ person: p }: { person: Person }) {
  const back = `/friend/${encodeURIComponent(p.key)}`;
  const goBack = useBack(back);
  const { toast } = useOverlays();
  const { profile } = useSession();
  const [busy, run] = useAction();
  const [off, setOff] = useState<string[]>([]);
  const [date, setDate] = useState(today());
  const lines = p.places.filter((x) => canWrite(x.group)).flatMap((x) => x.balances.map((b) => ({ ...b, id: `${x.group.id}${b.currency}`, group: x.group, member: x.member })));
  if (lines.length === 1) {
    const l = lines[0]!;
    const [from, to] = l.amountMinor > 0n ? [l.member.id, l.group.myMemberId] : [l.group.myMemberId, l.member.id];
    return <Redirect href={`/group/${l.group.id}/settle?from=${from}&to=${to}&currency=${l.currency}`} />;
  }
  if (!lines.length) return <Page back={back} title={t('Settle up')}><Empty icon="check" title={t('You and {name} are settled up', { name: p.name })} body={t('There’s nothing to pay.')} /></Page>;
  const chosen = lines.filter((l) => !off.includes(l.id));
  const totals = new Map<string, bigint>();
  for (const l of chosen) totals.set(l.currency, (totals.get(l.currency) ?? 0n) + l.amountMinor);
  const inr = totals.get('INR') ?? 0n;
  const mixed = [...totals.keys()].some((cur) => { const s = chosen.filter((l) => l.currency === cur); return s.some((l) => l.amountMinor > 0n) && s.some((l) => l.amountMinor < 0n); });
  const save = () => void run(async () => {
    // Saved together, so one tap can undo all of them.
    const batchId = uuidv7();
    const r = await recordTransfer(chosen.map((l) => ({ batchId, groupId: l.group.id, from: l.amountMinor > 0n ? l.member.id : l.group.myMemberId, to: l.amountMinor > 0n ? l.group.myMemberId : l.member.id, amountMinor: abs(l.amountMinor), currency: l.currency, occurredOn: date })));
    if (r.state === 'failed') {
      await discardChange(r.changeId);
      throw new Error(r.message ?? t('That could not be saved.'));
    }
    const text = chosen.length === lines.length ? t('You and {name} are settled up.', { name: p.name }) : t('Recorded.');
    if (r.state === 'waiting') toast(t('{text} Waiting to sync.', { text }));
    else {
      toast({ text, action: { label: t('Undo'), onPress: () => void undoBatch(batchId).then(() => toast(t('Undone. The balances are back.')), (e: unknown) => toast({ text: messageOf(e), icon: 'alert' })) } });
      wentWell();
    }
    goBack();
  });
  return (
    <Page back={back} kicker={p.name} title={t('Settle everything')} footer={<SwipeButton label={t('Record as settled')} busy={busy} disabled={!chosen.length} onDone={save} />}>
      <Card><Stack gap={6}>{chosen.length ? [...totals].map(([currency, v]) => <Text key={currency} variant="title" style={tabular} testID="settle-total">{v === 0n ? t('Nothing to pay in {currency}', { currency }) : v > 0n ? t('{name} pays you {amount}', { name: p.name, amount: formatMoney(v, currency) }) : t('You pay {name} {amount}', { name: p.name, amount: formatMoney(-v, currency) })}</Text>) : <Text tone="textMuted">{t('Choose at least one balance.')}</Text>}
        {mixed ? <Text tone="textMuted">{t('You owe each other in different places, so only the difference needs to be paid. Each place gets its own record.')}</Text> : null}</Stack></Card>
      <List>{lines.map((l) => {
        const on = !off.includes(l.id);
        const where = l.group.hidden ? t('Just the two of you') : l.group.name;
        const words = l.amountMinor > 0n ? t('{name} owes you', { name: p.name }) : t('You owe {name}', { name: p.name });
        return <ListRow key={l.id} label={`${on ? t('Included') : t('Not included')}: ${where}, ${words} ${formatMoney(abs(l.amountMinor), l.currency)}`} left={<Tick checked={on} />} title={where} subtitle={words} right={<Text variant="strong" tone={l.amountMinor > 0n ? 'positive' : 'negative'} style={tabular}>{formatMoney(abs(l.amountMinor), l.currency)}</Text>} onPress={() => setOff(on ? [...off, l.id] : off.filter((x) => x !== l.id))} />;
      })}</List>
      <Row><DateField label={t('Date')} value={date} onChange={setDate} /></Row>
      <Text variant="small" tone="textMuted">{t('This only notes the payments. No money moves here. To record only part of a balance, open that group and use Settle up there.')}</Text>
      {inr !== 0n ? <UpiPay receiving={inr > 0n} upiId={inr > 0n ? profile?.upiId ?? null : p.upiId} name={inr > 0n ? profile?.name ?? 'You' : p.name} amountMinor={abs(inr)} note="Shared expenses" onPaid={save} /> : null}
    </Page>
  );
}
