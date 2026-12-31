import { uuidv7, zUpiId, type Friend } from '@app/contract';
import { saveFriend, useSession } from '@app/data';
import { Button, Field, Text, useOverlays } from '@app/ui';
import { useRouter } from '@app/nav';
import { useState } from 'react';
import { useStale } from './conflict';
import { Page, useAction, useBack, useSaveCheck, useUnsavedGuard } from './page';
import { orKept } from './words';
import { t } from '@/i18n';

const email = /^\S+@\S+\.\S+$/;
export function FriendForm({ friend, back }: { friend?: Friend; back: string }) {
  const router = useRouter();
  const goBack = useBack(back);
  const sure = useSaveCheck();
  const { toast } = useOverlays();
  const { profile } = useSession();
  const saveOver = useStale();
  const [busy, run] = useAction();
  const [id] = useState(() => friend?.id ?? uuidv7());
  const [directGroupId] = useState(uuidv7);
  const [start] = useState({ name: friend?.name ?? '', email: friend?.email ?? '', phone: friend?.phone ?? '', upiId: friend?.upiId ?? '' });
  const [form, setForm] = useState(start);
  const [tried, setTried] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(start);
  const leave = useUnsavedGuard(dirty);
  const errors = {
    name: form.name.trim() ? null : t('Enter a name.'), email: form.email.trim() && !email.test(form.email.trim()) ? t('Enter a valid email address, or leave it empty.') : null,
    upiId: form.upiId.trim() && !zUpiId.safeParse(form.upiId.trim()).success ? t('A UPI ID looks like name@bank.') : null,
  };
  const save = async () => {
    setTried(true);
    if (errors.name || errors.email || errors.upiId) return;
    if (friend && !(await sure())) return;
    void run(async () => {
      const body = { name: form.name.trim(), email: form.email.trim().toLowerCase() || null, phone: form.phone.trim() || null, upiId: form.upiId.trim() || null };
      await saveOver('this friend', friend?.version ?? null, (baseVersion) => saveFriend(id, { ...body, baseVersion, ...(friend ? {} : { directGroupId, currency: profile?.defaultCurrency ?? 'INR' }) }));
      toast(orKept(friend ? t('Saved.') : t('{name} added.', { name: body.name })));
      leave(friend ? goBack : () => router.replace(`/friend/f_${id}`));
    });
  };
  return (
    <Page back={back} title={friend ? t('Edit friend') : t('Add a friend')} footer={<Button label={friend ? t('Save') : t('Add friend')} busy={busy} onPress={save} />}>
      {friend ? null : <Text tone="textMuted">{t('A name is enough. You can invite them later, and they’ll take over everything already saved under their name.')}</Text>}
      <Field label={t('Name')} value={form.name} onChangeText={(name) => setForm({ ...form, name })} autoCapitalize="words" error={tried ? errors.name : null} />
      {<Field label={t('Email (optional)')} value={form.email} onChangeText={(v) => setForm({ ...form, email: v })} inputMode="email" autoCapitalize="none" autoCorrect={false} error={tried ? errors.email : null} help={t('Used for reminders. Nothing is sent when you save.')} />}
      <Field label={t('Phone (optional)')} value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} inputMode="tel" />
      <Field label={t('UPI ID (optional)')} value={form.upiId} onChangeText={(upiId) => setForm({ ...form, upiId })} autoCapitalize="none" autoCorrect={false} error={tried ? errors.upiId : null} help={t('Lets you pay them in INR from the Settle up page.')} />
    </Page>
  );
}
