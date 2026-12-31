import type { Group, Totals } from '@app/contract';
import { useTotals } from '@app/data';
import { formatMoney } from '@app/money';
import { Card, Chips, ColumnChart, Empty, LineChart, monthName, PairBars, Row, Segments, shortMonth, Stack, tabular, Text, useColors } from '@app/ui';
import { useState } from 'react';
import { View } from 'react-native';
import { Face } from '@/components/face';
import { Gate } from '@/components/page';
import { everyMonth, hasJumps, inYears, ranked } from '@/components/spending';
import { CategoryShare, ChartCard, ChartGrid, WeekdayChart } from '@/components/spending-charts';
import { nameIn, plural } from '@/components/words';
import { t } from '@/i18n';

type Whose = 'groupMinor' | 'mineMinor';
export function GroupTotals({ group: g }: { group: Group }) {
  const totals = useTotals(g.id);
  return <Gate of={totals}>{(sums) => <Charts g={g} sums={sums} />}</Gate>;
}
function Charts({ g, sums }: { g: Group; sums: Totals }) {
  const c = useColors();
  const [whose, setWhose] = useState<Whose>('groupMinor');
  const [currency, setCurrency] = useState(g.currency);
  const now = sums.find((x) => x.currency === currency) ?? sums[0];
  if (!now) return <Empty icon="chart" title={t('Nothing to add up yet')} body={t('Once there are expenses you’ll see spending by month and by category.')} />;
  const money = (v: bigint) => formatMoney(v, now.currency);
  const all = whose === 'groupMinor';
  const byMonth = all ? t('Group spending by month') : t('Your share by month');
  const byCategory = all ? t('Group spending by category') : t('Your share by category');
  const byWeekday = all ? t('Group spending by day of the week') : t('Your share by day of the week');
  const grown = all ? t('Group spending so far') : t('Your share so far');
  const months = everyMonth(now.months);
  const names = months.map((m) => m.month);
  const years = inYears(names);
  const jumps = hasJumps(names) ? t('Long stretches without expenses are left out.') : '';
  let sum = 0n;
  const soFar = months.map((m) => (sum += m[whose]));
  const stat = (name: string, v: bigint, testID?: string) => <View style={{ minWidth: 120, flexGrow: 1 }}><Text variant="small" tone="textMuted">{name}</Text><Text variant="title" style={tabular} {...(testID ? { testID } : {})}>{money(v)}</Text></View>;
  return (
    <Stack>
      {sums.length > 1 ? <Chips label={t('Currency')} value={now.currency} onChange={setCurrency} options={sums.map((x) => ({ key: x.currency, label: x.currency }))} /> : null}
      <Card><Row wrap gap={16}>{stat(t('The group spent'), now.groupMinor, 'group-total')}{stat(t('Your share'), now.mineMinor)}{stat(t('You paid'), now.paidMinor)}</Row><Text variant="small" tone="textMuted" style={{ paddingTop: 10 }}>{t('{count}. Payments between people aren’t counted.', { count: plural(now.count, 'expense') })}</Text></Card>
      <Segments label={t('Show')} value={whose} onChange={setWhose} options={[{ key: 'groupMinor', label: t('Whole group') }, { key: 'mineMinor', label: t('Your share') }]} />
      <ChartGrid>
        <ChartCard title={byCategory}><CategoryShare title={byCategory} money={money} order={ranked(now.categories.map((x) => [x.categoryId, x.groupMinor]))} amounts={new Map(now.categories.map((x) => [x.categoryId, x[whose]]))} /></ChartCard>
        <ChartCard title={byMonth} help={jumps}><ColumnChart title={byMonth} bars={months.map((m) => ({ key: m.month, label: shortMonth(m.month, years), hint: monthName(m.month), value: m[whose], valueText: money(m[whose]) }))} /></ChartCard>
        {months.length > 1 ? <ChartCard title={grown} help={t('Everything added up, month after month.')}><LineChart title={grown} text={money} points={months.map((m) => ({ key: m.month, label: shortMonth(m.month, years), hint: monthName(m.month) }))} lines={[{ name: grown, color: c.brand, values: soFar }]} /></ChartCard> : null}
        {now.weekdays.length ? <ChartCard title={byWeekday}><WeekdayChart title={byWeekday} money={money} amounts={new Map(now.weekdays.map((x) => [x.weekday, x[whose]]))} /></ChartCard> : null}
        {now.members.length ? (
          <ChartCard title={t('Who paid, and for whom')} help={t('What each person paid, next to their own share of the costs.')}>
            <PairBars names={[t('Paid'), t('Share')]} rows={now.members.map((m) => ({ key: m.memberId, label: m.memberId === g.myMemberId ? t('You') : nameIn(g, m.memberId), left: <Face g={g} id={m.memberId} size={36} />, pair: [{ value: m.paidMinor, text: money(m.paidMinor) }, { value: m.shareMinor, text: money(m.shareMinor) }] }))} />
          </ChartCard>
        ) : null}
      </ChartGrid>
    </Stack>
  );
}
