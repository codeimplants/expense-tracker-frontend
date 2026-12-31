import type { Expense, Group, Synced } from '@app/contract';
import { dayName, PLUS, Pull, radii, Text, useColors, useWide } from '@app/ui';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Animated, SectionList, useWindowDimensions, View, type ScrollViewProps } from 'react-native';
import { isWeb } from './device';
import { useRefresh } from './page';
import { ExpenseRow, TableHead } from './rows';
import { t } from '@/i18n';

interface Day { day: string; data: Synced<Expense>[] }
export type ExpenseListRef = SectionList<Synced<Expense>, Day>;
/** Takes an `Animated.event`. */
const Rows = Animated.createAnimatedComponent(SectionList) as unknown as typeof SectionList<Synced<Expense>, Day>;
/** Expenses under the day they happened, or as one table on wide screens. Only the rows on screen are drawn, so long histories stay quick. */
export function ExpenseList({ expenses, group, onOpen, selected, header, empty, loadMore, loadingMore, over, listRef, onScroll, onContentSizeChange }: {
  expenses: readonly Synced<Expense>[]; group: Group; onOpen: (id: string) => void; selected?: string | undefined; header?: ReactElement; empty?: ReactElement; loadMore?: (() => void) | null; loadingMore?: boolean;
  /** Lies over the top of the list. It is given how far the list starts under the title. */
  over?: ((below: number) => ReactNode) | undefined; listRef?: Ref<ExpenseListRef>; onScroll?: ScrollViewProps['onScroll']; onContentSizeChange?: () => void;
}) {
  const c = useColors();
  const [below, setBelow] = useState(0);
  const refresh = useRefresh();
  const wide = useWide();
  const table = useWindowDimensions().width >= 1280;
  const edge = wide ? 32 : 16;
  const sections = useMemo(() => {
    if (table) return expenses.length ? [{ day: '', data: [...expenses] }] : [];
    const out: { day: string; data: Synced<Expense>[] }[] = [];
    for (const e of expenses) {
      const last = out.at(-1);
      if (last?.day === e.occurredOn) last.data.push(e);
      else out.push({ day: e.occurredOn, data: [e] });
    }
    return out;
  }, [expenses, table]);
  // The row keeps one function, so opening an expense or loading more does not draw every row again.
  const latest = useRef(onOpen);
  useEffect(() => { latest.current = onOpen; });
  const open = useCallback((id: string) => latest.current(id), []);
  return (
    <View onLayout={(e) => setBelow(e.nativeEvent.layout.y)} style={{ flex: 1, marginHorizontal: -edge }}><Pull refresh={refresh}><Rows
      {...(listRef ? { ref: listRef } : {})} {...(onScroll ? { onScroll, scrollEventThrottle: 16 } : {})} {...(onContentSizeChange ? { onContentSizeChange } : {})}
      onEndReachedThreshold={1.5} onEndReached={() => loadMore?.()} removeClippedSubviews={!isWeb} windowSize={9} maxToRenderPerBatch={12}
      ListFooterComponent={loadingMore ? <View style={{ paddingVertical: 16 }}><ActivityIndicator accessibilityLabel={t('Loading older expenses')} color={c.accent} /></View> : null}
      style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: edge, paddingBottom: 24 + (wide ? 0 : PLUS.room) }} sections={sections} keyExtractor={(e) => e.id} stickySectionHeadersEnabled={false} initialNumToRender={16} showsVerticalScrollIndicator={false}
      {...(header ? { ListHeaderComponent: header } : {})} {...(empty ? { ListEmptyComponent: empty } : {})} {...(!isWeb ? { refreshing: refresh.busy, onRefresh: refresh.run } : {})}
      renderSectionHeader={({ section }) => (table ? <View style={{ backgroundColor: c.surface, borderTopLeftRadius: radii.l, borderTopRightRadius: radii.l, borderWidth: 1, borderBottomWidth: 0, borderColor: c.edge }}><TableHead /></View> : <Text variant="small" tone="textMuted" role="heading" style={{ paddingTop: 14, paddingBottom: 8, paddingHorizontal: 4 }}>{dayName(section.day)}</Text>)}
      renderItem={({ item, index, section }) => {
        const [top, end] = [index === 0 && !table ? radii.l : 0, index === section.data.length - 1 ? radii.l : 0];
        return (
          <View style={{ backgroundColor: c.surface, overflow: 'hidden', borderColor: c.edge, borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: end ? 1 : 0, borderTopWidth: index || !table ? 1 : 0, borderTopColor: index ? c.border : c.edge, borderTopLeftRadius: top, borderTopRightRadius: top, borderBottomLeftRadius: end, borderBottomRightRadius: end }}>
            <ExpenseRow expense={item} group={group} selected={item.id === selected} onPress={open} table={table} />
          </View>
        );
      }}
    />{over?.(below)}</Pull></View>
  );
}
