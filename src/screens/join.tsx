import { APP_NAME, type InvitePreview } from '@app/contract';
import { acceptInvite, useInvitePreview, useSession } from '@app/data';
import { Avatar, Button, IconTile, List, ListRow, Text, Tick, useOverlays } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { useState, type ReactNode } from 'react';
import { Gate, useAction } from '@/components/page';
import { Wall } from '@/components/wall';
import { t } from '@/i18n';

export default Join;
function Join() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const { status } = useSession();
  const next = encodeURIComponent(`/join/${token}`);
  if (status === 'signedIn') return <Preview token={token} />;
  return (
    <Wall title={t('You’ve been invited')} body={t('Someone wants to share expenses with you on {APP_NAME}. Create an account or sign in, and you’ll come straight back here.', { APP_NAME })}>
      <Button label={t('Create an account')} onPress={() => router.push(`/sign-up?next=${next}`)} />
      <Button kind="plain" label={t('I already have an account')} onPress={() => router.push(`/sign-in?next=${next}`)} />
    </Wall>
  );
}
function Preview({ token }: { token: string }) {
  const preview = useInvitePreview(token);
  const router = useRouter();
  if (preview.data) return <Accept p={preview.data} token={token} />;
  return <Wall title={preview.error ? t('This invite doesn’t work') : t('Opening the invite…')} {...(preview.error ? { icon: 'link' as const, missing: true } : {})}><Gate of={preview} compact>{() => null}</Gate>{preview.error ? <Button kind="plain" label={t('Go to your groups')} onPress={() => router.replace('/groups')} /> : null}</Wall>;
}
function Accept({ p, token }: { p: InvitePreview; token: string }) {
  const router = useRouter();
  const { toast } = useOverlays();
  const [busy, run] = useAction();
  const only = p.claimable.length === 1 && p.mustClaim ? p.claimable[0]!.id : null;
  const [who, setWho] = useState<string | null>(only);
  const open = () => router.replace(p.hidden ? '/friends' : `/group/${p.groupId}`);
  if (p.alreadyMember) return <Wall icon="check" title={p.hidden ? t('You already share a balance with {invitedBy}', { invitedBy: p.invitedBy }) : t('You’re already in {groupName}', { groupName: p.groupName })}><Button label={t('Open it')} onPress={open} /></Wall>;
  const go = () => void run(async () => {
    await acceptInvite(token, who === 'new' ? null : who);
    toast(p.hidden ? t('You and {invitedBy} now share one balance.', { invitedBy: p.invitedBy }) : t('Welcome to {groupName}.', { groupName: p.groupName }));
    open();
  });
  const choice = (id: string, title: string, detail: string, left: ReactNode) => <ListRow key={id} label={`${title}. ${detail}`} left={left} title={title} subtitle={detail} right={<Tick checked={who === id} />} onPress={() => setWho(id)} />;
  return (
    <Wall icon={p.hidden ? 'person' : 'people-two'} title={p.hidden ? t('{invitedBy} wants to share expenses with you', { invitedBy: p.invitedBy }) : t('Join {groupName}', { groupName: p.groupName })} body={p.hidden ? t('You’ll both see the same balance.') : t('{invitedBy} invited you. Everyone in the group can see its names and expenses.', { invitedBy: p.invitedBy })}>
      {p.claimable.length ? (
        <>
          <Text variant="heading">{only ? t('Are you {name}?', { name: p.claimable[0]!.name }) : t('Are you already on the list?')}</Text>
          <List>
            {p.claimable.map((m) => choice(m.id, `I’m ${m.name}`, t('Keeps the expenses added for you'), <Avatar name={m.name} id={m.id} />))}
            {p.mustClaim ? null : choice('new', t('I’m someone new'), t('Starts with nothing'), <IconTile icon="add-person" />)}
          </List>
        </>
      ) : null}
      <Button label={only ? t('Yes, that’s me') : p.hidden ? t('Join') : t('Join {groupName}', { groupName: p.groupName })} busy={busy} disabled={p.claimable.length > 0 && !who} onPress={go} />
      <Button kind="plain" label={t('Not now')} onPress={() => router.replace('/')} />
    </Wall>
  );
}
