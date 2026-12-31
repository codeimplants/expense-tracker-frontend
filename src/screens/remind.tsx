import { APP_NAME, type Group } from '@app/contract';
import { sendReminder, useFriends, useGroup, useServerConfig, useSession } from '@app/data';
import { formatMoney } from '@app/money';
import { Banner, Button, Empty, Field, Stack, Text, useOverlays } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { useState } from 'react';
import { share } from '@/components/device';
import { Gate, Page, useAction, useBack } from '@/components/page';
import { openWhatsApp } from '@/components/whatsapp';
import { nameIn } from '@/components/words';
import { t } from '@/i18n';

type Params = { group: string; from: string; currency: string };
export default function Remind() {
  const p = useLocalSearchParams<Params>();
  const group = useGroup(p.group);
  if (!group.data) return <Page back="/" title={t('Send a reminder')}><Gate of={group}>{() => null}</Gate></Page>;
  return <Gate of={group}>{(g) => <Form g={g} member={p.from} />}</Gate>;
}
function Form({ g, member }: { g: Group; member: string }) {
  const back = g.hidden ? '/friends' : `/group/${g.id}/balances`;
  const goBack = useBack(back);
  const router = useRouter();
  const { toast } = useOverlays();
  const config = useServerConfig().data;
  const { profile } = useSession();
  const friends = useFriends().data;
  const [busy, run] = useAction();
  const m = g.members.find((x) => x.id === member);
  const debts = g.debts.filter((d) => d.from === member && d.to === g.myMemberId);
  const owed = debts.map((d) => formatMoney(d.amountMinor, d.currency)).join(' and ');
  // UPI only moves rupees.
  const rupees = debts.some((d) => d.currency === 'INR');
  const pay = rupees && profile?.upiId ? `\n\n${t('You can pay by UPI: {upiId}', { upiId: profile.upiId })}` : '';
  const ready = t(g.hidden ? 'Hi {name}, a quick reminder that {owed} is still open. Could you settle it when you get a chance? Thanks!' : 'Hi {name}, a quick reminder that {owed} is still open from {group}. Could you settle it when you get a chance? Thanks!', { name: m?.name.split(' ')[0], owed, group: g.name }) + pay;
  // Until somebody edits it, the message follows what it is made of, such as a UPI ID added just now.
  const [typed, setText] = useState<string | null>(null);
  const text = typed ?? ready;
  if (!m || !owed) return <Page back={back} title={t('Send a reminder')}><Empty icon="check" title={t('Nothing to remind about')} body={m ? t('{name} doesn’t owe you anything here.', { name: m.name }) : t('That person was not found.')} /></Page>;
  const name = nameIn(g, member);
  const phone = m.phone ?? friends?.find((p) => p.places.some((x) => x.member.id === m.id))?.friend?.phone ?? null;
  const viaEmail = !!config?.email && (!!m.email || !!m.userId);
  const send = () => void run(async () => {
    const r = await sendReminder({ groupId: g.id, memberId: member, message: text.trim() });
    if (r.emailed) toast(t('Reminder emailed to {name}.', { name }));
    else if (r.inApp) toast(t('{name} will see it in {APP_NAME}.', { name, APP_NAME }));
    if (r.emailed || r.inApp) return goBack();
    await shareIt();
  });
  const shareIt = async () => { if ((await share(text.trim())) === 'copied') toast(t('Message copied. Paste it into any chat.')); };
  const whatsApp = () => void openWhatsApp(phone, text.trim()).catch(() => toast({ text: t('WhatsApp could not be opened. Use another way to send it.'), icon: 'alert' }));
  return (
    <Page back={back} title={t('Remind {name}', { name })} footer={(
      <Stack gap={8}>
        <Button icon="comment" label={t('Send on WhatsApp')} disabled={!text.trim()} onPress={whatsApp} />
        {viaEmail || m.userId ? <Button kind="secondary" icon="send" label={viaEmail ? t('Send by email') : t('Send in the app')} busy={busy} disabled={!text.trim()} onPress={send} /> : null}
        <Button kind="plain" small label={t('More ways to send')} disabled={!text.trim()} onPress={() => void run(shareIt)} />
      </Stack>
    )}>
      <Text variant="title">{t('{name} owes you {owed}', { name, owed })}</Text>
      <Field label={t('Your message')} value={text} onChangeText={setText} multiline maxLength={1000} style={{ minHeight: 160, textAlignVertical: 'top' }} />
      {rupees && !profile?.upiId ? <Banner icon="banknote" action={{ label: t('Add UPI ID'), onPress: () => router.push('/profile') }}>{t('Add your UPI ID and it goes into the message, so {name} can pay right away.', { name })}</Banner> : null}
      {phone?.startsWith('+') ? null : <Text variant="small" tone="textMuted">{t('{name} has no phone number here, so WhatsApp will ask who to send it to.', { name })}</Text>}
    </Page>
  );
}
