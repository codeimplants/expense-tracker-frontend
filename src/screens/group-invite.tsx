import type { Group } from '@app/contract';
import { cancelInvite, getInvite, useGroup, useInvites, type InviteLink, messageOf } from '@app/data';
import { Banner, Button, Card, Chips, List, ListRow, Qr, Row, Stack, Text, useOverlays } from '@app/ui';
import { useLocalSearchParams } from '@app/nav';
import { useEffect, useState } from 'react';
import { copy, share } from '@/components/device';
import { Gate, Page, useAction } from '@/components/page';
import { Section } from '@/components/rows-people';
import { activeMembers, groupTitle, inviteWords } from '@/components/words';
import { locale, t } from '@/i18n';

const day = (stamp: string) => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long' }).format(new Date(stamp));
export default Invite;
function Invite() {
  const { id, member } = useLocalSearchParams<{ id: string; member?: string }>();
  const group = useGroup(id);
  return <Page back={`/group/${id}`} kicker={group.data && groupTitle(group.data)} title={t('Invite')}><Gate of={group}>{(g) => <Links g={g} first={member ?? null} />}</Gate></Page>;
}
function Links({ g, first }: { g: Group; first: string | null }) {
  const { confirm, toast } = useOverlays();
  const invites = useInvites(g.id);
  const free = activeMembers(g).filter((m) => !m.userId);
  const [member, setMember] = useState(first ?? (g.hidden ? free[0]?.id ?? null : null));
  const [link, setLink] = useState<InviteLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const [busy, run] = useAction();
  useEffect(() => {
    let now = true;
    setLink(null);
    setError(null);
    getInvite(g.id, member).then((l) => { if (now) setLink(l); }, (e: unknown) => { if (now) setError(messageOf(e)); });
    return () => { now = false; };
  }, [g.id, member, turn]);
  const name = free.find((m) => m.id === member)?.name;
  if (g.hidden && !member) return <Text>{t('You’re both already here.')}</Text>;
  const message = link ? inviteWords(g, link.url) : '';
  const others = invites.data?.filter((i) => i.id !== link?.id) ?? [];
  return (
    <Stack>
      {!g.hidden && free.length ? <Stack gap={8}><Text variant="label">{t('Who is it for?')}</Text><Chips label={t('Who is it for?')} value={member ?? 'any'} onChange={(v) => setMember(v === 'any' ? null : v)} options={[{ key: 'any', label: t('Anyone') }, ...free.map((m) => ({ key: m.id, label: m.name }))]} /></Stack> : null}
      <Text tone="textMuted">{name ? t('Whoever opens this takes over {name}’s place, with everything already saved under that name. Send it only to {name2}.', { name, name2: name }) : t('Anyone with this link can join and see the whole group. They can say if they’re already on the list by name.')}</Text>
      {error ? <Banner icon="alert" tone="negative" action={{ label: t('Try again'), onPress: () => setTurn(turn + 1) }}>{error}</Banner> : null}
      <Card>
        <Stack>
          {link ? <><Qr value={link.url} label={t('Invite code')} /><Text center selectable testID="invite-link">{link.url}</Text><Text variant="small" tone="textMuted" center>{t('Works until {x}', { x: day(link.expiresAt) })}</Text></> : error ? null : <Text center tone="textMuted" style={{ paddingVertical: 90 }}>{t('Making a link…')}</Text>}
          <Row gap={8}><Button style={{ flex: 1 }} icon="share" label={t('Share')} disabled={!link} onPress={() => void run(async () => { if ((await share(message)) === 'copied') toast(t('Message copied. Paste it into any chat.')); })} /><Button style={{ flex: 1 }} kind="secondary" icon="copy" label={t('Copy link')} disabled={!link} onPress={() => void copy(link!.url).then(() => toast(t('Link copied.')))} /></Row>
        </Stack>
      </Card>
      <Button kind="plain" small icon="refresh" label={t('Replace this link')} busy={busy} disabled={!link} onPress={() => void confirm({ title: t('Replace the link?'), body: t('The current link and code stop working at once.'), confirm: t('Make a new link') }).then((yes) => { if (yes) void run(async () => { setLink(await getInvite(g.id, member, true)); }); })} />
      {others.length ? <><Section title={t('Other active links')} /><List>{others.map((i) => {
        const who = g.members.find((m) => m.id === i.memberId)?.name;
        return <ListRow key={i.id} title={who ? t('For {who}', { who }) : t('For anyone')} subtitle={t('Works until {x}', { x: day(i.expiresAt) })} right={<Button kind="plain" small label={t('Cancel')} onPress={() => void confirm({ title: t('Cancel this link?'), body: t('Nobody can join with it any more.'), confirm: t('Cancel the link'), cancel: t('Keep it'), danger: true }).then((yes) => { if (yes) void run(async () => { await cancelInvite(g.id, i.id); toast(t('That link no longer works.')); }); })} />} />;
      })}</List></> : null}
    </Stack>
  );
}
