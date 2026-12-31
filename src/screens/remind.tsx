import { APP_NAME, type Group } from '@app/contract';
import { sendReminder, useGroup, useServerConfig } from '@app/data';
import { formatMoney } from '@app/money';
import { Banner, Button, Empty, Field, Stack, Text, useOverlays } from '@app/ui';
import { useLocalSearchParams } from '@app/nav';
import { useState } from 'react';
import { share } from '@/components/device';
import { Gate, Page, useAction, useBack } from '@/components/page';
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
  const { toast } = useOverlays();
  const config = useServerConfig().data;
  const [busy, run] = useAction();
  const m = g.members.find((x) => x.id === member);
  const owed = g.debts.filter((d) => d.from === member && d.to === g.myMemberId).map((d) => formatMoney(d.amountMinor, d.currency)).join(' and ');
  const [text, setText] = useState(t(g.hidden ? 'Hi {name}, a quick reminder that {owed} is still open. Could you settle it when you get a chance? Thanks!' : 'Hi {name}, a quick reminder that {owed} is still open from {group}. Could you settle it when you get a chance? Thanks!', { name: m?.name.split(' ')[0], owed, group: g.name }));
  if (!m || !owed) return <Page back={back} title={t('Send a reminder')}><Empty icon="check" title={t('Nothing to remind about')} body={m ? t('{name} doesn’t owe you anything here.', { name: m.name }) : t('That person was not found.')} /></Page>;
  const name = nameIn(g, member);
  const viaEmail = !!config?.email && (!!m.email || !!m.userId);
  const send = () => void run(async () => {
    const r = await sendReminder({ groupId: g.id, memberId: member, message: text.trim() });
    if (r.emailed) toast(t('Reminder emailed to {name}.', { name }));
    else if (r.inApp) toast(t('{name} will see it in {APP_NAME}.', { name, APP_NAME }));
    if (r.emailed || r.inApp) return goBack();
    // Nothing on the server can reach this person, so the phone's own apps do it.
    if ((await share(text.trim())) === 'copied') toast(t('Message copied. Paste it into any chat.'));
  });
  return (
    <Page back={back} title={t('Remind {name}', { name })} footer={<Stack gap={8}><Button icon={viaEmail || m.userId ? 'send' : 'share'} label={viaEmail ? t('Send by email') : m.userId ? t('Send in the app') : t('Share the message')} busy={busy} disabled={!text.trim()} onPress={send} />{viaEmail || m.userId ? <Button kind="secondary" icon="share" label={t('Share another way')} onPress={() => void run(async () => { if ((await share(text.trim())) === 'copied') toast(t('Message copied. Paste it into any chat.')); })} /> : null}</Stack>}>
      <Text variant="title">{t('{name} owes you {owed}', { name, owed })}</Text>
      <Field label={t('Your message')} value={text} onChangeText={setText} multiline maxLength={1000} style={{ minHeight: 140, textAlignVertical: 'top' }} />
      {config && !config.email ? <Banner icon="alert">{m.userId ? t('Email isn’t set up on this server. {name} will get a notification in the app.', { name }) : t('Email isn’t set up on this server, so send this through your own messaging app.')}</Banner> : null}
      {config?.email && !m.email && !m.userId ? <Banner icon="alert">{t('There’s no email address for {name}, so send this through your own messaging app.', { name })}</Banner> : null}
    </Page>
  );
}
