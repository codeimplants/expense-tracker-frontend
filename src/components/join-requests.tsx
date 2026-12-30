import { joinCodeText, type Group, type JoinRequest } from '@app/contract';
import { answerRequest, changeJoinCode, useJoinRequests } from '@app/data';
import { Avatar, Button, Card, IconButton, List, ListRow, Row, Sheet, Stack, Text, Tick, IconTile, timeText, useOverlays } from '@app/ui';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';
import { copy } from './device';
import { useAction } from './page';
import { Section } from './rows-people';
import { activeMembers, plural } from './words';

/** For admins: who asked to join, with the answer beside each name. */
export function JoinRequests({ g }: { g: Group }) {
  const list = useJoinRequests(g.id, g.myRole === 'owner' && g.joinRequests > 0).data ?? [];
  const { confirm, toast } = useOverlays();
  const [busy, run] = useAction();
  const [asking, setAsking] = useState<JoinRequest | null>(null);
  const names = activeMembers(g).filter((m) => !m.userId);
  const letIn = (r: JoinRequest, memberId: string | null) => run(async () => { await answerRequest(g.id, r.id, true, memberId); toast(t('{name} is in the group now.', { name: r.name })); });
  const no = async (r: JoinRequest) => {
    if (await confirm({ title: t('Say no to {name}?', { name: r.name }), body: t('They are told, and can ask again a day later.'), confirm: t('Say no'), danger: true })) void run(async () => { await answerRequest(g.id, r.id, false); toast(t('{name} was not let in.', { name: r.name })); });
  };
  if (g.myRole !== 'owner' || !g.joinRequests || !list.length) return null;
  return (
    <>
      <Section title={t('{count} to join', { count: plural(list.length, 'request') })} />
      <List>{list.map((r) => (
        <View key={r.id} style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 10 }}>
          <Row gap={12}><Avatar name={r.name} id={`u_${r.userId}`} /><View style={{ flex: 1, minWidth: 0 }}><Text variant="strong" numberOfLines={1}>{r.name}</Text><Text variant="small" tone="textMuted">{timeText(r.createdAt)}</Text></View></Row>
          <Row gap={8}>
            <Button small style={{ flex: 1 }} label={t('Let in')} hint={r.name} disabled={busy} onPress={() => { if (names.length) setAsking(r); else void letIn(r, null); }} />
            <Button small style={{ flex: 1 }} kind="secondary" label={t('Say no')} hint={r.name} disabled={busy} onPress={() => void no(r)} />
          </Row>
        </View>
      ))}</List>
      <WhoIsIt r={asking} names={names} onClose={() => setAsking(null)} onPick={(memberId) => { const r = asking!; setAsking(null); void letIn(r, memberId); }} />
    </>
  );
}
/** People are often on the list by name before they join. Only the group knows whether this is one of them. */
function WhoIsIt({ r, names, onClose, onPick }: { r: JoinRequest | null; names: readonly { id: string; name: string }[]; onClose: () => void; onPick: (memberId: string | null) => void }) {
  const same = names.find((m) => r && m.name.trim().split(/\s+/)[0]!.toLowerCase() === r.name.trim().split(/\s+/)[0]!.toLowerCase());
  const [picked, setPicked] = useState<{ for: string; who: string } | null>(null);
  const who = picked && picked.for === r?.id ? picked.who : same?.id ?? 'new';
  const choice = (id: string, title: string, detail: string, left: ReactNode) => <ListRow key={id} label={`${title}. ${detail}`} left={left} title={title} subtitle={detail} right={<Tick checked={who === id} />} onPress={() => setPicked({ for: r!.id, who: id })} />;
  return (
    <Sheet open={!!r} onClose={onClose} title={t('Who is {name}?', { name: r?.name ?? '' })} footer={<Button label={t('Let in')} onPress={() => onPick(who === 'new' ? null : who)} />}>
      <Text tone="textMuted">{t('If they are already on the list by name, choose it. They take over every expense saved under it.')}</Text>
      <List>{[choice('new', t('Someone new'), t('Starts with nothing'), <IconTile icon="add-person" />), ...names.map((m) => choice(m.id, m.name, t('Already on the list'), <Avatar name={m.name} id={m.id} />))]}</List>
    </Sheet>
  );
}
/** The group's ID, to read out or send. Admins can change it or turn it off. */
export function GroupId({ g }: { g: Group }) {
  const { choose, toast } = useOverlays();
  const [busy, run] = useAction();
  const admin = g.myRole === 'owner';
  const change = async () => {
    const pick = await choose({ title: t('Group ID'), body: t('With a new ID, or with none, the old one stops working at once. People already in the group stay.'), options: [{ key: 'new', label: t('Make a new ID'), kind: 'primary' }, ...(g.joinCode ? [{ key: 'off', label: t('Turn it off'), kind: 'danger' as const }] : [])] });
    if (pick) void run(async () => { await changeJoinCode(g.id, pick === 'new'); toast(pick === 'new' ? t('The group has a new ID.') : t('Nobody can ask to join now.')); });
  };
  if (g.hidden || (!g.joinCode && !admin)) return null;
  return (
    <Card>
      <Stack gap={6}>
        <Row gap={4}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="small" tone="textMuted">{t('Group ID')}</Text>
            <Text variant="title" selectable testID="group-id" style={{ letterSpacing: g.joinCode ? 1.5 : 0 }}>{g.joinCode ? joinCodeText(g.joinCode) : t('Turned off')}</Text>
          </View>
          {g.joinCode ? <IconButton name="copy" label={t('Copy the group ID')} onPress={() => void copy(joinCodeText(g.joinCode!)).then(() => toast(t('Group ID copied.')))} /> : null}
          {admin ? <IconButton name="settings" label={t('Change the group ID')} disabled={busy} onPress={() => void change()} /> : null}
        </Row>
        <Text variant="small" tone="textMuted">{g.joinCode ? t('People type it under “Join a group”. An admin then lets them in.') : t('Make an ID to let people ask to join.')}</Text>
      </Stack>
    </Card>
  );
}
