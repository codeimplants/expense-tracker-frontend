import { categoryById, type Explain as ExplainData, type Group } from '@app/contract';
import { useExplain, useGroup, type LoadedList } from '@app/data';
import { formatMoney } from '@app/money';
import { Button, Card, Chips, dateText, Empty, IconTile, List, ListRow, Stack, tabular, Text } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { Gate, Page } from '@/components/page';
import { Section } from '@/components/rows-people';
import { abs, cap, groupTitle, nameIn } from '@/components/words';
import { t } from '@/i18n';

type Entry = ExplainData['lines'][number];
type Params = { group: string; member?: string; from?: string; to?: string; currency: string };
export default function Explain() {
  const p = useLocalSearchParams<Params>();
  const group = useGroup(p.group);
  return (
    <Page back={`/group/${p.group}/balances`} kicker={group.data && groupTitle(group.data)} title={t('How was this calculated?')}>
      <Gate of={group}>{(g) => {
        if (p.member) return <Balance g={g} member={p.member} currency={p.currency} />;
        if (!p.from || !p.to) return <Empty icon="search" title={t('Nothing to explain')} body={t('Open this from a balance or a suggested payment.')} />;
        return g.simplifyDebts ? <Simplified g={g} p={p} /> : <Pair g={g} from={p.from} to={p.to} currency={p.currency} />;
      }}</Gate>
    </Page>
  );
}
/** The entries behind an amount, newest first, a page at a time. */
function Lines({ of, currency, detail }: { of: LoadedList<Entry>; currency: string; detail: (l: Entry) => string }) {
  const router = useRouter();
  return (
    <Gate of={of} compact>
      {(lines) => lines.length ? (
        <Stack>
          <Text variant="small" tone="textMuted">{t('Newest first. The small figure is the balance after each one.')}</Text>
          <List>{lines.map((l) => {
            const c = categoryById(l.categoryId);
            const transfer = l.kind === 'transfer';
            return <ListRow key={l.expenseId} testID="explain-row" left={<IconTile icon={transfer ? 'settle' : c.icon} color={transfer ? '#0A6B4B' : c.color} size={36} />} title={transfer ? t('Payment') : l.description} subtitle={`${dateText(l.occurredOn)} · ${detail(l)}`} onPress={() => router.push(`/expense/${l.expenseId}`)}
              right={<><Text variant="strong" style={tabular}>{formatMoney(l.effectMinor, currency, { sign: true })}</Text><Text variant="small" tone="textMuted" style={tabular}>{`= ${formatMoney(l.runningMinor, currency)}`}</Text></>} />;
          })}</List>
          {of.loadMore || of.loadingMore ? <Button kind="secondary" label={t('Show older entries')} busy={of.loadingMore} onPress={() => of.loadMore?.()} /> : null}
        </Stack>
      ) : <Text tone="textMuted">{t('No expenses are behind this.')}</Text>}
    </Gate>
  );
}
function Balance({ g, member, currency }: { g: Group; member: string; currency: string }) {
  const router = useRouter();
  const lines = useExplain({ groupId: g.id, memberId: member, currency });
  const mine = g.balances.filter((b) => b.memberId === member);
  const end = mine.find((b) => b.currency === currency)?.amountMinor ?? 0n;
  const me = member === g.myMemberId;
  const name = cap(nameIn(g, member));
  const m = (v: bigint) => formatMoney(v, currency);
  return (
    <Stack>
      {mine.length > 1 ? <Chips label={t('Currency')} value={currency} onChange={(v) => router.setParams({ currency: v })} options={mine.map((x) => ({ key: x.currency, label: x.currency }))} /> : null}
      <Card><Stack gap={8}>
        <Text variant="title" testID="explain-total">{end === 0n ? me ? t('You’re settled up') : t('{name} is settled up', { name }) : t(end > 0n ? (me ? 'You are owed {amount}' : '{name} is owed {amount}') : me ? 'You owe {amount}' : '{name} owes {amount}', { name, amount: m(abs(end)) })}</Text>
        <Text tone="textMuted">{me ? t('Each expense adds what you paid and takes away your share. Payments work the same way.') : t('Each expense adds what they paid and takes away their share. Payments work the same way.')}</Text>
      </Stack></Card>
      <Section title={t('The entries behind it')} />
      <Lines of={lines} currency={currency} detail={(l) => (l.kind === 'income' ? `received ${m(l.paidMinor)}, share ${m(l.shareMinor)}` : l.kind === 'transfer' ? (l.paidMinor > 0n ? 'paid' : 'received') : `paid ${m(l.paidMinor)}, share ${m(l.shareMinor)}`)} />
    </Stack>
  );
}
function Pair({ g, from, to, currency }: { g: Group; from: string; to: string; currency: string }) {
  const lines = useExplain({ groupId: g.id, memberId: from, otherId: to, currency });
  const debt = g.debts.find((d) => d.currency === currency && ((d.from === from && d.to === to) || (d.from === to && d.to === from)));
  const says = (a: string, b: string, amount = '') => t(amount ? (a === g.myMemberId ? '{from} owe {to} {amount}' : '{from} owes {to} {amount}') : a === g.myMemberId ? '{from} owe {to}' : '{from} owes {to}', { from: cap(nameIn(g, a)), to: nameIn(g, b), amount });
  return (
    <Stack>
      <Card><Stack gap={8}><Text variant="title" testID="explain-total">{debt ? says(debt.from, debt.to, formatMoney(debt.amountMinor, currency)) : t('{name} and {name2} are settled up', { name: cap(nameIn(g, from)), name2: nameIn(g, to) })}</Text><Text tone="textMuted">{t('These are the only entries where money passed between the two of them.')}</Text></Stack></Card>
      <Lines of={lines} currency={currency} detail={(l) => (l.effectMinor > 0n ? says(from, to) : says(to, from))} />
    </Stack>
  );
}
function Simplified({ g, p }: { g: Group; p: Params }) {
  const router = useRouter();
  const m = (v: bigint) => formatMoney(v, p.currency);
  const debts = g.debts.filter((d) => d.currency === p.currency);
  const mine = debts.find((d) => d.from === p.from && d.to === p.to);
  const balances = g.balances.filter((b) => b.currency === p.currency).sort((a, b) => (a.amountMinor < b.amountMinor ? -1 : 1));
  return (
    <Stack>
      <Card><Stack gap={8}><Text variant="title" testID="explain-total">{mine ? t('{from} pays {to} {amount}', { from: cap(nameIn(g, mine.from)), to: nameIn(g, mine.to), amount: m(mine.amountMinor) }) : t('This payment is no longer needed')}</Text>
        <Text tone="textMuted">{t('“Simplify debts” is on, so this is worked out from everyone’s total balance, not from expenses these two shared.')}</Text></Stack></Card>
      <Section title={t('1. Add up each person’s balance')} />
      <List>{balances.map((b) => <ListRow key={b.memberId} title={cap(nameIn(g, b.memberId))} subtitle={t('See the expenses behind it')} chevron right={<Text variant="strong" tone={b.amountMinor > 0n ? 'positive' : 'negative'} style={tabular}>{`${b.amountMinor > 0n ? t('is owed') : t('owes')} ${m(abs(b.amountMinor))}`}</Text>} onPress={() => router.push(`/explain?group=${g.id}&member=${b.memberId}&currency=${p.currency}`)} />)}</List>
      <Section title={t('2. Match the largest amounts')} />
      <Text tone="textMuted">{t('The person who owes the most pays the person who is owed the most. That repeats until nobody owes anything.')}</Text>
      <List>{debts.map((d, i) => <ListRow key={`${d.from}${d.to}`} selected={d === mine} title={`${cap(nameIn(g, d.from))} → ${nameIn(g, d.to)}`} subtitle={d === mine ? t('This payment') : t('Payment {x}', { x: i + 1 })} right={<Text variant="strong" style={tabular}>{m(d.amountMinor)}</Text>} />)}</List>
      <Text variant="small" tone="textMuted">{t('This usually needs fewer payments than paying back each expense, though a cleverer combination can sometimes exist.')}</Text>
    </Stack>
  );
}
