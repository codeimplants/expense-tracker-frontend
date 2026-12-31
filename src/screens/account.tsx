import { APP_NAME } from '@app/contract';
import { useWaiting, useServerConfig, useSession } from '@app/data';
import { CURRENCIES } from '@app/money';
import { useRouter } from '@app/nav';
import { appInfo, checkForUpdate, useHelp } from '@app/sdk';
import { Avatar, Banner, Button, Card, IconButton, List, Row, Switch, Text, useOverlays } from '@app/ui';
import { useState } from 'react';
import { View } from 'react-native';
import { language, LANGUAGES, t } from '@/i18n';
import { useLockSetting } from '@/components/app-lock';
import { isWeb, share } from '@/components/device';
import { LanguageSheet } from '@/components/language';
import { Page, useAction } from '@/components/page';
import { Section } from '@/components/rows-people';
import { fact, savedWords, settingRow, ThemePicker, useLeave } from '@/components/settings-sheet';

export default function Account() {
  const router = useRouter();
  const { profile } = useSession();
  const lock = useLockSetting();
  const config = useServerConfig().data;
  const queue = useWaiting();
  const { toast } = useOverlays();
  const [, run] = useAction();
  const [languages, setLanguages] = useState(false);
  const help = useHelp(profile?.userId ?? null);
  const { busy: leaving, leave, remove } = useLeave();
  if (!profile) return null;
  const go = (href: string) => () => router.push(href);
  const currency = CURRENCIES.find((x) => x.code === profile.defaultCurrency);
  return (
    <Page back="/" title={t('Account')}>
      <Card>
        <Row gap={14}>
          <Avatar name={profile.name} id={`u_${profile.userId}`} size={60} />
          <View style={{ flex: 1, minWidth: 0 }}><Text variant="heading">{profile.name}</Text><Text variant="small" tone="textMuted" numberOfLines={1}>{profile.email ?? profile.phone}</Text></View>
          <IconButton name="edit" label={t('Edit your profile')} fill="transparent" onPress={go('/profile')} />
        </Row>
      </Card>
      {!profile.phone && !profile.hasGoogle ? <Banner icon="alert" tone="warning">{t('Add your phone number under Sign-in and security. You need it to sign in again.')}</Banner> : null}
      <ThemePicker />
      <List>
        {settingRow('banknote', t('Currency and UPI'), `${currency ? `${currency.symbol} ${currency.code}` : profile.defaultCurrency}${profile.upiId ? ` · ${t('UPI ID added')}` : ''}`, go('/profile'))}
        {settingRow('language', t('Language'), LANGUAGES.find((l) => l.key === language())!.name, () => setLanguages(true))}
        {settingRow('key', t('Sign-in and security'), t('Phone, Google and devices'), go('/security'))}
        {settingRow('refresh', t('Saved on this device'), savedWords(queue.length), go('/sync'))}
      </List>
      <Card><Switch label={t('App lock')} help={t('Asks for your face, fingerprint or PIN when the app opens.')} value={lock.on} onChange={lock.change} disabled={lock.busy} /></Card>
      <List>
        {help.map((h) => settingRow(h.method === 'whatsapp' ? 'comment' : h.method === 'email' ? 'mail' : 'call', h.method === 'whatsapp' ? t('Ask us on WhatsApp') : h.method === 'email' ? t('Email us') : t('Call us'), '', h.open))}
        {settingRow('share', t('Tell a friend about {app}', { app: APP_NAME }), '', () => void run(async () => { if ((await share(`${t('I use {app} to share costs with friends.', { app: APP_NAME })}${isWeb ? ` ${window.location.origin}` : ''}`)) === 'copied') toast(t('Copied. Paste it in a message.')); }))}
        {isWeb ? null : settingRow('download', t('Check for updates'), `${APP_NAME} ${appInfo.version}`, () => void run(async () => toast((await checkForUpdate()) ? t('A new version is ready.') : t('You have the newest version.'))))}
      </List>
      {config ? (
        <>
          <Section title={t('What this server can do')} />
          <List>
            {fact('mail', t('Email'), config.email ? t('On. Used for reminders.') : t('Not set up. Reminders use your share sheet instead.'))}
            {fact('transfer', t('Exchange rates'), config.rates ? t('Rates by Exchange Rate API. You can change any rate.') : t('Not set up. You can type rates yourself.'))}
          </List>
        </>
      ) : null}
      <List>{[settingRow('sign-out', t('Sign out'), '', () => void leave(), false)]}</List>
      <Button kind="plain" label={t('Delete my account')} busy={leaving} onPress={remove} />
      {isWeb ? <Text variant="small" tone="textMuted" center>{`${APP_NAME} ${appInfo.version}`}</Text> : null}
      <LanguageSheet open={languages} onClose={() => setLanguages(false)} />
    </Page>
  );
}
