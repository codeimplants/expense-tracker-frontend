import { zUpiId } from '@app/contract';
import { saveProfile, useSession } from '@app/data';
import { CURRENCIES } from '@app/money';
import { Button, Field, PickSheet, SelectButton, Text, useOverlays } from '@app/ui';
import { useMemo, useState } from 'react';
import { Page, useAction, useBack, useSaveCheck, useUnsavedGuard } from '@/components/page';
import { CurrencySheet } from '@/components/pickers';
import { orKept } from '@/components/words';
import { currencyName, t } from '@/i18n';

/** The phone's list of zones. Phones without one offer the current zone and the most used ones. */
function zoneNames(now: string): string[] {
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone')
    ?? ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'UTC'];
  return [...new Set([now, here, ...all])];
}
export default function EditProfile() {
  const { profile } = useSession();
  const back = useBack('/account');
  const sure = useSaveCheck();
  const { toast } = useOverlays();
  const [busy, run] = useAction();
  const [form, setForm] = useState({ name: profile?.name ?? '', timezone: profile?.timezone ?? 'UTC', upiId: profile?.upiId ?? '', currency: profile?.defaultCurrency ?? 'INR' });
  const [picking, setPicking] = useState(false);
  const [zones, setZones] = useState(false);
  const zoneList = useMemo(() => zoneNames(profile?.timezone ?? 'UTC'), [profile?.timezone]);
  const [tried, setTried] = useState(false);
  const dirty = !!profile && (form.name !== profile.name || form.timezone !== profile.timezone || form.upiId !== (profile.upiId ?? '') || form.currency !== profile.defaultCurrency);
  const leave = useUnsavedGuard(dirty);
  const nameError = form.name.trim() ? null : t('Enter your name.');
  const upi = form.upiId.trim();
  const upiError = upi && !zUpiId.safeParse(upi).success ? t('A UPI ID looks like name@bank.') : null;
  const save = async () => {
    setTried(true);
    if (nameError || upiError) return;
    if (!(await sure(form.name === profile!.name ? undefined : t('Your name changes in every group you’re in.')))) return;
    void run(async () => {
      await saveProfile({ name: form.name, timezone: form.timezone, defaultCurrency: form.currency, locale: profile!.locale, upiId: upi || null });
      toast(orKept(t('Profile saved.')));
      leave(back);
    });
  };
  const c = CURRENCIES.find((x) => x.code === form.currency)!;
  return (
    <Page back="/account" title={t('Edit profile')} footer={<Button label={t('Save')} busy={busy} disabled={!dirty} onPress={save} />}>
      <Field label={t('Your name')} value={form.name} onChangeText={(name) => setForm({ ...form, name })} error={tried ? nameError : null} help={t('Changing it updates your name in every group.')} />
      <Field label={t('UPI ID (optional)')} value={form.upiId} onChangeText={(upiId) => setForm({ ...form, upiId })} autoCapitalize="none" autoCorrect={false} error={tried ? upiError : null} help={t('People in your groups can use it to pay you in INR.')} />
      <SelectButton label={t('Your usual currency')} value={`${currencyName(c)} (${c.symbol})`} onPress={() => setPicking(true)} />
      <SelectButton label={t('Time zone')} value={form.timezone.replace(/_/g, ' ')} onPress={() => setZones(true)} />
      <Text variant="small" tone="textMuted">{t('New groups start in this time zone. It decides when “today” begins for repeating and future expenses.')}</Text>
      <PickSheet open={zones} onClose={() => setZones(false)} title={t('Time zone')} value={form.timezone} options={zoneList.map((z) => ({ key: z, label: z.replace(/_/g, ' ') }))} onPick={(timezone) => setForm({ ...form, timezone })} />
      <CurrencySheet open={picking} onClose={() => setPicking(false)} value={form.currency} onPick={(currency) => setForm({ ...form, currency })} />
    </Page>
  );
}
