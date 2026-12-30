import { APP_NAME, joinCodeText } from '@app/contract';
import { askToJoin, takeBackRequest, useJoinPreview, useSession } from '@app/data';
import { Button, Text, useOverlays } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { Gate, useAction } from '@/components/page';
import { Wall } from '@/components/wall';
import { plural } from '@/components/words';
import { t } from '@/i18n';

/** A group found by its ID: the person asks, and an admin lets them in. */
export default function Ask() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const { status } = useSession();
  const next = encodeURIComponent(`/ask/${code}`);
  if (status === 'signedIn') return <Preview code={code} />;
  return (
    <Wall title={t('Join a group')} body={t('Create an account or sign in to {APP_NAME} first, and you’ll come straight back here.', { APP_NAME })}>
      <Button label={t('Create an account')} onPress={() => router.push(`/sign-up?next=${next}`)} />
      <Button kind="plain" label={t('I already have an account')} onPress={() => router.push(`/sign-in?next=${next}`)} />
    </Wall>
  );
}
function Preview({ code }: { code: string }) {
  const router = useRouter();
  const { toast } = useOverlays();
  const [busy, run] = useAction();
  const preview = useJoinPreview(code);
  const p = preview.data;
  const away = <Button kind="plain" label={t('Go to your groups')} onPress={() => router.replace('/groups')} />;
  if (!p) return <Wall title={preview.error ? t('That ID doesn’t work') : t('Looking for the group…')} {...(preview.error ? { icon: 'people-two' as const, missing: true } : {})}><Gate of={preview} compact>{() => null}</Gate>{preview.error ? away : null}</Wall>;
  if (p.state === 'member') return <Wall icon="check" title={t('You’re in {groupName}', { groupName: p.groupName })}><Button label={t('Open it')} onPress={() => router.replace(`/group/${p.groupId}`)} /></Wall>;
  if (p.state === 'waiting') {
    return (
      <Wall icon="clock" title={t('Waiting for an admin')} body={t('You asked to join {groupName}. We’ll tell you as soon as an admin answers.', { groupName: p.groupName })}>
        <Button label={t('Go to your groups')} onPress={() => router.replace('/groups')} />
        <Button kind="plain" label={t('Take back my request')} busy={busy} onPress={() => void run(async () => { await takeBackRequest(code); toast(t('Your request was taken back.')); })} />
      </Wall>
    );
  }
  return (
    <Wall icon="people-two" title={t('Join {groupName}', { groupName: p.groupName })} body={t('{people} in this group. An admin has to let you in before you can see anything.', { people: plural(p.people, 'person', 'people') })}>
      {p.state === 'declined' ? <Text center>{t('An admin said no to your last request. You can ask again a day later.')}</Text> : null}
      <Text center tone="textMuted">{t('Group ID {code}', { code: joinCodeText(code) })}</Text>
      <Button label={p.state === 'declined' ? t('Ask again') : t('Ask to join')} busy={busy} onPress={() => void run(() => askToJoin(code))} />
      <Button kind="plain" label={t('Not now')} onPress={() => router.replace('/')} />
    </Wall>
  );
}
