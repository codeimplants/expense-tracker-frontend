import { useNotifications } from '@app/data';
import { useGlobalSearchParams, useRouter, useScreenName } from '@app/nav';
import { Icon, Move, Text, useColors, type IconName } from '@app/ui';
import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, useSpoken } from '@/i18n';
import { isWeb } from './device';

export type Tab = 'Home' | 'Groups' | 'Friends' | 'Activity';
export const TABS: readonly (readonly [Tab, string, IconName])[] = [['Home', '/', 'house'], ['Groups', '/groups', 'people-two'], ['Friends', '/friends', 'friends'], ['Activity', '/activity', 'bell']];
/** The pages that keep the bar at the bottom, and the tab each belongs to. */
export const TAB_OF: Record<string, Tab> = { Home: 'Home', Groups: 'Groups', Group: 'Groups', Friends: 'Friends', Friend: 'Friends', Activity: 'Activity' };

/** An expense started from a group or a friend begins with them. */
export function useNewExpense(): () => void {
  const router = useRouter();
  const name = useScreenName();
  const { id, key } = useGlobalSearchParams<{ id?: string; key?: string }>();
  return () => router.push(name.startsWith('Group') && id ? `/expense/new?group=${id}` : name.startsWith('Friend') && key ? `/expense/new?person=${encodeURIComponent(key)}` : '/expense/new');
}
export const TabBar = memo(function TabBar({ front }: { front: Tab }) {
  useSpoken();
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const unread = useNotifications().unread;
  const add = useNewExpense();
  const tab = ([name, href, icon]: (typeof TABS)[number]) => {
    const on = front === name;
    const label = t(name);
    return (
      <Pressable key={name} role={isWeb ? 'link' : 'tab'} aria-label={name === 'Activity' && unread ? `${label}, ${t('{n} new', { n: unread })}` : label} {...(isWeb ? { 'aria-current': on ? 'page' : undefined } : { 'aria-selected': on })} onPress={() => router.navigate(href)} style={{ flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        <View><Move key={on ? 'on' : 'off'} from={on ? { scale: 0.8 } : {}} ms={160}><Icon name={icon} size={24} color={on ? c.accent : c.textMuted} /></Move>{name === 'Activity' && unread ? <View style={{ position: 'absolute', top: -2, right: -3, width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: c.surface, backgroundColor: c.negative }} /> : null}</View>
        <Text variant="tab" tone={on ? 'accent' : 'textMuted'} maxFontSizeMultiplier={1.3} numberOfLines={1}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View role={isWeb ? 'navigation' : 'tablist'} aria-label={t('Main')} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.surface, paddingTop: 8, paddingHorizontal: 8, paddingBottom: Math.max(8, insets.bottom) }}>
      {TABS.slice(0, 2).map(tab)}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Pressable role="button" aria-label={t('Add expense')} onPress={add} style={({ pressed }) => ({ width: 56, height: 52, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brand, opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] })}><Icon name="plus" size={28} color={c.onBrand} /></Pressable>
      </View>
      {TABS.slice(2).map(tab)}
    </View>
  );
});
