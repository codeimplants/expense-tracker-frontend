import { uuidv7, type Group } from '@app/contract';
import { discardChange, messageOf, recordTransfer, undoBatch, useBalances, useDebts } from '@app/data';
import { formatMoney, paysNext, type CurrencyDebt } from '@app/money';
import { useRouter } from '@app/nav';
import { Banner, Button, List, percent, tabular, Text, today, Track, useColors, useOverlays } from '@app/ui';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { t } from '@/i18n';
import { Face } from '@/components/face';
import { useAction } from './page';
import { PayArrow } from './pay-arrow';
import { PaymentSheet } from './payment-sheet';
import { Section } from './rows-people';
import { abs, activeMembers, canWrite, cap, nameIn } from './words';

const keyOf = (d: CurrencyDebt) => `${d.from}${d.to}${d.currency}`;
/** Who pays whom, then where everyone stands. Choosing a payment opens it with the amount filled in. */
export function GroupBalances({ group: g }: { group: Group }) {
  const c = useColors();
  const router = useRouter();
  const balances = useBalances(g.id).data ?? [];
  const debts = useDebts(g.id).data ?? [];
  const { confirm, toast } = useOverlays();
  const [busy, run] = useAction();
  const [paying, setPaying] = useState<CurrencyDebt | null>(null);
  const write = canWrite(g);
  const people = [...activeMembers(g), ...g.members.filter((m) => !m.active && balances.some((b) => b.memberId === m.id))];
  const lines = balances.filter((b) => people.some((m) => m.id === b.memberId)).sort((a, b) => (a.currency !== b.currency ? Number(b.currency === g.currency) - Number(a.currency === g.currency) || a.currency.localeCompare(b.currency) : a.amountMinor > b.amountMinor ? -1 : 1));
  const even = people.filter((m) => !balances.some((b) => b.memberId === m.id));
  const largest = new Map<string, bigint>();
  for (const b of lines) largest.set(b.currency, abs(b.amountMinor) > (largest.get(b.currency) ?? 0n) ? abs(b.amountMinor) : largest.get(b.currency)!);
  // Only worth saying when several people could pay: the one furthest behind evens things out the most.
  const next = people.length > 2 ? paysNext(balances, g.currency) : null;
  const settleAll = async () => {
    if (!(await confirm({ title: t('Settle everyone at once?'), body: t('This notes every payment in the list as made today. No money moves. You can undo it right after.'), confirm: t('Record them all') }))) return;
    await run(async () => {
      const batchId = uuidv7();
      const r = await recordTransfer(debts.map((d) => ({ batchId, groupId: g.id, from: d.from, to: d.to, amountMinor: d.amountMinor, currency: d.currency, occurredOn: today() })));
      if (r.state === 'failed') {
        await discardChange(r.changeId);
        throw new Error(r.message ?? t('That could not be saved.'));
      }
      if (r.state === 'waiting') return toast(t('Saved on this device. Waiting to sync.'));
      toast({ text: t('Everyone is settled up.'), action: { label: t('Undo'), onPress: () => void undoBatch(batchId).then(() => toast(t('Undone. The balances are back.')), (e: unknown) => toast({ text: messageOf(e), icon: 'alert' })) } });
    });
  };
  const how = (q: string) => router.push(`/explain?group=${g.id}&${q}`);
  const me = lines.find((b) => b.memberId === g.myMemberId);
  return (
    <View style={{ gap: 14 }}>
      <Section title={t('Who pays whom')} action={me ? <Button kind="plain" small label={t('How?')} hint={t('Shows the expenses behind your balance')} onPress={() => how(`member=${me.memberId}&currency=${me.currency}`)} style={{ marginRight: -8, paddingHorizontal: 12 }} /> : null} />
      {debts.length ? (
        <>
          <List>{debts.map((d) => {
            const amount = formatMoney(d.amountMinor, d.currency);
            return (
              <Pressable key={keyOf(d)} testID="debt-row" role="button" disabled={!write} onPress={() => setPaying(d)} aria-label={t('{from} pays {to} {amount}', { from: cap(nameIn(g, d.from, t('You'))), to: nameIn(g, d.to, t('you')), amount })} {...(write ? { accessibilityHint: t('Records this payment') } : {})}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ paddingHorizontal: 10, paddingVertical: 12, backgroundColor: pressed || hovered ? c.accentSoft : 'transparent' })}>
                <PayArrow g={g} from={d.from} to={d.to} word={t('pays')} amount={amount} />
              </Pressable>
            );
          })}</List>
          {write ? <Text variant="small" tone="textMuted" center>{t('Choose a payment to record it')}</Text> : null}
          {write && debts.length > 1 ? <Button kind="secondary" icon="check-all" label={t('Settle everyone at once')} busy={busy} onPress={() => void settleAll()} /> : null}
        </>
      ) : <List>{[<View key="done" style={{ padding: 20 }}><Text tone="textMuted" center>{t('Everyone is settled up.')}</Text></View>]}</List>}
      {next ? <Banner icon="arrow-right">{next.memberId === g.myMemberId ? t('It’s your turn to pay next, to even things out.') : t('It’s {name}’s turn to pay next, to even things out.', { name: nameIn(g, next.memberId) })}</Banner> : null}
      <Section title={t('Where everyone stands')} />
      <View style={{ backgroundColor: c.surface, borderRadius: 22, paddingVertical: 8, overflow: 'hidden', borderWidth: 1, borderColor: c.edge }}>
        {lines.map((b) => {
          const mine = b.memberId === g.myMemberId;
          const up = b.amountMinor > 0n;
          const words = up ? (mine ? t('get back') : t('gets back')) : mine ? t('owe') : t('owes');
          const name = cap(nameIn(g, b.memberId, t('You')));
          const amount = formatMoney(abs(b.amountMinor), b.currency);
          return (
            <Pressable key={b.memberId + b.currency} testID="balance-row" role="button" aria-label={`${name} ${words} ${amount}`} accessibilityHint={t('Shows the expenses behind this balance')} onPress={() => how(`member=${b.memberId}&currency=${b.currency}`)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: pressed || hovered ? c.accentSoft : 'transparent' })}>
              <Face g={g} id={b.memberId} size={40} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}><Text variant="strong" numberOfLines={1} style={{ flex: 1 }}>{name}</Text><Text variant="label" tone={up ? 'positive' : 'negative'} style={{ fontFamily: 'Figtree_400Regular' }}>{words} <Text variant="label" tone={up ? 'positive' : 'negative'} style={[tabular, { fontFamily: 'Figtree_700Bold' }]}>{amount}</Text></Text></View>
                <Track part={percent(abs(b.amountMinor), largest.get(b.currency) ?? 0n)} color={up ? c.barUp : c.barDown} />
              </View>
            </Pressable>
          );
        })}
        {even.map((m) => <View key={m.id} testID="balance-row" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9 }}><Face g={g} id={m.id} size={40} /><Text variant="strong" numberOfLines={1} style={{ flex: 1 }}>{cap(nameIn(g, m.id, t('You')))}</Text><Text variant="small" tone="textMuted">{t('settled up')}</Text></View>)}
      </View>
      <PaymentSheet group={g} debt={paying} onClose={() => setPaying(null)} />
    </View>
  );
}
