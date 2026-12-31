import { categoryById, SPLIT_NAMES, type Group } from '@app/contract';
import { deleteRecurring, saveRecurring, useGroup, useRecurring } from '@app/data';
import { formatMoney } from '@app/money';
import { Banner, Button, Card, dateText, Empty, IconTile, Row, Stack, tabular, Text, useOverlays } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { View } from 'react-native';
import { useStale } from '@/components/conflict';
import { Gate, Page, useAction, useSaveCheck } from '@/components/page';
import { canWrite, groupTitle, orKept, plural, repeatText } from '@/components/words';
import { t } from '@/i18n';
import { fromServer } from '@/i18n/server';

export default function Repeating() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  return <Page back={`/group/${id}`} kicker={group.data && groupTitle(group.data)} title={t('Repeating expenses')}><Gate of={group}>{(g) => <Rules g={g} />}</Gate></Page>;
}
function Rules({ g }: { g: Group }) {
  const router = useRouter();
  const rules = useRecurring(g.id);
  const { confirm, toast } = useOverlays();
  const saveOver = useStale();
  const sure = useSaveCheck();
  const [busy, run] = useAction();
  return (
    <Gate of={rules}>
      {(list) => list.length ? (
        <Stack>
          {list.map((r) => {
            const c = categoryById(r.categoryId);
            const toggle = async () => {
              const yes = r.active ? await sure(t('Nothing is added until you start it again.'), t('Pause “{description}”?', { description: r.description }), t('Pause')) : await sure(t('Dates that were missed are skipped.'), t('Start “{description}” again?', { description: r.description }), t('Start again'));
              if (yes) await run(async () => {
              await saveOver('this', r.version, (baseVersion) => saveRecurring(r.id, { groupId: g.id, frequency: r.frequency, interval: r.interval, untilOn: r.untilOn, maxCount: r.maxCount, startOn: r.startOn, timezone: r.timezone, active: !r.active, template: r.template, baseVersion }));
              toast(orKept(r.active ? t('Paused. Nothing is added until you start it again.') : t('Started again. Dates that were missed are skipped.')));
              });
            };
            const stop = async () => { if (await confirm({ title: t('Stop “{description}”?', { description: r.description }), body: t('No more will be added. The ones already there stay.'), confirm: t('Stop repeating'), danger: true })) await run(async () => { await deleteRecurring(r); toast(orKept(t('Stopped.'))); }); };
            return (
              <Card key={r.id}><Stack gap={10}>
                <Row><IconTile icon={c.icon} color={c.color} /><View style={{ flex: 1 }}><Text variant="strong">{r.description}</Text><Text variant="small" tone="textMuted">{t('{x}. Split {x2}', { x: repeatText(r), x2: t(SPLIT_NAMES[r.splitType]) })}</Text></View><Text variant="strong" style={tabular}>{formatMoney(r.amountMinor, r.currency)}</Text></Row>
                {r.pausedReason ? <Banner icon="alert" tone="warning">{t('Paused: {pausedReason}', { pausedReason: fromServer(r.pausedReason ?? '') })}</Banner> : <Text variant="small" tone="textMuted">{`${!r.nextOn ? t('Ended') : r.active ? t('Next: {date}', { date: dateText(r.nextOn) }) : t('Paused')}${r.createdCount ? t('. Added {count} so far', { count: plural(r.createdCount, 'time') }) : ''}`}</Text>}
                {canWrite(g) ? <Row wrap gap={0} style={{ marginLeft: -12 }}><Button kind="plain" small label={t('Edit')} onPress={() => router.push(`/expense/new?group=${g.id}&rule=${r.id}`)} />{r.nextOn ? <Button kind="plain" small label={r.active ? t('Pause') : t('Start again')} disabled={busy} onPress={() => void toggle()} /> : null}<Button kind="plain" small label={t('Stop')} disabled={busy} onPress={() => void stop()} /></Row> : null}
              </Stack></Card>
            );
          })}
        </Stack>
      ) : <Empty icon="repeat" title={t('Nothing repeats here')} body={t('Add an expense and choose Repeat. Each one is then added for you on the right day.')}>{canWrite(g) ? <Button icon="plus" label={t('Add expense')} onPress={() => router.push(`/expense/new?group=${g.id}`)} /> : null}</Empty>}
    </Gate>
  );
}
