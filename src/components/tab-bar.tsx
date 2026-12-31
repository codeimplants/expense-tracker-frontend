import { useGlobalSearchParams, useRouter, useScreenName } from '@app/nav';
import { Icon, Move, PLUS, Text, useColors, type IconName } from '@app/ui';
import { memo, useId, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { t, useSpoken } from '@/i18n';
import { isWeb } from './device';

export type Tab = 'Home' | 'Groups' | 'Khata' | 'Friends';
export const TABS: readonly (readonly [Tab, string, IconName])[] = [['Home', '/', 'house'], ['Groups', '/groups', 'people-two'], ['Khata', '/khata', 'khata'], ['Friends', '/friends', 'friends']];
/** The pages that keep the bar at the bottom, and the tab each belongs to. */
export const TAB_OF: Record<string, Tab> = { Home: 'Home', Groups: 'Groups', Group: 'Groups', Khata: 'Khata', KhataPage: 'Khata', Friends: 'Friends', Friend: 'Friends' };

/** An expense started from a group or a friend begins with them. */
export function useNewExpense(): () => void {
  const router = useRouter();
  const name = useScreenName();
  const { id, key } = useGlobalSearchParams<{ id?: string; key?: string }>();
  return () => router.push(name.startsWith('Group') && id ? `/expense/new?group=${id}` : name.startsWith('Friend') && key ? `/expense/new?person=${encodeURIComponent(key)}` : '/expense/new');
}
/** The round button adds what the page is about. In a khata that is a payment, not an expense shared with others. */
function useAdd(): { label: string; run: () => void } {
  const router = useRouter();
  const name = useScreenName();
  const expense = useNewExpense();
  if (name === 'Khata') return { label: t('New khata'), run: () => router.push('/khata/new') };
  if (name === 'KhataPage') return { label: t('Add an entry'), run: () => router.setParams({ add: 'paid' }) };
  return { label: t('Add expense'), run: expense };
}
const R = PLUS.size / 2;
const NOTCH = R + PLUS.gap;
/** The top edge of the bar. It bends softly into the gap around the button on the left, and comes out of it sharply on the right. */
const edge = (x: number, width: number) => `M0 0.5 H${x - 60} C${x - 46} 0.5 ${x - 35.7} 18 ${x - 23.8} 28.2 A${NOTCH} ${NOTCH} 0 0 0 ${x + NOTCH} 0.5 H${width}`;
export const TabBar = memo(function TabBar({ front }: { front: Tab }) {
  useSpoken();
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const add = useAdd();
  const [width, setWidth] = useState(useWindowDimensions().width);
  const glow = `glow${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const tab = ([name, href, icon]: (typeof TABS)[number]) => {
    const on = front === name;
    const label = t(name);
    return (
      <Pressable key={name} role={isWeb ? 'link' : 'tab'} aria-label={label} {...(isWeb ? { 'aria-current': on ? 'page' : undefined } : { 'aria-selected': on })} onPress={() => router.navigate(href)} style={{ flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        <View><Move key={on ? 'on' : 'off'} from={on ? { scale: 0.8 } : {}} ms={160}><Icon name={icon} size={24} color={on ? c.accent : c.textMuted} /></Move></View>
        <Text variant="tab" tone={on ? 'accent' : 'textMuted'} maxFontSizeMultiplier={1.3} numberOfLines={1}>{label}</Text>
      </Pressable>
    );
  };
  const pad = Math.max(12, insets.bottom + 4);
  const height = 64 + pad;
  return (
    <View pointerEvents="box-none" role={isWeb ? 'navigation' : 'tablist'} aria-label={t('Main')} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ marginTop: -(R + NOTCH), paddingTop: R }}>
      <Svg aria-hidden pointerEvents="none" width={width} height={height} style={{ position: 'absolute', left: 0, bottom: 0 }}>
        <Path d={`${edge(width / 2, width)} V${height} H0 Z`} fill={c.surface} />
        <Path d={edge(width / 2, width)} fill="none" stroke={c.border} strokeWidth={1} />
      </Svg>
      <View pointerEvents="box-none" style={{ flexDirection: 'row', paddingTop: 12, paddingHorizontal: 10, paddingBottom: pad }}>
        {TABS.slice(0, 2).map(tab)}
        <View pointerEvents="none" style={{ width: NOTCH * 2 + 18 }} />
        {TABS.slice(2).map(tab)}
      </View>
      <Pressable role="button" aria-label={add.label} testID="add-expense" onPress={add.run} style={({ pressed }) => ({ position: 'absolute', top: 0, left: width / 2 - R, width: PLUS.size, height: PLUS.size, borderRadius: R, transform: [{ scale: pressed ? 0.94 : 1 }], shadowColor: c.glow[1], shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 6, backgroundColor: c.glow[1] })}>
        <Svg aria-hidden width={PLUS.size} height={PLUS.size}>
          <Defs><LinearGradient id={glow} x1="0.1" y1="0" x2="0.9" y2="1"><Stop offset={0} stopColor={c.glow[0]} /><Stop offset={1} stopColor={c.glow[1]} /></LinearGradient></Defs>
          <Circle cx={R} cy={R} r={R} fill={`url(#${glow})`} />
        </Svg>
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={28} color={c.onBrand} /></View>
      </Pressable>
    </View>
  );
});
