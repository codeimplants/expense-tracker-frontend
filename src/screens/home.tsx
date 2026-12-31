import { useFriends, useGroups, useLatest, useNotifications, useOverall, useSession, type Latest, type Person } from '@app/data';
import { formatMoney } from '@app/money';
import { useRouter } from '@app/nav';
import { cardFill, Avatar, Button, dateText, Icon, IconButton, IconTile, List, ListRow, Row, tabular, Text, useColors, useWide, type IconName } from '@app/ui';
import type { Group } from '@app/contract';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { t } from '@/i18n';
import { JoinSheet } from '@/components/join-sheet';
import { Overall } from '@/components/overall';
import { Gate, Page } from '@/components/page';
import { ExpenseRow } from '@/components/rows';
import { GroupList, Section } from '@/components/rows-people';
import { groupIcon } from '@/components/sidebar';
import { openSettings } from '@/components/settings-sheet';
import { useNewExpense } from '@/components/tab-bar';
import { Halves } from '@/components/wall';
import { abs, above, activeMembers, amounts, groupTitle, transferText } from '@/components/words';

/** Somebody you can settle with now, with the one thing to do about it. */
export function ToSettle({ p }: { p: Person }) {
  const router = useRouter();
  const up = above(p.balances);
  const owing = up.length ? p.places.find((x) => above(x.balances).length) : undefined;
  const list = up.length ? up : p.balances;
  const here = encodeURIComponent(p.key);
  const amount = amounts(list);
  return (
    <Row style={{ paddingRight: 16 }}>
      <View style={{ flex: 1 }}>
        <ListRow left={<Avatar name={p.name} id={p.key} />} title={p.name} label={`${p.name}, ${up.length ? t('owes you') : t('you owe')} ${amount}`} onPress={() => router.push(`/friend/${here}`)}
          subtitle={<Text variant="small" tone="textMuted">{up.length ? t('owes you') : t('you owe')} <Text variant="small" tone={up.length ? 'positive' : 'negative'} style={[tabular, { fontFamily: 'Figtree_700Bold' }]}>{amount}</Text></Text>} />
      </View>
      {owing ? <Button small kind="secondary" label={t('Remind')} onPress={() => router.push(`/remind?group=${owing.group.id}&from=${owing.member.id}&to=${owing.group.myMemberId}&currency=${above(owing.balances)[0]!.currency}`)} />
        : <Button small label={t('Pay')} onPress={() => router.push(`/friend/${here}/settle`)} />}
    </Row>
  );
}
const size = (p: Person) => p.balances.reduce((m, b) => (abs(b.amountMinor) > m ? abs(b.amountMinor) : m), 0n);
/** What most first groups are for. Choosing one opens the form with it filled in. */
const STARTS = () => [
  { type: 'trip', title: t('Trip'), detail: t('Hotels, taxis, food'), color: '#0369A1' },
  { type: 'home', title: t('Home'), detail: t('Rent, bills, groceries'), color: '#B45309' },
  { type: 'couple', title: t('Couple'), detail: t('Everyday spending'), color: '#BE185D' },
  { type: 'event', title: t('Event'), detail: t('Party or night out'), color: '#6D28D9' },
] as const;
function Start({ type, title, detail, color }: ReturnType<typeof STARTS>[number]) {
  const c = useColors();
  const router = useRouter();
  const wide = useWide();
  return (
    <Pressable role="button" aria-label={`${t('Make a group')}: ${title}. ${detail}`} onPress={() => router.push(`/group/new?type=${type}`)}
      style={(state: { pressed: boolean; hovered?: boolean }) => ({ flexGrow: 1, flexBasis: wide ? '20%' : '40%', minWidth: 0, padding: 14, gap: 10, borderRadius: 20, backgroundColor: cardFill(c, state, c.surface), borderWidth: 1, borderColor: c.edge })}>
      <IconTile icon={groupIcon[type]} color={color} size={44} />
      <View><Text variant="strong">{title}</Text><Text variant="small" tone="textMuted">{detail}</Text></View>
    </Pressable>
  );
}
/** Home before anything has been shared: the best first step, and three other ways to begin. */
function Welcome() {
  const router = useRouter();
  const add = useNewExpense();
  const [joining, setJoining] = useState(false);
  return (
    <>
      <View style={{ alignItems: 'center', gap: 6, paddingBottom: 4 }}>
        <Halves size={116} />
        <Text variant="display" center style={{ marginTop: 8 }}>{t('Enjoy together, split fairly')}</Text>
        <Text center style={{ maxWidth: 320 }}>{t('Trips, rent or dinner: add what you spend, and we’ll tell you who pays whom.')}</Text>
      </View>
      <Section title={t('What’s your first group for?')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{STARTS().map((s) => <Start key={s.type} {...s} />)}</View>
      <Section title={t('Or start another way')} />
      <List>
        <ListRow chevron left={<IconTile icon="receipt" color="#7048E8" />} title={t('Add an expense')} subtitle={t('With anyone, no group needed')} onPress={add} />
        <ListRow chevron left={<IconTile icon="add-person" color="#D6336C" />} title={t('Add a friend')} subtitle={t('Share costs between the two of you')} onPress={() => router.push('/friend/new')} />
        <ListRow chevron left={<IconTile icon="link" color="#12805C" />} title={t('Join a group')} subtitle={t('Type its ID or open an invite link')} onPress={() => setJoining(true)} />
      </List>
      <JoinSheet open={joining} onClose={() => setJoining(false)} />
    </>
  );
}
/** Instead of "all settled up", which says little to somebody who has not added anything. */
const Ready = () => (
  <View testID="overall" style={{ paddingHorizontal: 4, gap: 4 }}>
    <Text variant="display">{t('Ready when you are')}</Text>
    <Text tone="textMuted">{t('Add what somebody paid, and we’ll work out who pays whom.')}</Text>
  </View>
);
/** While there is little to show: the first expense if there is none yet, and what else can be done from here. */
function Next({ groups, fresh }: { groups: readonly Group[]; fresh: boolean }) {
  const c = useColors();
  const router = useRouter();
  const add = useNewExpense();
  const [joining, setJoining] = useState(false);
  const alone = groups.find((g) => activeMembers(g).length === 1);
  const tile = (icon: IconName, color: string, title: string, onPress: () => void) => (
    <Pressable key={title} role="button" aria-label={title} onPress={onPress}
      style={(state: { pressed: boolean; hovered?: boolean }) => ({ flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 6, gap: 8, borderRadius: 20, backgroundColor: cardFill(c, state, c.surface), borderWidth: 1, borderColor: c.edge })}>
      <IconTile icon={icon} color={color} size={44} /><Text variant="label" center numberOfLines={2}>{title}</Text>
    </Pressable>
  );
  return (
    <>
      {fresh ? <Button icon="plus" label={t('Add your first expense')} onPress={add} /> : null}
      <Section title={t('What’s next?')} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {alone ? tile('link', '#12805C', t('Invite people'), () => router.push(`/group/${alone.id}/invite`)) : tile('add-person', '#D6336C', t('Add a friend'), () => router.push('/friend/new'))}
        {tile('people-two', '#0369A1', t('New group'), () => router.push('/group/new'))}
        {tile('qr', '#7048E8', t('Join a group'), () => setJoining(true))}
      </View>
      <JoinSheet open={joining} onClose={() => setJoining(false)} />
    </>
  );
}
/** Shown when nobody owes anything: the payment that got you there. */
function LastPayment({ last }: { last: Latest }) {
  const router = useRouter();
  const c = useColors();
  const { expense, group } = last;
  return (
    <List>{[<ListRow key="last" onPress={() => router.push(`/expense/${expense.id}`)} title={t('Last payment')} subtitle={[transferText(expense, group), group.hidden ? '' : group.name, dateText(expense.occurredOn)].filter(Boolean).join(' · ')}
      left={<View aria-hidden style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.positiveSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" color={c.positive} /></View>}
      right={<Text variant="heading" role="none" style={tabular}>{formatMoney(expense.amountMinor, expense.currency)}</Text>} />]}</List>
  );
}
export default function Home() {
  const router = useRouter();
  const wide = useWide();
  const { profile } = useSession();
  const overall = useOverall();
  const groups = useGroups();
  const people = useFriends().data?.filter((p) => p.balances.length).sort((a, b) => (size(a) > size(b) ? -1 : 1)) ?? [];
  const recent = useLatest(20);
  const unread = useNotifications().unread;
  const latest = recent?.slice(0, wide ? 5 : 3);
  const link = (label: string, href: string) => <Button kind="plain" small label={label} onPress={() => router.navigate(href)} style={{ paddingHorizontal: 8, marginRight: -4 }} />;
  const hello = t('Hi {name}', { name: profile?.name.trim().split(/\s+/)[0] ?? '' });
  const open = groups.data?.filter((g) => !g.archivedAt) ?? [];
  // Friends' own hidden groups count too: once anything was shared, this is no longer somebody's first visit.
  const used = useGroups({ hidden: true }).data?.some((g) => !g.archivedAt && g.lastExpenseOn);
  const first = !open.length && !people.length && !used;
  const sums = overall.data;
  const settled = !!sums && !sums.net.length && !sums.owed.length && !sums.owe.length;
  const paid = settled ? recent?.find((x) => x.expense.kind === 'transfer') : undefined;
  // Groups are there, but nothing was ever added to them.
  const fresh = !first && settled && !used && !recent?.length;
  const little = !first && open.length < 3 && people.length < 3 && !!recent && recent.length < 4;
  const mine = open.length ? <><Section title={t('Your groups')} action={link(t('See all'), '/groups')} /><GroupList groups={open.slice(0, wide ? 6 : 4)} /></> : null;
  const main = (
    <View style={{ gap: 14, flex: wide ? 2 : undefined, minWidth: 0 }}>
      {people.length ? <><Section title={t('To settle')} action={link(t('Settle up'), '/settle')} /><List>{people.slice(0, wide ? 5 : 3).map((p) => <ToSettle key={p.key} p={p} />)}</List></> : null}
      {wide ? null : mine}
      {latest?.length ? <><Section title={t('Latest')} action={link(t('See all'), '/activity?tab=all')} /><List>{latest.map(({ expense, group }) => <ExpenseRow key={expense.id} expense={expense} group={group} showGroup={groupTitle(group)} onPress={(id) => router.push(`/expense/${id}`)} />)}</List></> : null}
    </View>
  );
  return (
    <Page tab {...(sums && first ? { fade: 400 } : {})}
      head={wide ? <Text variant="display" numberOfLines={1}>{hello}</Text> : <Pressable role="link" aria-label={t('Your account')} onPress={() => router.push('/account')} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>{profile ? <Avatar name={profile.name} id={`u_${profile.userId}`} /> : null}<Text variant="title" numberOfLines={1} style={{ flex: 1, fontSize: 16.2 }}>{hello}</Text></Pressable>}
      actions={<>{wide ? <Button kind="neutral" small icon="chart" label={t('Your spending')} onPress={() => router.push('/spending')} /> : <IconButton name="chart" label={t('Your spending')} onPress={() => router.push('/spending')} />}<IconButton name="bell" label={t('Activity')} badge={unread} onPress={() => router.push('/activity')} />{wide ? null : <IconButton name="settings" label={t('App settings')} onPress={openSettings} />}</>}>
      <Gate of={overall}>
        {(sums) => (
          <>
            {first ? <Welcome /> : fresh ? <Ready /> : <Overall {...sums} people={people} />}
            {little && fresh ? <Next groups={open} fresh /> : null}
            {paid ? <LastPayment last={paid} /> : null}
            {first ? null : wide ? (
              <View style={{ flexDirection: 'row', gap: 24, alignItems: 'flex-start' }}>
                {people.length || latest?.length ? main : null}
                <View style={{ flex: 1, minWidth: 300, gap: 14 }}>{mine ?? <Button kind="secondary" icon="plus" label={t('Create a group')} onPress={() => router.push('/group/new')} />}</View>
              </View>
            ) : main}
            {little && !fresh ? <Next groups={open} fresh={false} /> : null}
          </>
        )}
      </Gate>
    </Page>
  );
}
