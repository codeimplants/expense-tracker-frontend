import type { Group } from '@app/contract';
import { useGroup } from '@app/data';
import { formatMoney } from '@app/money';
import { Button, Empty, List, ListRow, Loading, Stack, tabular, Text } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { useState } from 'react';
import { Gate, Page, useFresh } from '@/components/page';
import { PaymentEditor } from '@/components/payment-editor';
import { Section } from '@/components/rows-people';
import { cap, groupTitle, nameIn } from '@/components/words';
import { Face } from '@/components/face';
import { t } from '@/i18n';

type Params = { id: string; from?: string; to?: string; currency?: string; other?: string };
export default function Settle() {
  const p = useLocalSearchParams<Params>();
  const group = useGroup(p.id);
  const back = `/group/${p.id}`;
  const fresh = useFresh(group);
  if (!group.data) return <Page back={back} title={t('Settle up')}><Gate of={group}>{() => null}</Gate></Page>;
  if ((p.from && p.to) || p.other) return !fresh ? <Page back={back} title={t('Record a payment')}><Loading rows={3} /></Page> : <Payment group={group.data} p={p} back={back} />;
  return <Choose group={group.data} back={back} />;
}
/** Keeps the group as it was opened, so an update from someone else does not change the amount being typed. */
function Payment({ group, p, back }: { group: Group; p: Params; back: string }) {
  const [g] = useState(group);
  return <PaymentEditor group={g} from={p.from} to={p.to} currency={p.currency} back={back} />;
}
function Choose({ group: g, back }: { group: Group; back: string }) {
  const router = useRouter();
  const mine = g.debts.filter((d) => d.from === g.myMemberId || d.to === g.myMemberId);
  const rest = g.debts.filter((d) => !mine.includes(d));
  const rows = (list: typeof mine) => (
    <List>{list.map((d) => {
      const who = d.from === g.myMemberId ? d.to : d.from;
      const words = `${cap(nameIn(g, d.from))} ${d.from === g.myMemberId ? 'pay' : 'pays'} ${nameIn(g, d.to)}`;
      return <ListRow key={`${d.from}${d.to}${d.currency}`} testID="debt-row" chevron label={`${words} ${formatMoney(d.amountMinor, d.currency)}`} left={<Face g={g} id={who} size={40} />} title={words} right={<Text variant="strong" style={tabular}>{formatMoney(d.amountMinor, d.currency)}</Text>} onPress={() => router.push(`/group/${g.id}/settle?from=${d.from}&to=${d.to}&currency=${d.currency}`)} />;
    })}</List>
  );
  const other = <Button kind="secondary" icon="plus" label={t('Record a different payment')} onPress={() => router.push(`/group/${g.id}/settle?other=1`)} />;
  return (
    <Page back={back} kicker={groupTitle(g)} title={t('Settle up')}>
      {g.debts.length ? (
        <Stack>
          <Text tone="textMuted">{t('Choose the payment you want to record. You can change the amount if only part was paid.')}</Text>
          {mine.length ? rows(mine) : <Text>{t('You’re settled up here.')}</Text>}
          {rest.length ? <><Section title={t('Between other people')} />{rows(rest)}</> : null}
          {other}
        </Stack>
      ) : <Empty icon="check" title={t('Everyone is settled up')} body={t('There’s nothing to pay in this group.')}>{other}</Empty>}
    </Page>
  );
}
