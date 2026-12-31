import { categoryById, type Spending as Sums } from '@app/contract';
import { useGroups, useSession, useSpending } from '@app/data';
import { formatMoney } from '@app/money';
import { BarList, Button, Card, Chips, ColumnChart, dateText, Empty, IconTile, Legend, LineChart, monthName, Row, Segments, shortMonth, tabular, Text, today, useColors } from '@app/ui';
import { useState } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';
import { Gate, Page } from '@/components/page';
import { groupIcon } from '@/components/sidebar';
import { dayOf, daysIn, hasJumps, inYears, ranked, running, shiftMonth, spendingIn, type Range } from '@/components/spending';
import { CategoryShare, ChartCard, ChartGrid, useCategoryColor, WeekdayChart } from '@/components/spending-charts';
import { useNewExpense } from '@/components/tab-bar';
import { groupTitle, plural } from '@/components/words';
import { GroupPicture } from '@/components/group-picture';

/** Your own spending in every group together: only your share, never what others owe. */
export default function Spending() {
  const sums = useSpending();
  const add = useNewExpense();
  return (
    <Page back="/" title={t('Your spending')}>
      <Gate of={sums}>
        {(list) => (list.length ? <Charts sums={list} /> : <Empty icon="chart" title={t('Nothing to show yet')} body={t('Add an expense, and you’ll see here where your money goes.')}><Button icon="plus" label={t('Add an expense')} onPress={add} /></Empty>)}
      </Gate>
    </Page>
  );
}
function Charts({ sums }: { sums: Sums }) {
  const c = useColors();
  const { profile } = useSession();
  const groups = useGroups({ hidden: true }).data ?? [];
  const [range, setRange] = useState<Range>('1');
  const [picked, setPicked] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const all = sums.find((x) => x.currency === (picked ?? profile?.defaultCurrency)) ?? sums[0]!;
  const order = ranked(all.categories.map((x) => [x.categoryId, x.mineMinor]));
  const color = useCategoryColor(order);
  const now = today();
  const s = spendingIn(all, range, now);
  const money = (v: bigint) => formatMoney(v, all.currency);
  const one = range === '1';
  const [here, before] = [now.slice(0, 7), shiftMonth(now.slice(0, 7), -1)];
  const size = daysIn(here);
  const less = s.lastMonth - s.mine;
  const stat = (label: string, value: string) => <View style={{ minWidth: 100, flexGrow: 1 }}><Text variant="small" tone="textMuted">{label}</Text><Text variant="title" style={tabular}>{value}</Text></View>;

  const years = inYears(s.months);
  const jumps = hasJumps(s.months) ? t('Long stretches without expenses are left out.') : '';
  const overTime = one ? t('Day by day') : t('Month by month');
  const columns = one
    ? Array.from({ length: size }, (_, i) => { const day = dayOf(here, i + 1); const v = s.byDay.get(day) ?? 0n; return { key: day, label: String(i + 1), hint: dateText(day), value: v, valueText: money(v) }; })
    : s.months.map((m) => ({ key: m, label: shortMonth(m, range === 'all' && years), hint: monthName(m), value: s.byMonth.get(m) ?? 0n, valueText: money(s.byMonth.get(m) ?? 0n) }));

  // The biggest categories by name, and one part for the rest.
  const top = order.slice(0, c.series.length);
  const parts = (m: string) => {
    const of = new Map(all.categories.filter((x) => x.month === m && x.mineMinor > 0n).map((x) => [x.categoryId, x.mineMinor]));
    const named = top.map((id) => ({ name: t(categoryById(id).name), color: color(id), value: of.get(id) ?? 0n }));
    const rest = [...of].reduce((n, [id, v]) => (top.includes(id) ? n : n + v), 0n);
    return [...named, { name: t('Smaller categories'), color: c.outline, value: rest }];
  };
  const shown = month && s.months.includes(month) ? month : s.months.at(-1) ?? here;
  const byMonth = t('Categories month by month');
  const places = [...s.byGroup].filter(([, v]) => v > 0n).sort(([, a], [, b]) => (a > b ? -1 : 1));
  return (
    <View style={{ gap: 14 }}>
      <Segments<Range> label={t('How far back')} value={range} onChange={setRange} options={[{ key: '1', label: t('Month') }, { key: '3', label: t('3 months') }, { key: '6', label: t('6 months') }, { key: '12', label: t('Year') }, { key: 'all', label: t('All') }]} />
      {sums.length > 1 ? <Chips label={t('Currency')} value={all.currency} onChange={setPicked} options={sums.map((x) => ({ key: x.currency, label: x.currency }))} /> : null}
      <Card>
        <Text variant="small" tone="textMuted">{one ? t('You spent in {month}', { month: monthName(here) }) : range === 'all' ? t('You spent since {month}', { month: monthName(s.months[0] ?? here) }) : t('You spent in {n} months', { n: range })}</Text>
        <Text variant="amount" role="none" style={tabular} testID="my-spending" numberOfLines={1} adjustsFontSizeToFit>{money(s.mine)}</Text>
        {one && s.lastMonth > 0n ? <Text variant="small" tone="textMuted">{less === 0n ? t('The same as by this day last month') : t(less > 0n ? '{amount} less than by this day last month' : '{amount} more than by this day last month', { amount: money(less < 0n ? -less : less) })}</Text> : null}
        <Row wrap gap={16} style={{ paddingTop: 14 }}>{stat(t('A day, on average'), money(s.perDay))}{stat(t('You paid'), money(s.paid))}{stat(t('Added'), plural(s.count, 'expense'))}</Row>
        <Text variant="small" tone="textMuted" style={{ paddingTop: 10 }}>{t('Only your own share counts, in all your groups. Payments between people aren’t counted.')}</Text>
      </Card>
      {s.count ? (
        <ChartGrid>
          <ChartCard title={t('Where it went')}><CategoryShare key={`${range}${all.currency}`} title={t('Where it went')} amounts={s.byCategory} order={order} money={money} /></ChartCard>
          <ChartCard title={overTime} help={jumps}><ColumnChart key={range} title={overTime} bars={columns} {...(one ? { start: now } : {})} /></ChartCard>
          {one ? (
            <ChartCard title={t('This month and last month')} help={t('What you had spent by each day.')}>
              <LineChart title={t('This month and last month')} text={money} points={columns.map((x, i) => ({ key: x.key, label: x.label, hint: t('By day {n}', { n: i + 1 }) }))}
                lines={[{ name: t('This month'), color: c.series[0]!, values: running(s.byDay, here, size, Number(now.slice(8))) }, { name: t('Last month'), color: c.outline, values: running(s.byDay, before, size, daysIn(before)) }]} />
            </ChartCard>
          ) : (
            <ChartCard title={byMonth}>
              <View style={{ gap: 14 }}>
                <ColumnChart key={range} title={byMonth} onChoose={setMonth} bars={s.months.map((m) => { const p = parts(m); const v = p.reduce((n, x) => n + x.value, 0n); return { key: m, label: shortMonth(m, range === 'all' && years), hint: monthName(m), value: v, valueText: money(v), parts: p }; })} />
                <Legend items={parts(shown).filter((p) => p.value > 0n || s.months.some((m) => parts(m).some((x) => x.name === p.name && x.value > 0n))).map((p) => ({ name: p.name, color: p.color, value: money(p.value) }))} />
              </View>
            </ChartCard>
          )}
          <ChartCard title={t('By day of the week')}><WeekdayChart key={range} title={t('By day of the week')} amounts={s.byWeekday} money={money} /></ChartCard>
          <ChartCard title={t('By group and friend')}>
            <BarList bars={places.map(([id, v]) => { const g = groups.find((x) => x.id === id); return { key: id, label: g ? groupTitle(g) : t('Another group'), left: g ? <GroupPicture g={g} size={40} /> : <IconTile icon={groupIcon.other} color="#4F46E5" size={40} />, value: v, valueText: money(v) }; })} />
          </ChartCard>
        </ChartGrid>
      ) : <Empty icon="chart" title={t('Nothing spent in this time')} body={t('Choose a longer time above to see more.')} />}
    </View>
  );
}
