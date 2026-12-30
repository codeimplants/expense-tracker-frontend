import type { Group } from '@app/contract';
import { getInvite, useGroup } from '@app/data';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { Button, Card, List, ListRow, Row, Stack, Text, useOverlays } from '@app/ui';
import { Face } from '@/components/face';
import { copy, share } from '@/components/device';
import { GroupId, JoinRequests } from '@/components/join-requests';
import { Gate, Page, useAction } from '@/components/page';
import { Section } from '@/components/rows-people';
import { settingRow } from '@/components/settings-sheet';
import { activeMembers, canWrite, inviteWords, plural, ROLE_NAMES } from '@/components/words';
import { t } from '@/i18n';

export default function Members() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  return <Page back={`/group/${id}`} title={t('Members')}><Gate of={group}>{(g) => <People g={g} />}</Gate></Page>;
}
function People({ g }: { g: Group }) {
  const router = useRouter();
  const write = canWrite(g);
  const people = activeMembers(g);
  const admin = g.myRole === 'owner' && !g.hidden;
  const others = people.some((m) => m.userId && m.id !== g.myMemberId);
  const { toast } = useOverlays();
  const [busy, run] = useAction();
  // The link is made when it is asked for, so looking at this page changes nothing.
  const send = () => void run(async () => { if ((await share(inviteWords(g, (await getInvite(g.id, null)).url))) === 'copied') toast(t('Message copied. Paste it into any chat.')); });
  const copyLink = () => void run(async () => { await copy((await getInvite(g.id, null)).url); toast(t('Link copied.')); });
  const go = (to: string) => () => router.push(`/group/${g.id}/${to}`);
  return (
    <>
      <JoinRequests g={g} />
      {write ? (
        <Card>
          <Stack>
            <Text variant="heading">{t('Invite people')}</Text>
            <Text tone="textMuted">{t('Anyone with the link can join at once and see the whole group.')}</Text>
            <Row gap={8}><Button style={{ flex: 1 }} icon="share" label={t('Share link')} disabled={busy} onPress={send} /><Button style={{ flex: 1 }} kind="secondary" icon="copy" label={t('Copy link')} disabled={busy} onPress={copyLink} /></Row>
          </Stack>
        </Card>
      ) : null}
      <GroupId g={g} />
      <Section title={t('{count} in {name}', { count: plural(people.length, 'person', 'people'), name: g.name })} />
      <List>{people.map((m) => {
        const me = m.id === g.myMemberId;
        const open = write && !me ? { chevron: !!m.userId, onPress: go(`member/${m.id}`) } : {};
        return <ListRow key={m.id} left={<Face g={g} id={m.id} size={48} />} title={me ? t('You') : m.name} subtitle={m.userId ? t(ROLE_NAMES[m.role]) : t('Not joined yet')} {...open} {...(write && !m.userId ? { right: <Button small kind="secondary" label={t('Invite')} onPress={go(`invite?member=${m.id}`)} /> } : {})} />;
      })}</List>
      {admin && others ? <Text variant="small" tone="textMuted" style={{ paddingHorizontal: 4 }}>{t('Choose somebody to make them an admin, or to change what they can do.')}</Text> : null}
      {write ? (
        <>
          <Section title={t('Add someone')} />
          <List>
            {settingRow('qr', t('Show a QR code'), t('They join with their own account'), go('invite'))}
            {settingRow('add-person', t('Just add a name'), t('They don’t need the app'), go('member/new'))}
          </List>
        </>
      ) : null}
    </>
  );
}
