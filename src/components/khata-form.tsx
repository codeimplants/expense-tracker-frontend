import { KHATA_KINDS, uuidv7, type Khata, type KhataKind } from '@app/contract';
import { readAmount, saveKhata, useSession } from '@app/data';
import { Button, Card, Chip, DateField, ErrorText, Field, Row, SelectButton, Stack, Switch, Text, today, useOverlays } from '@app/ui';
import { useRouter } from '@app/nav';
import { useState } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';
import { useStale } from './conflict';
import { KINDS } from './khata';
import { Page, useAction, useBack, useSaveCheck, useUnsavedGuard } from './page';
import { CurrencySheet } from './pickers';
import { amountText, orKept } from './words';

/** What usually fits. A switch that somebody touched stays as it is. */
const usual = (kind: KhataKind) => ({ monthly: kind === 'maid' || kind === 'landlord', keepsBalance: kind !== 'gym' });
export function KhataForm({ khata, kind: kind0 = 'maid', back }: { khata?: Khata; kind?: KhataKind; back: string }) {
  const router = useRouter();
  const goBack = useBack(back);
  const sure = useSaveCheck();
  const { toast } = useOverlays();
  const { profile } = useSession();
  const saveOver = useStale();
  const [busy, run] = useAction();
  const [id] = useState(() => khata?.id ?? uuidv7());
  const [start] = useState(() => ({
    kind: khata?.kind ?? kind0, name: khata?.name ?? '', phone: khata?.phone ?? '', note: khata?.note ?? '', currency: khata?.currency ?? profile?.defaultCurrency ?? 'INR',
    ...(khata ? { monthly: khata.monthlyMinor !== null, keepsBalance: khata.keepsBalance } : usual(kind0)),
    amount: khata?.monthlyMinor ? amountText(khata.monthlyMinor, khata.currency) : '', next: khata?.nextDueOn ?? today(),
  }));
  const [form, setForm] = useState(start);
  const [touched, setTouched] = useState(!!khata);
  const [currencies, setCurrencies] = useState(false);
  const [tried, setTried] = useState(false);
  const leave = useUnsavedGuard(JSON.stringify(form) !== JSON.stringify(start));
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const amount = readAmount(form.amount, form.currency) ?? 0n;
  const noAmount = form.monthly && amount <= 0n;
  const word = t(KINDS[form.kind].name);
  // "Other" says nothing about who it is with.
  const noName = !form.name.trim() && form.kind === 'other';
  const save = async () => {
    setTried(true);
    if (noAmount || noName) return;
    if (khata && !(await sure())) return;
    void run(async () => {
      const name = form.name.trim() || word;
      const said = await saveOver('this khata', khata?.version ?? null, (baseVersion) => saveKhata(id, {
        name, kind: form.kind, phone: form.phone.trim() || null, note: form.note.trim() || null, currency: form.currency, keepsBalance: form.monthly || form.keepsBalance,
        monthlyMinor: form.monthly ? amount : null, nextDueOn: form.monthly ? form.next : null, archived: !!khata?.archivedAt, baseVersion,
      }));
      if (said === 'saved') toast(orKept(khata ? t('Saved.') : t('{name} added.', { name })));
      leave(khata ? goBack : () => router.replace(`/khata/${id}`));
    });
  };
  return (
    <Page back={back} closes title={khata ? t('Edit khata') : t('New khata')} footer={<Button label={t('Save')} busy={busy} onPress={save} />}>
      {khata ? null : <Text tone="textMuted">{t('Only you can see your khatas. They’re not shared with your friends or groups.')}</Text>}
      <View role="radiogroup" aria-label={t('Who is it for?')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {KHATA_KINDS.map((k) => <Chip key={k} role="radio" icon={KINDS[k].icon} label={t(KINDS[k].name)} selected={form.kind === k} onPress={() => set({ kind: k, ...(touched ? {} : usual(k)) })} />)}
      </View>
      <Field label={t('Name')} value={form.name} onChangeText={(name) => set({ name })} placeholder={form.kind === 'other' ? '' : word} autoCapitalize="words" maxLength={80} error={tried && noName ? t('Enter a name.') : null} />
      <Card><Stack>
        <Switch label={t('Same amount every month')} help={t('Such as rent or a salary. It’s added by itself on its day, and you get a notification.')} value={form.monthly} onChange={(monthly) => { setTouched(true); set({ monthly }); }} />
        {form.monthly ? (
          <>
            <Field label={t('Amount every month')} value={form.amount} onChangeText={(v) => set({ amount: v })} inputMode="decimal" placeholder="0" error={tried && noAmount ? t('Enter an amount above zero.') : null} />
            <Row><DateField label={t('Next due date')} value={form.next} onChange={(next) => set({ next })} /></Row>
            {form.next < today() ? <Text variant="small" tone="textMuted">{t('Every month since that date is added as due.')}</Text> : null}
          </>
        ) : <Switch label={t('Keep a balance')} help={t('Shows what you still have to pay. Turn it off to only note what you spend.')} value={form.keepsBalance} onChange={(keepsBalance) => { setTouched(true); set({ keepsBalance }); }} />}
      </Stack></Card>
      {khata ? null : <SelectButton label={t('Currency')} value={form.currency} onPress={() => setCurrencies(true)} />}
      <Field label={t('Phone (optional)')} value={form.phone} onChangeText={(phone) => set({ phone })} inputMode="tel" maxLength={40} />
      <Field label={t('Note (optional)')} value={form.note} onChangeText={(note) => set({ note })} maxLength={500} multiline />
      {tried && (noAmount || noName) ? <ErrorText>{noName ? t('Enter a name.') : t('Enter an amount above zero.')}</ErrorText> : null}
      <CurrencySheet open={currencies} value={form.currency} onPick={(currency) => set({ currency })} onClose={() => setCurrencies(false)} />
    </Page>
  );
}
