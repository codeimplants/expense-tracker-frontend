import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { Row, tabular, Text } from './basics';
import { useColors } from './theme';
import { space } from './tokens';

export interface Bar {
  key: string;
  label: string;
  /** Read out and shown when the bar is chosen, such as "₹1,200.00". */
  valueText: string;
  value: bigint;
  hint?: string;
}
/** Whole-number percentages of the largest value: the only place a chart needs a rounded number. */
const percent = (v: bigint, max: bigint) => (max > 0n && v > 0n ? Math.max(1, Number((v * 100n) / max)) : 0);
const largest = (bars: readonly Bar[]) => bars.reduce((m, b) => (b.value > m ? b.value : m), 0n);

/** Every column of a longer row gets its share of the width; only a few of them can carry a name. */
const named = (i: number, count: number) => count <= 12 || i === 0 || (i + 1) % 5 === 0;
const Readout = ({ name, value }: { name: string; value: string }) => <Row style={{ justifyContent: 'space-between' }}><Text variant="label" tone="textMuted">{name}</Text><Text variant="strong" style={tabular}>{value}</Text></Row>;
/** One measure over time. Hover, focus or tap a column to read its exact amount. Columns can be made of parts, first part at the bottom. */
export function ColumnChart({ bars, title, height = 150, start, onChoose }: { bars: readonly (Bar & { parts?: readonly { color: string; value: bigint }[] })[]; title: string; height?: number; /** The column shown first, if not the last. */ start?: string; onChoose?: (key: string) => void }) {
  const c = useColors();
  const [active, setActive] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const max = largest(bars);
  const chosen = bars.find((b) => b.key === active) ?? bars.find((b) => b.key === start) ?? bars.at(-1);
  const choose = (key: string) => { setActive(key); onChoose?.(key); };
  const fits = bars.length <= 31;
  return (
    <View role="group" aria-label={title} style={{ gap: space.m }}>
      {chosen ? <Readout name={chosen.hint ?? chosen.label} value={chosen.valueText} /> : null}
      <ScrollView ref={scroll} horizontal scrollEnabled={!fits} showsHorizontalScrollIndicator={false} contentContainerStyle={fits ? { width: '100%' } : { flexGrow: 1 }} onContentSizeChange={() => { if (!fits) scroll.current?.scrollToEnd({ animated: false }); }}>
        <View style={fits ? { flexDirection: 'row', width: '100%' } : { flexDirection: 'row', flexGrow: 1 }}>
          {bars.map((b, i) => {
            const on = b.key === chosen?.key;
            const parts = b.parts?.filter((p) => p.value > 0n);
            return (
              <Pressable key={b.key} role="button" aria-label={`${b.hint ?? b.label}: ${b.valueText}`} aria-pressed={on} onPress={() => choose(b.key)} onHoverIn={() => choose(b.key)} onFocus={() => choose(b.key)} style={{ ...(fits ? { flex: 1, minWidth: 0 } : { flexGrow: 1, minWidth: 44 }), alignItems: 'center' }}>
                <View style={{ height, justifyContent: 'flex-end', alignItems: 'center', alignSelf: 'stretch', borderBottomWidth: 1, borderBottomColor: c.border }}>
                  <View style={{ width: '70%', maxWidth: 24, height: `${percent(b.value, max)}%`, backgroundColor: parts ? 'transparent' : c.brand, opacity: on || parts ? 1 : 0.5, borderTopLeftRadius: 4, borderTopRightRadius: 4, overflow: 'hidden', flexDirection: 'column-reverse', gap: 2 }}>
                    {parts?.map((p) => <View key={p.color} style={{ flexGrow: share(p.value, max), flexBasis: 0, backgroundColor: p.color }} />)}
                  </View>
                </View>
                <View style={{ width: 44, alignItems: 'center', height: 24 }}>{named(i, bars.length) || !fits ? <Text variant={fits && bars.length > 7 ? 'tab' : 'small'} tone={on ? 'text' : 'textMuted'} numberOfLines={1} style={{ paddingTop: 6 }}>{b.label}</Text> : null}</View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
/** How much of the whole something is, from 0 to 1, only for drawing. */
const share = (v: bigint, whole: bigint) => (whole > 0n && v > 0n ? Number((v * 100_000n) / whole) / 100_000 : 0);
/** What the colours of a chart stand for. */
export function Legend({ items }: { items: readonly { name: string; color: string; value?: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 }}>
      {items.map((x) => <View key={x.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Dot color={x.color} /><Text variant="small" tone="textMuted">{x.name}</Text>{x.value ? <Text variant="small" style={tabular}>{x.value}</Text> : null}</View>)}
    </View>
  );
}
export const Dot = ({ color }: { color: string }) => <View aria-hidden style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />;

export interface Line { name: string; color: string; /** Null: nothing is known there, such as a day still to come. */ values: readonly (bigint | null)[] }
/** Amounts that grow over time. All lines share one scale that starts at zero. The first line has a soft fill. */
export function LineChart({ lines, points, title, text, height = 150 }: { lines: readonly Line[]; points: readonly { key: string; label: string; hint: string }[]; title: string; text: (v: bigint) => string; height?: number }) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const last = lines[0]!.values.reduce((at: number, v, i) => (v === null ? at : i), 0);
  const on = active !== null && active < points.length ? active : last;
  const max = lines.flatMap((l) => l.values).reduce((m: bigint, v) => (v !== null && v > m ? v : m), 0n);
  const slot = width / points.length;
  const x = (i: number) => slot * (i + 0.5);
  const y = (v: bigint) => height - 1 - share(v, max) * (height - 10);
  const path = (l: Line) => l.values.flatMap((v, i) => (v === null ? [] : [`${x(i).toFixed(1)} ${y(v).toFixed(1)}`]));
  const at = points[on]!;
  const read = lines.flatMap((l) => (l.values[on] == null ? [] : [{ name: l.name, color: l.color, value: text(l.values[on]!) }]));
  return (
    <View role="group" aria-label={title} style={{ gap: space.m }}>
      {lines.length > 1 ? <View style={{ gap: 6 }}><Text variant="label" tone="textMuted">{at.hint}</Text><Legend items={read} /></View> : <Readout name={at.hint} value={read[0]?.value ?? ''} />}
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View aria-hidden style={{ height, borderBottomWidth: 1, borderBottomColor: c.border }}>
          {width ? (
            <Svg width={width} height={height}>
              <Path d={`M${x(on)} 0V${height}`} stroke={c.border} strokeWidth={1} />
              {[...lines].reverse().map((l) => {
                const p = path(l);
                if (!p.length) return null;
                const end = l.values.reduce((e: number, v, i) => (v === null ? e : i), 0);
                return <G key={l.name}>{l === lines[0] ? <Path d={`M${x(0)} ${height}L${p.join('L')}L${x(end)} ${height}Z`} fill={l.color} fillOpacity={0.1} /> : null}<Path d={`M${p.join('L')}`} stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" /></G>;
              })}
              {[...lines].reverse().map((l) => (l.values[on] == null ? null : <Circle key={l.name} cx={x(on)} cy={y(l.values[on]!)} r={5} fill={l.color} stroke={c.surface} strokeWidth={2} />))}
            </Svg>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', height: 24 }}>
          {points.map((p, i) => <View key={p.key} style={{ flex: 1, minWidth: 0, alignItems: 'center' }}><View style={{ width: 44, alignItems: 'center' }}>{named(i, points.length) ? <Text variant={points.length > 7 ? 'tab' : 'small'} tone={i === on ? 'text' : 'textMuted'} numberOfLines={1} style={{ paddingTop: 6 }}>{p.label}</Text> : null}</View></View>)}
        </View>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row' }}>
          {points.map((p, i) => <Pressable key={p.key} role="button" aria-label={`${p.hint}: ${lines.flatMap((l) => (l.values[i] == null ? [] : [lines.length > 1 ? `${l.name} ${text(l.values[i]!)}` : text(l.values[i]!)])).join(', ')}`} aria-pressed={i === on} onPress={() => setActive(i)} onHoverIn={() => setActive(i)} onFocus={() => setActive(i)} style={{ flex: 1, minWidth: 0 }} />)}
        </View>
      </View>
    </View>
  );
}
export interface Slice { key: string; label: string; color: string; value: bigint; valueText: string }
/** Parts of one whole. The middle names the chosen part, or the whole. */
export function Donut({ slices, title, whole, active, onChoose, size = 184 }: { slices: readonly Slice[]; title: string; whole: { label: string; valueText: string }; active: string | null; onChoose: (key: string | null) => void; size?: number }) {
  const c = useColors();
  const total = slices.reduce((n, s) => n + s.value, 0n);
  const thick = 24;
  const r = (size - thick) / 2 - 2;
  const round = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2 : 0;
  const chosen = slices.find((s) => s.key === active);
  let from = 0;
  return (
    <View role="img" aria-label={`${title}. ${slices.map((s) => `${s.label} ${partText(s.value, total)}`).join(', ')}`} style={{ width: size, height: size, alignSelf: 'center' }}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          {slices.map((s) => {
            const part = share(s.value, total) * round;
            const start = from;
            from += part;
            return <Circle key={s.key} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={thick} strokeOpacity={!chosen || chosen === s ? 1 : 0.35} strokeDasharray={`${Math.max(part - gap, 1)} ${round}`} strokeDashoffset={-start} onPress={() => onChoose(active === s.key ? null : s.key)} />;
          })}
        </G>
      </Svg>
      <View pointerEvents="none" style={{ position: 'absolute', left: thick + 8, right: thick + 8, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        <Text variant="small" tone="textMuted" center numberOfLines={2}>{chosen?.label ?? whole.label}</Text>
        <Text variant="title" center numberOfLines={1} adjustsFontSizeToFit style={[tabular, { color: c.text }]}>{chosen?.valueText ?? whole.valueText}</Text>
        {chosen ? <Text variant="small" tone="textMuted">{partText(chosen.value, total)}</Text> : null}
      </View>
    </View>
  );
}
/** "34%", and never "0%" for something that is there. */
export const partText = (v: bigint, whole: bigint): string => {
  const n = Math.round(share(v, whole) * 100);
  return v > 0n && n === 0 ? '<1%' : `${n}%`;
};
/** Two amounts for each person or thing, on one scale. */
export function PairBars({ rows, names }: { rows: readonly { key: string; label: string; left?: ReactNode; pair: readonly [{ value: bigint; text: string }, { value: bigint; text: string }] }[]; names: readonly [string, string] }) {
  const c = useColors();
  const colors = [c.series[0]!, c.series[1]!] as const;
  const max = rows.flatMap((r) => r.pair).reduce((m, p) => (p.value > m ? p.value : m), 0n);
  return (
    <View style={{ gap: space.l }}>
      <Legend items={names.map((name, i) => ({ name, color: colors[i]! }))} />
      <View role="list" style={{ gap: space.l }}>
        {rows.map((r) => (
          <View key={r.key} role="listitem" style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            {r.left}
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="strong" numberOfLines={1}>{r.label}</Text>
              {r.pair.map((p, i) => <View key={names[i]} aria-label={`${names[i]!} ${p.text}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1 }}><Track part={percent(p.value, max)} color={colors[i]!} /></View><Text variant="small" style={[tabular, { minWidth: 84, textAlign: 'right' }]}>{p.text}</Text></View>)}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
/** One measure across named things, all from the left on one scale. Every row carries its amount, so it doubles as a table. */
export function BarList({ bars }: { bars: readonly (Bar & { left?: ReactNode })[] }) {
  const max = largest(bars);
  return (
    <View role="list" style={{ gap: space.l }}>
      {bars.map((b) => (
        <View key={b.key} role="listitem" style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          {b.left}
          <View style={{ flex: 1, gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}><Text variant="strong" style={{ flex: 1 }} numberOfLines={1}>{b.label}</Text><Text variant="strong" style={tabular}>{b.valueText}</Text></Row>
            <Track part={percent(b.value, max)} />
          </View>
        </View>
      ))}
    </View>
  );
}
/** A bar that is `part` percent full. */
export function Track({ part, color }: { part: number; color?: string }) {
  const c = useColors();
  return <View aria-hidden style={{ height: 10, borderRadius: 5, backgroundColor: c.subtle, overflow: 'hidden' }}><View style={{ width: `${part}%`, height: 10, borderRadius: 5, backgroundColor: color ?? c.brand }} /></View>;
}
export { percent };
