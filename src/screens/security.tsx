import { zPhone, type OtpSent } from '@app/contract';
import { confirmPhone, endDevice, endOtherDevices, messageOf, removePhone, sendPhoneCode, useDevices, useServerConfig, useSession } from '@app/data';
import { Banner, Button, ErrorText, Field, Icon, List, ListRow, Loading, Sheet, Text, timeText, useColors, useOverlays } from '@app/ui';
import { useState } from 'react';
import { CodeEntry } from '@/components/code-entry';
import { Page, useAction } from '@/components/page';
import { Section } from '@/components/rows-people';
import { t } from '@/i18n';

/** The server names browsers in English, such as “Chrome on Windows”. */
const deviceName = (label: string): string => {
  const [, browser, system] = /^(Edge|Opera|Firefox|Chrome|Safari|Browser) on (\w+)$/.exec(label) ?? [];
  return browser && system ? t('{browser} on {system}', { browser: browser === 'Browser' ? t('Browser') : browser, system }) : label === 'Browser' ? t('Browser') : label;
};
export default function Security() {
  const c = useColors();
  const { profile } = useSession();
  const config = useServerConfig().data;
  const devices = useDevices();
  const { confirm, toast } = useOverlays();
  const [busy, run] = useAction();
  const [phone, setPhone] = useState(false);
  if (!profile) return null;
  const drop = async () => {
    if (await confirm({ title: t('Remove your phone number?'), body: t('You can’t sign in with it any more.'), confirm: t('Remove'), danger: true })) await run(async () => { await removePhone(); toast(t('Phone number removed.')); });
  };
  const end = async (id: string, label: string) => { if (await confirm({ title: t('Sign out {label}?', { label }), confirm: t('Sign out'), danger: true })) await run(async () => { await endDevice(id); toast(t('Signed out there.')); }); };
  const others = devices.data?.filter((d) => !d.current) ?? [];
  return (
    <Page back="/account" title={t('Sign-in and security')}>
      {!profile.phone && !profile.hasGoogle ? <Banner icon="alert" tone="warning">{t('Email and password sign-in has ended. Add your phone number, so you can get back in after signing out.')}</Banner> : null}
      <Section title={t('Ways to sign in')} />
      <List>
        {profile.hasGoogle ? <ListRow left={<Icon name="mail" color={c.accent} />} title="Google" {...(profile.email ? { subtitle: profile.email } : {})} /> : null}
        {config?.phone || profile.phone ? <ListRow left={<Icon name="phone" color={c.accent} />} title={t('Phone number')} subtitle={profile.phone ?? t('Not set up')} chevron onPress={() => setPhone(true)} /> : null}
      </List>
      {profile.phone && profile.hasGoogle ? <Button kind="plain" small label={t('Remove phone number')} disabled={busy} onPress={() => void drop()} /> : null}
      <Section title={t('Signed-in devices')} />
      {devices.data ? (
        <List>{devices.data.map((d) => <ListRow key={d.id} left={<Icon name={/android|iphone|ipad|ios/i.test(d.label) ? 'phone' : 'computer'} color={c.textMuted} />} title={deviceName(d.label)} subtitle={d.current ? t('This device') : t('Last used {x}', { x: timeText(d.lastUsedAt).toLowerCase() })} {...(d.current ? {} : { right: <Button kind="plain" small label={t('Sign out')} disabled={busy} onPress={() => void end(d.id, d.label)} /> })} />)}</List>
      ) : devices.error ? <Banner icon="offline" tone="warning">{t('Connect to the internet to see your devices.')}</Banner> : <Loading rows={2} />}
      {others.length ? <Button kind="secondary" label={t('Sign out everywhere else')} busy={busy} onPress={() => void confirm({ title: t('Sign out everywhere else?'), body: t('Every other phone and browser has to sign in again.'), confirm: t('Sign out everywhere else'), danger: true }).then((yes) => { if (yes) void run(async () => { await endOtherDevices(); toast(t('Signed out everywhere else.')); }); })} /> : null}
      <PhoneSheet open={phone} onClose={() => setPhone(false)} />
    </Page>
  );
}
function PhoneSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile } = useSession();
  const { toast } = useOverlays();
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState<{ to: string; otp: OtpSent } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => { setSent(null); setPhone(''); setError(null); onClose(); };
  const send = async (to: string) => setSent({ to, otp: await sendPhoneCode(to) });
  const go = async () => {
    const p = zPhone.safeParse(phone);
    if (!p.success) return setError(p.error.issues[0]!.message);
    setBusy(true);
    setError(null);
    await send(p.data).catch((e: unknown) => setError(messageOf(e)));
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={close} title={profile?.phone ? t('Change phone number') : t('Add a phone number')}>
      {sent ? <CodeEntry sent={sent.otp} to={sent.to} action={t('Confirm')} onCode={async (code) => { await confirmPhone(sent.otp.challengeId, code); close(); toast(t('Phone number saved.')); }} onResend={() => send(sent.to)} /> : (
        <>
          <Text tone="textMuted">{t('You can then sign in with a code sent to this number.')}</Text>
          <Field label={t('Phone number')} value={phone} onChangeText={(t) => { setPhone(t); setError(null); }} inputMode="tel" autoComplete="tel" placeholder="98765 43210" onSubmitEditing={() => void go()} />
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button label={t('Send code')} busy={busy} onPress={() => void go()} />
        </>
      )}
    </Sheet>
  );
}
