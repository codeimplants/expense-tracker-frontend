import type { Group, LiveSplit } from '@app/contract';
import { finishLiveSplit, liveSplitUrl, renewLiveSplit, useGroup, useLiveSplit } from '@app/data';
import { formatMoney, itemsTotal } from '@app/money';
import { Avatar, Banner, Button, Card, Empty, List, ListRow, PickSheet, Qr, Row, Stack, tabular, Text, useOverlays } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { useEffect, useState } from 'react';
import { copy, share } from '@/components/device';
import { Gate, Page, useAction } from '@/components/page';
import { Section } from '@/components/rows-people';
import { activeMembers, cap, nameIn, plural } from '@/components/words';
import { Face } from '@/components/face';
import { t } from '@/i18n';

export default OwnerBill;
function OwnerBill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bill = useLiveSplit(id);
  const group = useGroup(bill.data?.groupId ?? '');
  return <Page back={bill.data ? `/group/${bill.data.groupId}` : '/'} title={bill.data?.title ?? t('Shared bill')}><Gate of={bill}>{(b) => <Gate of={group}>{(g) => <Bill b={b} g={g} refetch={bill.refetch} />}</Gate>}</Gate></Page>;
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
function Bill({ b, g, refetch }: { b: LiveSplit; g: Group; refetch: () => void }) {
  const router = useRouter();
  const { confirm, toast } = useOverlays();
  const [busy, run] = useAction();
  const [url, setUrl] = useState<string | null>(null);
  const [match, setMatch] = useState<Record<string, string>>({});
  const [picking, setPicking] = useState<string | null>(null);
  useEffect(() => { void liveSplitUrl(b.id).then(setUrl); }, [b.id]);
  const people = activeMembers(g);
  // A guest is matched to the member with the same full or first name, and the owner can change it.
  const memberFor = (guestId: string): string | null => {
    if (match[guestId] !== undefined) return match[guestId] || null;
    const name = b.guests.find((x) => x.id === guestId)?.name ?? '';
    const full = people.filter((m) => same(m.name, name));
    const first = people.filter((m) => same(m.name.split(' ')[0]!, name));
    return full.length === 1 ? full[0]!.id : first.length === 1 ? first[0]!.id : null;
  };
  if (b.status !== 'open') return <Empty icon="check" title={b.status === 'saved' ? t('This bill is saved') : t('This bill was cancelled')} body={b.status === 'saved' ? t('Its link no longer works.') : t('Nothing was added to the group.')}>{b.expenseId ? <Button label={t('Open the expense')} onPress={() => router.replace(`/expense/${b.expenseId}`)} /> : null}</Empty>;
  const expired = b.expiresAt < new Date().toISOString();
  const free = b.items.filter((i) => i.kind === 'item' && !i.guestIds.length).length;
  const guest = (id: string) => b.guests.find((x) => x.id === id)?.name ?? t('Guest');
  const total = itemsTotal(b.items);
  const renew = () => void run(async () => { setUrl(await renewLiveSplit(b.id)); refetch(); });
  const review = async () => {
    const lost = b.guests.filter((x) => !memberFor(x.id) && b.items.some((i) => i.guestIds.includes(x.id)));
    if (lost.length && !(await confirm({ title: t('Some people aren’t matched'), body: t('{x} chose items but {x2} matched to anyone in the group. You’ll need to assign those items yourself.', { x: lost.map((x) => x.name).join(', '), x2: lost.length === 1 ? t('isn’t') : t('aren’t') }), confirm: t('Continue') }))) return;
    router.push(`/expense/new?group=${g.id}&live=${b.id}&people=${encodeURIComponent(JSON.stringify(Object.fromEntries(b.guests.flatMap((x) => { const m = memberFor(x.id); return m ? [[x.id, m]] : []; }))))}`);
  };
  return (
    <Stack>
      <Card><Stack>
        {expired ? <Banner icon="clock" tone="warning">{t('The link has expired. Make a new one if people still need to choose.')}</Banner> : url ? <><Qr value={url} label={t('Code for this bill')} /><Text variant="small" center selectable testID="bill-link">{url}</Text></> : <Text tone="textMuted">{t('The link was made on another device. Make a new one to share it from here.')}</Text>}
        <Text center tone="textMuted">{t('Ask everyone to scan this and tap what they had. They don’t need an account.')}</Text>
        {url && !expired ? <Row gap={8}><Button style={{ flex: 1 }} icon="share" label={t('Share')} onPress={() => void run(async () => { if ((await share(t('Tap what you had from “{title}”: {url}', { title: b.title, url }))) === 'copied') toast(t('Message copied.')); })} /><Button style={{ flex: 1 }} kind="secondary" icon="copy" label={t('Copy link')} onPress={() => void copy(url).then(() => toast(t('Link copied.')))} /></Row> : null}
        <Button kind="plain" small icon="refresh" label={t('Make a new link')} busy={busy} onPress={renew} />
      </Stack></Card>
      <Section title={b.guests.length ? t(b.guests.length === 1 ? '1 person has joined' : '{n} people have joined', { n: b.guests.length }) : t('Nobody has joined yet')} />
      {b.guests.length ? <List>{b.guests.map((x) => { const m = memberFor(x.id); return <ListRow key={x.id} chevron left={<Avatar name={x.name} id={x.id} size={36} />} title={x.name} subtitle={m ? t('Counts as {name}', { name: nameIn(g, m) }) : t('Not matched to anyone in the group')} onPress={() => setPicking(x.id)} />; })}</List> : null}
      <Section title={t('Items')} />
      <List>{b.items.map((i) => <ListRow key={i.id} testID="bill-item" title={i.name || cap(i.kind)} subtitle={i.kind !== 'item' ? t('Shared in line with each person’s items') : i.guestIds.length ? i.guestIds.map(guest).join(', ') : t('Nobody yet')} right={<Text variant="strong" style={tabular}>{formatMoney(i.kind === 'discount' ? -i.amountMinor : i.amountMinor, b.currency)}</Text>} />)}</List>
      <Row style={{ justifyContent: 'space-between' }}><Text variant="strong">{t('Total')}</Text><Text variant="title" style={tabular}>{formatMoney(total, b.currency)}</Text></Row>
      {free ? <Banner icon="alert" tone="warning">{t('{count} not chosen yet. You can assign {x} in the next step.', { count: plural(free, 'item'), x: free === 1 ? t('it') : t('them') })}</Banner> : null}
      <Button label={t('Review and save')} onPress={() => void review()} />
      <Button kind="plain" small label={t('Cancel this bill')} onPress={() => void confirm({ title: t('Cancel this bill?'), body: t('The link stops working and nothing is added to the group.'), confirm: t('Cancel the bill'), cancel: t('Keep it'), danger: true }).then((yes) => { if (yes) void run(() => finishLiveSplit(b.id, g.id, null)); })} />
      <PickSheet open={!!picking} onClose={() => setPicking(null)} title={t('Who is {x}?', { x: picking ? guest(picking) : '' })} value={picking ? memberFor(picking) ?? '' : null} onPick={(v) => picking && setMatch({ ...match, [picking]: v })} options={[...people.map((m) => ({ key: m.id, label: cap(nameIn(g, m.id)), left: <Face g={g} id={m.id} /> })), { key: '', label: t('Nobody in this group') }]} />
    </Stack>
  );
}
