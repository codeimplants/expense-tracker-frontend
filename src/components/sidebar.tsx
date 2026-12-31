import { useGroups, useNotifications, useSession, myBalances, type CurrencyAmount } from '@app/data';
import { useGlobalSearchParams, useRouter, useScreenName, type Href } from '@app/nav';
import { Avatar, Button, Icon, Row, tabular, Text, useColors, type IconName } from '@app/ui';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { t } from '@/i18n';
import { Logo } from './logo';
import { openSettings } from './settings-sheet';
import { TAB_OF, TABS, useNewExpense } from './tab-bar';
import { above, amounts, below, settledWords } from './words';
import { GroupPicture } from './group-picture';

export { groupIcon } from './group-picture';
/** A balance short enough for a side list, still in words. */
export const shortBalance = (list: readonly CurrencyAmount[], plus = t('you get back'), minus = t('you owe')) => {
  const [a, b] = [above(list), below(list)];
  return [a.length ? `${plus} ${amounts(a)}` : '', b.length ? `${minus} ${amounts(b)}` : ''].filter(Boolean).join(', ');
};

function Item({ left, label, say, active, onPress, right }: { left: ReactNode; label: string; say?: string; active?: boolean; onPress: () => void; right?: ReactNode }) {
  const c = useColors();
  return (
    <Pressable role="link" aria-label={say ?? label} aria-current={active ? 'page' : undefined} onPress={onPress} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ minHeight: 46, borderRadius: 15, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: active ? c.accentSoft : pressed || hovered ? c.subtle : 'transparent' })}>
      {left}<Text variant="strong" tone={active ? 'accent' : 'text'} numberOfLines={1} style={{ flex: 1 }}>{label}</Text>{right}
    </Pressable>
  );
}
/** The menu beside every page on wide screens, in the same order as the bar on phones. */
export function Sidebar() {
  const c = useColors();
  const router = useRouter();
  const name = useScreenName();
  const { id } = useGlobalSearchParams<{ id?: string }>();
  const groups = useGroups().data?.filter((g) => !g.archivedAt) ?? [];
  const unread = useNotifications().unread;
  const { profile } = useSession();
  const add = useNewExpense();
  const inGroup = name.startsWith('Group') ? id : undefined;
  const front = inGroup ? 'Groups' : TAB_OF[name];
  const go = (href: Href) => () => router.navigate(href);
  const icon = (n: IconName, on: boolean) => <Icon name={n} size={22} color={on ? c.accent : c.text} />;
  return (
    <View role="navigation" aria-label={t('Main')} style={{ width: 252, backgroundColor: c.surface, borderRightWidth: 1, borderRightColor: c.border, paddingHorizontal: 18, paddingTop: 22, paddingBottom: 14, gap: 16 }}>
      <Pressable role="link" aria-label={t('Home')} onPress={go('/')} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 }}><Logo small /></Pressable>
      <Button icon="plus" label={t('Add expense')} hint={t('Keyboard shortcut: N')} onPress={add} />
      <ScrollView style={{ flex: 1, marginHorizontal: -4 }} contentContainerStyle={{ gap: 4, paddingHorizontal: 4 }} showsVerticalScrollIndicator={false}>
        {TABS.map(([tab, href, i]) => <Item key={tab} left={icon(i, front === tab)} label={t(tab)} active={front === tab} onPress={go(href)} />)}
        <Item left={icon('bell', name === 'Activity')} label={t('Activity')} active={name === 'Activity'} onPress={go('/activity')} {...(unread ? { say: `${t('Activity')}, ${t('{n} new', { n: unread })}`, right: <View style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, justifyContent: 'center', backgroundColor: c.brand }}><Text variant="tab" center tone="onBrand">{unread > 99 ? '99+' : unread}</Text></View> } : {})} />
        <Item left={icon('settings', name === 'Account')} label={t('App settings')} active={name === 'Account'} onPress={openSettings} />
        {groups.length ? <Text variant="small" tone="textMuted" style={{ paddingHorizontal: 12, paddingTop: 14, paddingBottom: 4 }}>{t('Your groups')}</Text> : null}
        {groups.map((g) => {
          const mine = myBalances(g);
          const first = mine[0];
          return <Item key={g.id} left={<GroupPicture g={g} size={28} />} label={g.name} say={`${g.name}, ${shortBalance(mine) || settledWords(g)}`} active={inGroup === g.id} onPress={go(`/group/${g.id}`)} right={first ? <Text variant="small" tone={inGroup === g.id ? 'text' : first.amountMinor > 0n ? 'positive' : 'negative'} style={[tabular, { fontFamily: 'Figtree_600SemiBold' }]}>{amounts([first])}</Text> : null} />;
        })}
      </ScrollView>
      {profile ? <Pressable role="link" aria-label={`${t('Your account')}, ${profile.name}`} onPress={go('/account')} style={{ minHeight: 48 }}><Row style={{ flex: 1, paddingHorizontal: 10 }}><Avatar name={profile.name} id={`u_${profile.userId}`} size={32} /><Text variant="strong" numberOfLines={1} style={{ flex: 1 }}>{profile.name}</Text></Row></Pressable> : null}
    </View>
  );
}
