import type { ConvertPreview, Group } from '@app/contract';
import { convertGroup, TYPED_RATE, useConvertPreview, useExpenses, useGroup } from '@app/data';
import { convertMinor, CURRENCIES, formatMoney, isRate } from '@app/money';
import { Banner, Button, Card, Field, SelectButton, Stack, tabular, Text, today, useOverlays } from '@app/ui';
import { useLocalSearchParams } from '@app/nav';
import { useState } from 'react';
import { useStale } from '@/components/conflict';
import { Gate, Page, useAction, useBack } from '@/components/page';
import { CurrencySheet } from '@/components/pickers';
import { plural, rateSource } from '@/components/words';
import { currencyName, t } from '@/i18n';

export default function Convert() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  return <Page back={`/group/${id}/settings`} kicker={group.data?.name} title={t('Convert currency')}><Gate of={group}>{(g) => <Choose g={g} />}</Gate></Page>;
}
function Choose({ g }: { g: Group }) {
  const [to, setTo] = useState(g.currency);
  const [picking, setPicking] = useState(false);
  const preview = useConvertPreview(g.id, to);
  const cur = CURRENCIES.find((x) => x.code === to)!;
  return (
    <Stack>
      <Text tone="textMuted">{t('Turn every expense into one currency, so each person has a single balance. The original amounts and the rates stay on each expense.')}</Text>
      <SelectButton label={t('Convert everything to')} value={`${currencyName(cur)} (${cur.symbol})`} onPress={() => setPicking(true)} />
      <Gate of={preview} compact>{(p) => <Rates key={`${to}${p.rows.map((r) => r.currency).join()}`} g={g} p={p} to={to} />}</Gate>
      <CurrencySheet open={picking} onClose={() => setPicking(false)} value={to} first={[...new Set([g.currency, ...g.balances.map((b) => b.currency)])]} onPick={setTo} />
    </Stack>
  );
}
function Rates({ g, p, to }: { g: Group; p: ConvertPreview; to: string }) {
  const goBack = useBack(`/group/${g.id}`);
  const { confirm, toast } = useOverlays();
  const saveOver = useStale();
  const [busy, run] = useAction();
  const converted = useExpenses(g.id).data?.some((e) => e.rate !== null) ?? false;
  const [rates, setRates] = useState(() => Object.fromEntries(p.rows.map((r) => [r.currency, { rate: r.rate ?? '', date: r.rateDate ?? today(), source: r.rateSource ?? TYPED_RATE }])));
  const missing = p.rows.filter((r) => !isRate(rates[r.currency]?.rate ?? ''));
  const go = async () => {
    const lines = p.rows.map((r) => `1 ${r.currency} = ${rates[r.currency]!.rate} ${to}`).join('\n');
    if (!(await confirm({ title: t('Convert {name} to {to}?', { name: g.name, to }), body: t('{x}Everyone in the group will see the new balances. You can go back to separate currencies later.', { x: lines ? `${lines}\n\n` : '' }), confirm: t('Convert to {to}', { to }) }))) return;
    await run(async () => {
      const r = await saveOver('this group', g.version, (v) => convertGroup(g.id, { currency: to, rates, baseVersion: v! }));
      if (r === 'saved') { toast(t('Everything is now in {to}.', { to })); goBack(); }
    });
  };
  const separate = () => void confirm({ title: t('Keep currencies separate again?'), body: t('The saved rates are removed. Each expense counts in the currency it was paid in.'), confirm: t('Keep separate') }).then((yes) => { if (yes) void run(async () => { await saveOver('this group', g.version, (v) => convertGroup(g.id, { keepSeparate: true, baseVersion: v! })); toast(t('Each currency has its own balance again.')); goBack(); }); });
  return (
    <Stack>
      {p.rows.map((r) => {
        const now = rates[r.currency] ?? { rate: '', date: today(), source: '' };
        return (
          <Card key={r.currency}><Stack gap={10}>
            <Text variant="strong" style={tabular}>{t('{amount} in {count}', { amount: formatMoney(r.totalMinor, r.currency), count: plural(r.count, 'expense') })}</Text>
            <Field label={t('{to} for 1 {currency}', { to, currency: r.currency })} value={now.rate} onChangeText={(rate) => setRates({ ...rates, [r.currency]: { rate: rate.replace(',', '.').trim(), date: today(), source: TYPED_RATE } })} inputMode="decimal" error={now.rate && !isRate(now.rate) ? t('Enter a rate above zero, such as 83.125.') : null} help={now.rate ? `${rateSource(now.source)}, ${now.date}` : t('No rate was found. Type the one you want to use.')} />
            {isRate(now.rate) ? <Text tone="textMuted" style={tabular}>{t('About {amount}', { amount: formatMoney(convertMinor(r.totalMinor, r.currency, to, now.rate), to) })}</Text> : null}
          </Stack></Card>
        );
      })}
      {!p.rows.length ? <Banner icon="check" tone="positive">{to === g.currency ? t('Everything here is already in {to}.', { to }) : t('Nothing needs a rate. New expenses will start in {to}.', { to })}</Banner> : null}
      {p.rows.length || to !== g.currency ? <Button label={t('Convert to {to}', { to })} busy={busy} disabled={missing.length > 0} onPress={() => void go()} /> : null}
      {p.rows.some((r) => r.rateSource) ? <Text variant="small" tone="textMuted">{t('Rates by Exchange Rate API (exchangerate-api.com).')}</Text> : null}
      {converted ? <Button kind="secondary" label={t('Keep currencies separate again')} busy={busy} onPress={separate} /> : null}
    </Stack>
  );
}
