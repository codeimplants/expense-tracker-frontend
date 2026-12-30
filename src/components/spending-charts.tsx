import { categoryById } from '@app/contract';
import { Card, ColumnChart, Donut, Dot, IconTile, partText, Row, tabular, Text, Track, percent, useColors, weekdayName } from '@app/ui';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { t } from '@/i18n';

/** Charts side by side where there is room, and below each other where there is not. */
export const ChartGrid = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'stretch' }}>{children}</View>;
export function ChartCard({ title, help, children, full }: { title: string; help?: string; children: ReactNode; full?: boolean }) {
  return (
    <Card style={{ flexGrow: 1, flexShrink: 1, flexBasis: full ? '100%' : 330, minWidth: 0 }}>
      <Text variant="heading">{title}</Text>
      {help ? <Text variant="small" tone="textMuted">{help}</Text> : null}
      <View style={{ paddingTop: 14 }}>{children}</View>
    </Card>
  );
}
/** The colour of a category: the biggest ones get their own, and the rest share a grey. */
export function useCategoryColor(order: readonly (string | null)[]): (id: string | null) => string {
  const c = useColors();
  return (id) => c.series[order.indexOf(id)] ?? c.outline;
}
const name = (id: string | null) => t(categoryById(id).name);
/** A ring of the biggest categories, and every category with its amount below it. Choosing one points it out in the other. */
export function CategoryShare({ title, amounts, order, money }: { title: string; amounts: ReadonlyMap<string | null, bigint>; order: readonly (string | null)[]; money: (v: bigint) => string }) {
  const c = useColors();
  const color = useCategoryColor(order);
  const [active, setActive] = useState<string | null>(null);
  const rows = [...amounts].filter(([, v]) => v > 0n).sort(([, a], [, b]) => (a > b ? -1 : 1));
  const total = rows.reduce((n, [, v]) => n + v, 0n);
  const own = (id: string | null) => order.indexOf(id) >= 0 && order.indexOf(id) < c.series.length;
  const small = rows.filter(([id]) => !own(id));
  const rest = small.reduce((n, [, v]) => n + v, 0n);
  const key = (id: string | null) => (own(id) ? id ?? 'none' : 'rest');
  const slices = [
    ...order.slice(0, c.series.length).flatMap((id) => { const v = amounts.get(id) ?? 0n; return v > 0n ? [{ key: id ?? 'none', label: name(id), color: color(id), value: v, valueText: money(v) }] : []; }),
    ...(rest > 0n ? [{ key: 'rest', label: small.length === 1 ? name(small[0]![0]) : t('Smaller categories'), color: c.outline, value: rest, valueText: money(rest) }] : []),
  ];
  if (!rows.length) return <Text tone="textMuted">{t('Nothing spent here yet.')}</Text>;
  return (
    <View style={{ gap: 16 }}>
      <Donut title={title} slices={slices} whole={{ label: t('Total'), valueText: money(total) }} active={active} onChoose={setActive} />
      <View role="list" style={{ gap: 4, marginHorizontal: -8 }}>
        {rows.map(([id, v]) => {
          const on = active === key(id);
          return (
            <View key={id ?? 'none'} role="listitem">
              <Pressable role="button" aria-label={`${name(id)}, ${money(v)}, ${partText(v, total)}`} aria-pressed={on} onPress={() => setActive(on ? null : key(id))} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 14, backgroundColor: on ? c.subtle : 'transparent' }}>
                <IconTile icon={categoryById(id).icon} color={categoryById(id).color} size={36} />
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <Row gap={8}><Dot color={color(id)} /><Text variant="strong" numberOfLines={1} style={{ flex: 1 }}>{name(id)}</Text><Text variant="small" tone="textMuted" style={tabular}>{partText(v, total)}</Text><Text variant="strong" style={tabular}>{money(v)}</Text></Row>
                  <Track part={percent(v, rows[0]![1])} color={color(id)} />
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}
export function WeekdayChart({ title, amounts, money }: { title: string; amounts: ReadonlyMap<number, bigint>; money: (v: bigint) => string }) {
  const days = [1, 2, 3, 4, 5, 6, 7];
  // Opens on the day with the most, which is what the chart is about.
  const top = days.reduce((a, b) => ((amounts.get(b) ?? 0n) > (amounts.get(a) ?? 0n) ? b : a), 1);
  return <ColumnChart title={title} start={String(top)} bars={days.map((d) => ({ key: String(d), label: weekdayName(d), hint: weekdayName(d, 'long'), value: amounts.get(d) ?? 0n, valueText: money(amounts.get(d) ?? 0n) }))} />;
}
