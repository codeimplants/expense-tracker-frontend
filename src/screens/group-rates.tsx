import type { Group } from '@app/contract';
import { changeRates, lookUpRate, TYPED_RATE, useGroup } from '@app/data';
import { isRate } from '@app/money';
import { Banner, Button, Card, DateField, Field, Row, SelectButton, Stack, Text, today, useOverlays } from '@app/ui';
import { useLocalSearchParams } from '@app/nav';
import { useState } from 'react';
import { useStale } from '@/components/conflict';
import { Gate, Page, useAction, useBack } from '@/components/page';
import { CurrencySheet } from '@/components/pickers';
import { canWrite, plural, rateSource } from '@/components/words';
import { t } from '@/i18n';

/** The rate someone really got, such as from an exchange counter, for a whole trip at once. */
export default function Rates() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  return <Page back={`/group/${id}/settings`} kicker={group.data?.name} title={t('Exchange rates')}><Gate of={group}>{(g) => (canWrite(g) ? <Change g={g} /> : <Text tone="textMuted">{t('You can only view this group.')}</Text>)}</Gate></Page>;
}
function Change({ g }: { g: Group }) {
  const goBack = useBack(`/group/${g.id}`);
  const { confirm, toast } = useOverlays();
  const saveOver = useStale();
  const [busy, run] = useAction();
  const others = [...new Set(g.balances.map((b) => b.currency))].filter((c) => c !== g.currency);
  const [currency, setCurrency] = useState<string | null>(others[0] ?? null);
  const [picking, setPicking] = useState(false);
  const [rate, setRate] = useState({ rate: '', date: today(), source: TYPED_RATE });
  const [dates, setDates] = useState<{ from: string | null; to: string | null }>({ from: null, to: null });
  const usable = !!currency && currency !== g.currency && isRate(rate.rate);
  const wrongDates = !!dates.from && !!dates.to && dates.from > dates.to;
  const look = () => void run(async () => {
    const found = currency ? await lookUpRate(currency, g.currency) : null;
    if (!found) throw new Error(t('No rate was found. Type the one you want to use.'));
    setRate(found);
  });
  const save = async () => {
    const when = dates.from || dates.to ? t(dates.from && dates.to ? ' dated from {from} up to {to}' : dates.from ? ' dated from {from}' : ' dated up to {to}', dates) : '';
    if (!(await confirm({ title: t('Change the rate?'), body: t('Every {currency} expense{when} will count at 1 {currency2} = {rate} {currency3}. Balances change for everyone in the group.', { currency, when, currency2: currency, rate: rate.rate, currency3: g.currency }), confirm: t('Change the rate') }))) return;
    await run(async () => {
      let changed = 0;
      const r = await saveOver('this group', g.version, async (v) => { changed = await changeRates(g.id, { currency: currency!, ...rate, ...dates }, v!); });
      if (r !== 'saved') return;
      toast(changed ? t('The new rate is used for {count}.', { count: plural(changed, 'expense') }) : t('No {currency} expenses were found{when}.', { currency, when }));
      if (changed) goBack();
    });
  };
  return (
    <Stack>
      <Text tone="textMuted">{t('Use this when you know the rate you really paid. It changes many expenses at once and turns them into {currency}.', { currency: g.currency })}</Text>
      <SelectButton label={t('Expenses paid in')} value={currency ?? t('Choose a currency')} onPress={() => setPicking(true)} />
      {currency === g.currency ? <Banner icon="alert" tone="warning">{t('{currency} is the group’s own currency, so it needs no rate.', { currency: g.currency })}</Banner> : null}
      <Card><Stack gap={10}>
        <Field label={t('{currency} for 1 {x}', { currency: g.currency, x: currency ?? '…' })} value={rate.rate} onChangeText={(t) => setRate({ rate: t.replace(',', '.').trim(), date: today(), source: TYPED_RATE })} inputMode="decimal" error={rate.rate && !isRate(rate.rate) ? t('Enter a rate above zero, such as 83.125.') : null} {...(rate.rate ? { help: `${rateSource(rate.source)}, ${rate.date}` } : {})} />
        <Button kind="secondary" small icon="refresh" label={t('Look up today’s rate')} busy={busy} disabled={!currency || currency === g.currency} onPress={look} />
      </Stack></Card>
      <Text variant="label">{t('Only expenses between these dates (optional)')}</Text>
      <Row style={{ alignItems: 'flex-start' }}><DateField label={t('From')} value={dates.from} onChange={(from) => setDates({ ...dates, from })} onClear={() => setDates({ ...dates, from: null })} /><DateField label={t('To')} value={dates.to} onChange={(to) => setDates({ ...dates, to })} onClear={() => setDates({ ...dates, to: null })} /></Row>
      {wrongDates ? <Banner icon="alert" tone="negative">{t('The first date is after the last one.')}</Banner> : null}
      <Button label={t('Change the rate')} busy={busy} disabled={!usable || wrongDates} onPress={() => void save()} />
      <CurrencySheet open={picking} onClose={() => setPicking(false)} value={currency} first={others} onPick={setCurrency} />
    </Stack>
  );
}
