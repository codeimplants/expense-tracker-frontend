import { connectFriend, useExpenses, useGroup, usePerson, type Person } from '@app/data';
import { Avatar, Banner, Button, Empty, IconButton, IconTile, List, ListRow, Row, Sheet, tabular, Text, useColors, useOverlays, useWide, Panel, SideColumn, PLUS } from '@app/ui';
import { Redirect, useLocalSearchParams, useRouter } from '@app/nav';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { t } from '@/i18n';
import { ExpenseDetail } from '@/components/expense-detail';
import { ExpenseList } from '@/components/expense-list';
import { useExport } from '@/components/export';
import { Gate, Page, useAction } from '@/components/page';
import { Owed } from '@/components/rows';
import { Section } from '@/components/rows-people';
import { settingRow } from '@/components/settings-sheet';
import { groupIcon } from '@/components/sidebar';
import { above, abs, money, plural } from '@/components/words';

const NONE: never[] = [];
function Header({ p }: { p: Person }) {
  const router = useRouter();
  const c = useColors();
  const { toast } = useOverlays();
  const [, run] = useAction();
  const here = encodeURIComponent(p.key);
  const owing = p.places.find((x) => above(x.balances).length);
  const direct = p.places.find((x) => x.group.hidden);
  const unlinked = p.friend?.userId ? p.places.filter((x) => !x.member.userId && x.member.friendId === p.friend!.id) : [];
  const shared = p.places.filter((x) => !x.group.hidden);
  const connect = () => void run(async () => { const n = await connectFriend(p.friend!.id); toast(t('{name} can now see {places}.', { name: p.name, places: plural(n, 'more balance', 'more balances') })); });
  return (
    <View style={{ gap: 14 }}>
      <Panel style={{ backgroundColor: c.surface, borderRadius: 22, padding: 16, gap: 16, borderWidth: 1, borderColor: c.edge }}>
        <Row gap={16}>
          <Avatar name={p.name} id={p.key} size={64} />
          <View style={{ flex: 1, gap: 2 }} testID="friend-balance">
            {p.balances.map((b, i) => (
              <View key={b.currency}>
                <Text variant="small" tone="textMuted">{b.amountMinor > 0n ? t('{name} owes you', { name: p.name }) : t('You owe {name}', { name: p.name })}</Text>
                <Text variant={i ? 'title' : 'amount'} role="none" tone={b.amountMinor > 0n ? 'positive' : 'negative'} style={tabular} numberOfLines={1} adjustsFontSizeToFit>{money({ ...b, amountMinor: abs(b.amountMinor) })}</Text>
              </View>
            ))}
            {p.balances.length ? null : <Text variant="heading" role="none">{t('You’re settled up')}</Text>}
            {p.userId ? null : <Text variant="small" tone="textMuted">{t('{name} doesn’t have an account yet.', { name: p.name })}</Text>}
          </View>
        </Row>
        {p.balances.length || (!p.userId && direct) ? (
          <Row gap={10}>
            {p.balances.length ? <Button small label={t('Settle up')} onPress={() => router.push(`/friend/${here}/settle`)} style={{ flex: 1, minHeight: 48 }} /> : null}
            {owing ? <Button kind="secondary" small label={t('Remind')} onPress={() => router.push(`/remind?group=${owing.group.id}&from=${owing.member.id}&to=${owing.group.myMemberId}&currency=${above(owing.balances)[0]!.currency}`)} style={{ flex: 1, minHeight: 48 }} />
              : !p.userId && direct ? <Button kind="secondary" small label={t('Invite')} onPress={() => router.push(`/group/${direct.group.id}/invite?member=${direct.member.id}`)} style={{ flex: 1, minHeight: 48 }} /> : null}
          </Row>
        ) : null}
      </Panel>
      {unlinked.length ? <Banner icon="link" action={{ label: t('Connect'), onPress: connect }}>{t('{name} has joined. Let them see the places you share too?', { name: p.name })}</Banner> : null}
      {shared.length ? <><Section title={t('Groups you share')} /><List>{shared.map((x) => <ListRow key={x.group.id} chevron={!x.balances.length} left={<IconTile icon={groupIcon[x.group.type]} color={x.group.color} />} title={x.group.name} {...(x.balances.length ? { right: <Owed balances={x.balances} plus={t('owes you')} minus={t('you owe')} /> } : { subtitle: t('Nothing between you two') })} onPress={() => router.push(`/group/${x.group.id}`)} />)}</List></> : null}
      {direct ? <Section title={t('Just you two')} /> : null}
    </View>
  );
}
export default function FriendPage() {
  const { key, expense } = useLocalSearchParams<{ key: string; expense?: string }>();
  const router = useRouter();
  const wide = useWide();
  const c = useColors();
  const person = usePerson(key);
  const [menu, setMenu] = useState(false);
  const [, save] = useExport({ person: key });
  const p = person.data;
  if (expense && !wide) return <Redirect href={`/expense/${expense}`} />;
  const direct = p?.places.find((x) => x.group.hidden);
  const then = (work: () => void) => () => { setMenu(false); setTimeout(work, 280); };
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <Page tab back="/friends" title={p?.name ?? t('Friend')} scroll={false} actions={p ? <IconButton name="more" label={t('More about {name}', { name: p.name })} onPress={() => setMenu(true)} /> : null}>
        <Gate of={person}>{(d) => d.directGroupId ? <Direct p={d} groupId={d.directGroupId} selected={expense} onOpen={(e) => (wide ? router.setParams({ expense: e }) : router.push(`/expense/${e}`))} /> : <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: wide ? 24 : PLUS.room }}><Header p={d} /></ScrollView>}</Gate>
      </Page>
      {wide && expense ? (
        <SideColumn>
          <Panel style={{ backgroundColor: c.surface, borderRadius: 22, padding: 18, gap: 14, borderWidth: 1, borderColor: c.edge }}><Row><Text variant="heading" style={{ flex: 1 }}>{t('Expense')}</Text><IconButton fill={c.subtle} name="close" label={t('Close expense')} onPress={() => router.setParams({ expense: undefined })} /></Row><ExpenseDetail key={expense} id={expense} onGone={() => router.setParams({ expense: undefined })} /></Panel>
        </SideColumn>
      ) : null}
      {p ? (
        <Sheet open={menu} onClose={() => setMenu(false)} title={p.name} picture={<Avatar name={p.name} id={p.key} size={42} />}>
          <List>
            {settingRow('plus', t('Add an expense'), '', then(() => router.push(`/expense/new?person=${encodeURIComponent(key)}`)))}
            {p.friend ? settingRow('edit', t('Change name or details'), '', then(() => router.push(`/friend/${encodeURIComponent(key)}/edit`))) : null}
            {!p.userId && direct ? settingRow('link', t('Invite'), t('So they see the same balance'), then(() => router.push(`/group/${direct.group.id}/invite?member=${direct.member.id}`))) : null}
            {direct ? settingRow('repeat', t('Repeating expenses'), '', then(() => router.push(`/group/${direct.group.id}/recurring`))) : null}
            {settingRow('download', t('Export'), t('Excel or CSV file'), then(save))}
          </List>
        </Sheet>
      ) : null}
    </View>
  );
}
function Direct({ p, groupId, onOpen, selected }: { p: Person; groupId: string; onOpen: (id: string) => void; selected?: string | undefined }) {
  const group = useGroup(groupId);
  const expenses = useExpenses(groupId);
  return (
    <Gate of={group}>
      {(g) => <ExpenseList expenses={expenses.data ?? NONE} loadMore={expenses.loadMore} loadingMore={expenses.loadingMore} group={g} onOpen={onOpen} selected={selected} header={<Header p={p} />}
        empty={expenses.data ? <Empty icon="receipt" title={t('Nothing between just you two')} body={t('Expenses you add here are only for you and {name}.', { name: p.name })} /> : <View style={{ paddingTop: 16 }}><Gate of={expenses}>{() => null}</Gate></View>} />}
    </Gate>
  );
}
