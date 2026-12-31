import type { Group } from '@app/contract';
import { myBalances, useExpenses, useGroup, useRecurring } from '@app/data';
import { Redirect, useLocalSearchParams, useRouter } from '@app/nav';
import { Avatar, Banner, Button, Empty, IconButton, List, ListRow, Row, Segments, Sheet, tabular, Text, useColors, useWide, Panel, PinnedBar, SideColumn } from '@app/ui';
import { useState } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';
import { GroupBalances } from '@/components/balances';
import { ExpenseDetail } from '@/components/expense-detail';
import { ExpenseList } from '@/components/expense-list';
import { useArchive } from '@/components/archive';
import { useExport } from '@/components/export';
import { GroupNotes } from '@/components/group-notes';
import { GroupTotals } from '@/components/group-totals';
import { usePinnedTabs } from '@/components/pinned-tabs';
import { Gate, Page, useAction } from '@/components/page';
import { PaymentSheet } from '@/components/payment-sheet';
import { openSettings, settingRow } from '@/components/settings-sheet';
import { Section } from '@/components/rows-people';
import { useNewExpense } from '@/components/tab-bar';
import { activeMembers, abs, canWrite, money, nameIn, plural } from '@/components/words';
import { GroupPicture } from '@/components/group-picture';
import { maybeMe, useThisIsMe } from '@/components/this-is-me';

type Tab = 'expenses' | 'balances' | 'totals' | 'notes';
const NONE: never[] = [];
/** What the group means for you, beside the expenses on wide screens. */
function Standing({ g }: { g: Group }) {
  const c = useColors();
  const mine = myBalances(g);
  const debts = g.debts.filter((d) => d.from === g.myMemberId || d.to === g.myMemberId);
  const names = (cur: string, up: boolean) => debts.filter((d) => d.currency === cur && (d.to === g.myMemberId) === up).map((d) => nameIn(g, up ? d.from : d.to));
  const who = (cur: string, up: boolean) => { const l = names(cur, up); return l.length ? t(up ? 'from {names}' : 'to {names}', { names: l.length > 2 ? `${l.slice(0, 2).join(', ')} ${t('and {n} more', { n: l.length - 2 })}` : l.join(` ${t('and')} `) }) : ''; };
  return (
    <View testID="group-balance" style={{ backgroundColor: c.surface, borderRadius: 22, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: c.edge }}>
      <View style={{ flex: 1, gap: 6 }}>
        {mine.map((b, i) => {
          const up = b.amountMinor > 0n;
          return (
            <View key={b.currency}>
              <Text variant="small" tone="textMuted">{up ? t('You get back') : t('You owe')}</Text>
              <Text variant={i ? 'title' : 'amount'} role="none" tone={up ? 'positive' : 'negative'} style={tabular} numberOfLines={1} adjustsFontSizeToFit>{money({ ...b, amountMinor: abs(b.amountMinor) })}</Text>
              {who(b.currency, up) ? <Text variant="small" tone="textMuted">{who(b.currency, up)}</Text> : null}
            </View>
          );
        })}
        {mine.length ? null : <Text variant="heading" role="none">{g.debts.length ? t('You owe nothing here, but others still do') : t('You’re settled up here')}</Text>}
      </View>
    </View>
  );
}
/** The top of a group on phones: its picture and name, what it means for you, and the one thing to do next. */
function Head({ g, empty }: { g: Group; empty: boolean }) {
  const router = useRouter();
  const add = useNewExpense();
  const [paying, setPaying] = useState(false);
  const mine = myBalances(g);
  const debts = g.debts.filter((d) => d.from === g.myMemberId || d.to === g.myMemberId);
  const only = debts.length === 1 ? debts[0]! : null;
  const line = (b: (typeof mine)[number]) => {
    const up = b.amountMinor > 0n;
    const names = debts.filter((d) => d.currency === b.currency && (d.to === g.myMemberId) === up).map((d) => nameIn(g, up ? d.from : d.to));
    const who = names.length > 2 ? `${names.slice(0, 2).join(', ')} ${t('and {n} more', { n: names.length - 2 })}` : names.join(` ${t('and')} `);
    return (
      <Text key={b.currency} center>
        {up ? t('You get back') : t('You owe')} <Text variant="strong" tone={up ? 'positive' : 'negative'} style={[tabular, { fontFamily: 'Figtree_700Bold' }]}>{money({ ...b, amountMinor: abs(b.amountMinor) })}</Text>{who ? ` ${t(up ? 'from {names}' : 'to {names}', { names: who })}` : ''}
      </Text>
    );
  };
  const button = { minHeight: 50, paddingHorizontal: 32, marginTop: 10 };
  return (
    <View testID="group-balance" style={{ alignItems: 'center', gap: 4 }}>
      <GroupPicture g={g} size={64} />
      <Text variant="display" center numberOfLines={2} style={{ marginTop: 6 }}>{g.name}</Text>
      {empty ? <Text center style={{ maxWidth: 300 }}>{t('No expenses yet. Add the first one, and we’ll keep count.')}</Text>
        : mine.length ? mine.map(line) : <Text center>{g.debts.length ? t('You owe nothing here, but others still do') : t('Everyone is settled up')}</Text>}
      {!canWrite(g) ? null : g.debts.length ? <Button label={t('Settle up')} onPress={() => (only ? setPaying(true) : router.push(`/group/${g.id}/settle`))} style={button} />
        : <Button label={t('Add an expense')} onPress={add} style={button} />}
      <PaymentSheet group={g} debt={paying ? only : null} onClose={() => setPaying(false)} />
    </View>
  );
}
/** After an import you can be in a group twice: as yourself, and under the name from the other app. */
function TwiceHere({ g }: { g: Group }) {
  const [busy, run] = useAction();
  const thisIsMe = useThisIsMe(g);
  const twin = maybeMe(g);
  if (!twin) return null;
  return <Banner icon="person" action={{ label: t('This is me'), onPress: () => { if (!busy) void run(() => thisIsMe(twin)); } }}>{t('Are you also {name}? The old entries are under that name, so they don’t count for you yet.', { name: twin.name })}</Banner>;
}
/** In place of the expenses of a new group: the people in it, and ways to add more. */
function WhoIsComing({ g }: { g: Group }) {
  const router = useRouter();
  const people = activeMembers(g);
  return (
    <View style={{ gap: 14, paddingTop: 14 }}>
      <Section title={t('Who’s coming?')} />
      <List>
        {people.slice(0, 6).map((m) => <ListRow key={m.id} left={<Avatar name={m.name} id={m.userId ? `u_${m.userId}` : m.id} />} title={m.id === g.myMemberId ? t('You') : m.name} />)}
        {people.length > 6 ? settingRow('people-two', t('Members'), plural(people.length, 'person', 'people'), () => router.push(`/group/${g.id}/members`)) : null}
        {canWrite(g) ? settingRow('link', t('Invite people'), t('Send a link or show a QR code'), () => router.push(`/group/${g.id}/invite`)) : null}
        {canWrite(g) ? settingRow('add-person', t('Add a name'), t('They don’t need the app'), () => router.push(`/group/${g.id}/members`)) : null}
      </List>
    </View>
  );
}
function Menu({ g, open, onClose }: { g: Group; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const rules = useRecurring(g.id, open).data?.length ?? 0;
  const [, save] = useExport({ groupId: g.id });
  const then = (work: () => void) => () => { onClose(); setTimeout(work, 280); };
  const go = (href: string) => then(() => router.push(href));
  const write = canWrite(g);
  const archive = useArchive(g);
  return (
    <Sheet open={open} onClose={onClose} title={g.name} picture={<GroupPicture g={g} size={42} />}>
      {write ? <List>{[settingRow('edit', t('Edit group'), t('Name, photo, type and colour'), go(`/group/${g.id}/edit`))]}</List> : null}
      <List>
        {settingRow('people-two', t('Members'), plural(activeMembers(g).length, 'person', 'people'), go(`/group/${g.id}/members`))}
        {settingRow('settings', t('Settings'), t('Currency, categories, how debts work'), go(`/group/${g.id}/settings`))}
        {write ? settingRow('upload', t('Bring in old expenses'), t('From any other app'), go(`/group/${g.id}/import`)) : null}
        {settingRow('download', t('Export'), t('Excel or CSV file'), then(save))}
        {settingRow('archive', g.archivedAt ? t('Take out of the archive') : t('Archive'), g.archivedAt ? t('Show it with your other groups again') : t('Hide it only for you, keep everything'), then(archive))}
        {g.lastExpenseOn ? null : settingRow('comment', t('Notes'), t('Things everyone should know'), then(() => router.setParams({ tab: 'notes' })))}
      </List>
      <List>
        {write ? settingRow('repeat', t('Repeating expenses'), rules ? plural(rules, 'expense') : t('Rent, Wi-Fi and more'), go(`/group/${g.id}/recurring`)) : null}
        {settingRow('search', t('Search this group'), '', go(`/search?group=${g.id}`))}
        {settingRow('history', t('History'), t('Every change'), go(`/group/${g.id}/history`))}
      </List>
      <List>{[settingRow('filter', t('App settings'), '', then(openSettings))]}</List>
    </Sheet>
  );
}
export default function GroupPage() {
  const { id, expense, tab: asked } = useLocalSearchParams<{ id: string; expense?: string; tab?: string }>();
  const router = useRouter();
  const wide = useWide();
  const c = useColors();
  const group = useGroup(id);
  const expenses = useExpenses(id);
  const [menu, setMenu] = useState(false);
  const pin = usePinnedTabs(asked ?? '');
  const g = group.data;
  if (g?.hidden) {
    const other = g.members.find((m) => m.id !== g.myMemberId);
    return <Redirect href={`/friend/${encodeURIComponent(other?.userId ? `u_${other.userId}` : other?.friendId ? `f_${other.friendId}` : `m_${other?.id}`)}`} />;
  }
  if (expense && !wide) return <Redirect href={`/expense/${expense}`} />;
  // On wide screens the balances are always on the right, so they need no tab.
  const tab: Tab = asked === 'totals' || asked === 'notes' || (asked === 'balances' && !wide) ? asked : 'expenses';
  const options = [{ key: 'expenses' as Tab, label: t('Expenses') }, ...(wide ? [] : [{ key: 'balances' as Tab, label: t('Balances') }]), { key: 'totals' as Tab, label: t('Totals') }, { key: 'notes' as Tab, label: t('Notes') }];
  const people = () => router.push(`/group/${id}/members`);
  const tabs = <Segments<Tab> role="tablist" label={t('Parts of this group')} value={tab} onChange={(next) => { pin.keep(); router.setParams({ tab: next === 'expenses' ? undefined : next }); }} options={options} />;
  // A new group on a phone has nothing to show in its tabs yet.
  const empty = !!g && !g.lastExpenseOn && !g.debts.length && expenses.data?.length === 0;
  const fresh = empty && !wide && tab === 'expenses';
  const box = wide ? { width: 440, maxWidth: '100%' as const } : undefined;
  const over = (below: number) => (!fresh ? <PinnedBar on={pin.pinned} opacity={pin.opacity} below={below}><View style={box}>{tabs}</View></PinnedBar> : null);
  const top = (g: Group) => (
    <View onLayout={pin.onTop} style={{ gap: 14 }}>
      {wide ? null : <Head g={g} empty={empty} />}
      {fresh ? null : <View onLayout={pin.onTabs} {...(pin.pinned ? { 'aria-hidden': true } : {})} style={wide ? { width: 440, maxWidth: '100%', marginBottom: tab === 'expenses' ? 14 : 0 } : { marginTop: 4 }}>{tabs}</View>}
      <TwiceHere g={g} />
      {g.joinRequests ? <Banner icon="add-person" action={{ label: t('Review'), onPress: people }}>{t('{count} to join', { count: plural(g.joinRequests, 'request') })}</Banner> : null}
      {g.archivedAt ? <Banner icon="archive">{t('You archived this group. The others in it still see it as before.')}</Banner> : null}
    </View>
  );
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <Page tab back="/groups" {...(wide ? { title: g?.name ?? t('Group') } : { fade: 420 })} scroll={tab !== 'expenses'} scrollRef={pin.page} onScroll={pin.onScroll} onContentSizeChange={pin.settle} over={over(0)} picture={wide && g ? <GroupPicture g={g} size={52} /> : undefined}
        actions={g ? <>{wide ? <><Button kind="neutral" small icon="add-person" label={t('Members')} onPress={people} />{canWrite(g) && g.debts.length ? <Button small label={t('Settle up')} onPress={() => router.push(`/group/${id}/settle`)} /> : null}</> : <IconButton name="add-person" label={t('Members')} onPress={people} />}<IconButton name="more" label={t('Group menu')} onPress={() => setMenu(true)} /></> : null}>
        <Gate of={group}>
          {(g) => tab === 'expenses' ? (
            <ExpenseList
              expenses={expenses.data ?? NONE} loadMore={expenses.loadMore} loadingMore={expenses.loadingMore} group={g} onOpen={(e) => (wide ? router.setParams({ expense: e }) : router.push(`/expense/${e}`))} selected={expense} header={top(g)} listRef={pin.list} onScroll={pin.onScroll} onContentSizeChange={pin.settle} over={over}
              empty={fresh ? <WhoIsComing g={g} /> : expenses.data ? (
                <Empty icon="receipt" title={t('No expenses yet')} body={activeMembers(g).length > 1 ? t('Add the first one and the balance is worked out for you.') : t('You’re the only one here. Add people first, then share costs.')}>
                  {activeMembers(g).length > 1 ? null : <Button icon="add-person" label={t('Add people')} onPress={() => router.push(`/group/${id}/members`)} />}
                </Empty>
              ) : <View style={{ paddingTop: 20 }}><Gate of={expenses}>{() => null}</Gate></View>}
            />
          ) : <>{top(g)}{tab === 'balances' ? <GroupBalances group={g} /> : tab === 'totals' ? <GroupTotals group={g} /> : <GroupNotes group={g} />}</>}
        </Gate>
      </Page>
      {wide && g ? (
        <SideColumn>
          {expense ? <Panel style={{ backgroundColor: c.surface, borderRadius: 22, padding: 18, gap: 14, borderWidth: 1, borderColor: c.edge }}><Row><Text variant="heading" style={{ flex: 1 }}>{t('Expense')}</Text><IconButton fill={c.subtle} name="close" label={t('Close expense')} onPress={() => router.setParams({ expense: undefined })} /></Row><ExpenseDetail key={expense} id={expense} onGone={() => router.setParams({ expense: undefined })} /></Panel> : <><Standing g={g} /><GroupBalances group={g} /></>}
        </SideColumn>
      ) : null}
      {g ? <Menu g={g} open={menu} onClose={() => setMenu(false)} /> : null}
    </View>
  );
}
