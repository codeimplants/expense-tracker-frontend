import type { OtpSent } from '@app/contract';
import { deleteAccount, messageOf, sendDeleteCode, useOverall, useServerConfig, useSession } from '@app/data';
import { Banner, Button, Card, ErrorText, Stack, Text, useOverlays } from '@app/ui';
import { useState } from 'react';
import { CodeEntry } from '@/components/code-entry';
import { Page } from '@/components/page';
import { PasswordField } from '@/components/password';
import { mySentence } from '@/components/words';
import { t } from '@/i18n';

export default function DeleteAccount() {
  const overall = useOverall().data;
  const { profile } = useSession();
  const { confirm } = useOverlays();
  const config = useServerConfig().data;
  const byCode = !!profile?.phone && config?.phone !== false;
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState<OtpSent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  };
  const sure = () => confirm({ title: t('Delete your account for good?'), body: t('This cannot be undone.'), confirm: t('Delete my account'), cancel: t('Keep my account'), danger: true, swipe: true });
  const byPassword = !byCode && !!profile?.hasPassword;
  const go = async () => {
    if (byPassword && !password) return setError(t('Enter your password to continue.'));
    if (await sure()) await run(() => deleteAccount(byPassword ? { password } : {}));
  };
  const code = async () => { if (await sure()) await run(async () => setSent(await sendDeleteCode())); };
  return (
    <Page back="/account" title={t('Delete my account')}>
      <Card><Stack gap={10}>
        <Text variant="heading">{t('What happens')}</Text>
        <Text>{t('Your sign-in, profile, phone number and UPI ID are removed.')}</Text>
        <Text>{t('Your groups keep their history, and your name stays on past expenses, so other people’s balances don’t change.')}</Text>
        <Text>{t('You won’t be able to open those groups again unless someone invites you.')}</Text>
      </Stack></Card>
      {overall?.net.length ? <Banner icon="alert" tone="warning">{t('{x}. Deleting your account does not settle this.', { x: mySentence(overall.net) })}</Banner> : null}
      {!byCode ? (
        <>
          {byPassword ? <PasswordField label={t('Your password')} value={password} onChangeText={setPassword} current /> : null}
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button kind="danger" icon="trash" label={t('Delete my account')} busy={busy} onPress={() => void go()} />
        </>
      ) : sent ? <CodeEntry sent={sent} to={profile?.phone ?? t('your phone')} action={t('Delete my account')} onCode={(c) => deleteAccount({ challengeId: sent.challengeId, code: c })} onResend={async () => setSent(await sendDeleteCode())} /> : (
        <>
          <Text tone="textMuted">{t('To be sure it’s you, we’ll send a code to {x}.', { x: profile?.phone ?? t('your phone') })}</Text>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button kind="danger" icon="trash" label={t('Send code and delete')} busy={busy} onPress={() => void code()} />
        </>
      )}
    </Page>
  );
}
