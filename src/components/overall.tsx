import { myBalances, useOverview, type CurrencyAmount, type Person } from '@app/data';
import { Avatar, IconButton, IconTile, List, ListRow, Row, Sheet, tabular, Text, useColors } from '@app/ui';
import { useState } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';
import { useRouter } from '@app/nav';
import { Owed } from './rows';
import { groupIcon } from './sidebar';
import { above, abs, amounts, below, groupTitle, money, plural } from './words';

/** One side of the balance, and who it is with. */
function Side({ title, list, people, up }: { title: string; list: readonly CurrencyAmount[]; people: readonly Person[]; up: boolean }) {
  const c = useColors();
  return (
    <View role="region" aria-label={title} style={{ flex: 1, minWidth: 0, padding: 16, borderRadius: 20, backgroundColor: c.surface, gap: 10, borderWidth: 1, borderColor: c.edge }}>
      <View>
        <Text variant="label" tone="textMuted">{title}</Text>
        {list.map((b, i) => <Text key={b.currency} variant={i ? 'heading' : 'title'} role="none" tone={up ? 'positive' : 'negative'} numberOfLines={1} adjustsFontSizeToFit style={[tabular, i ? null : { fontSize: 23.3, lineHeight: 29.6 }]}>{amounts([b])}</Text>)}
      </View>
      {people.length ? (
        <Row gap={8} style={{ marginTop: 'auto' }}>
          <View style={{ flexDirection: 'row' }}>{people.slice(0, 3).map((p, i) => <View key={p.key} style={{ borderRadius: 18, borderWidth: 2, borderColor: c.surface, marginLeft: i ? -10 : -2 }}><Avatar name={p.name} id={p.key} size={30} /></View>)}</View>
          <Text variant="small" tone="textMuted" numberOfLines={1} style={{ flex: 1 }}>{plural(people.length, 'person', 'people')}</Text>
        </Row>
      ) : null}
    </View>
  );
}
/** "from Yash", "from Yash and Ben" or "from 5 people". */
const whom = (people: readonly Person[], up: boolean): string | null => {
  if (!people.length) return null;
  const names = people.length > 2 ? plural(people.length, 'person', 'people') : people.map((p) => p.name).join(` ${t('and')} `);
  return up ? t('from {names}', { names }) : t('to {names}', { names });
};
/** The one answer the app opens with. What comes in and what goes out is only worth showing apart when there is both. */
export function Overall({ net, owed, owe, people }: { net: CurrencyAmount[]; owed: CurrencyAmount[]; owe: CurrencyAmount[]; people: readonly Person[] }) {
  const [why, setWhy] = useState(false);
  const first = net[0];
  const [from, to] = [people.filter((p) => above(p.balances).length), people.filter((p) => below(p.balances).length)];
  const both = owed.length > 0 && owe.length > 0;
  const names = both ? null : owed.length ? whom(from, true) : whom(to, false);
  if (!first && !owed.length && !owe.length) {
    return (
      <View role="region" aria-label={t('Your overall balance')} testID="overall" style={{ paddingHorizontal: 4, gap: 4 }}>
        <Text variant="display">{t('You’re all settled up')}</Text>
        <Text tone="textMuted">{t('Nobody owes you, and you owe nobody.')}</Text>
      </View>
    );
  }
  return (
    <View role="region" aria-label={t('Your overall balance')} style={{ gap: 14 }}>
      <Row style={{ alignItems: 'flex-start', justifyContent: 'space-between', paddingLeft: 4 }}>
        <View testID="overall" style={{ flexShrink: 1 }}>
          <Text tone="textMuted">{!first ? t('What you get and what you owe is the same') : first.amountMinor > 0n ? t('Overall, you get back') : t('Overall, you owe')}</Text>
          {first ? <Text variant="huge" numberOfLines={1} adjustsFontSizeToFit style={tabular}>{money({ ...first, amountMinor: abs(first.amountMinor) })}</Text> : null}
          {net.slice(1).map((b) => <Text key={b.currency} variant="label" style={tabular}>{b.amountMinor > 0n ? t('and you get {amount}', { amount: money(b) }) : t('and you owe {amount}', { amount: money(b) })}</Text>)}
          {names ? <Text tone="textMuted" numberOfLines={2}>{names}</Text> : null}
        </View>
        <IconButton name="question" label={t('How is this worked out?')} onPress={() => setWhy(true)} />
      </Row>
      {both ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Side up title={t('You get')} list={owed} people={from} />
          <Side up={false} title={t('You owe')} list={owe} people={to} />
        </View>
      ) : null}
      <Why open={why} onClose={() => setWhy(false)} />
    </View>
  );
}
/** Which groups and friends the total is made of. */
function Why({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const groups = useOverview().data?.groups.filter((g) => myBalances(g).length) ?? [];
  return (
    <Sheet open={open} onClose={onClose} title={t('How this is worked out')}>
      <Text tone="textMuted">{t('Your balance in every group, and with each friend, added up. Each currency is kept separate, because rates change every day.')}</Text>
      <List>{groups.map((g) => <ListRow key={g.id} left={<IconTile icon={g.hidden ? 'person' : groupIcon[g.type]} color={g.color} />} title={groupTitle(g)} right={<Owed balances={myBalances(g)} plus={t('you get back')} minus={t('you owe')} />} onPress={() => { onClose(); router.push(`/group/${g.id}`); }} />)}</List>
    </Sheet>
  );
}
