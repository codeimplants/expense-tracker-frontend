import { zExpense, type Group } from '@app/contract';
import { discardChange, retryChange, useGroups, useOnline, useQueue, type QueuedChange } from '@app/data';
import { formatMoney } from '@app/money';
import { Banner, Button, Card, Empty, Icon, Row, Stack, Text, timeText, useColors, useOverlays } from '@app/ui';
import { View } from 'react-native';
import { useConflict } from '@/components/conflict';
import { Page, useAction } from '@/components/page';
import { groupTitle } from '@/components/words';
import { t } from '@/i18n';

const VERB = { save: 'Save', delete: 'Delete', restore: 'Restore', transfers: 'Record payment' } as const;
function words(c: QueuedChange, groups: readonly Group[]) {
  const s = c.saves[0] ?? c.before;
  const verb = c.type === 'save' ? (c.saves[0]?.baseVersion === null ? t('Add') : t('Edit')) : t(VERB[c.type]);
  const amount = s ? formatMoney(BigInt(s.amountMinor), s.currency) : '';
  const g = groups.find((x) => c.groupIds.includes(x.id));
  return { title: s?.kind === 'transfer' ? t('{x} payment', { x: c.type === 'transfers' ? t('Record') : verb }) : `${verb} “${s?.description ?? t('expense')}”`, detail: [amount, g && groupTitle(g), timeText(c.createdAt)].filter(Boolean).join(' · '), group: g };
}
/** Changes the server has not accepted yet. Nothing disappears from here without the person choosing it. */
export default function Sync() {
  const c = useColors();
  const queue = useQueue();
  const online = useOnline();
  const groups = useGroups({ hidden: true }).data ?? [];
  const settle = useConflict();
  const { confirm } = useOverlays();
  const [busy, run] = useAction();
  const drop = async (x: QueuedChange) => { if (await confirm({ title: t('Discard this change?'), body: t('It was never saved, so it can’t be brought back.'), confirm: t('Discard'), danger: true })) await run(() => discardChange(x.id)); };
  return (
    <Page back="/account" title={t('Changes waiting to sync')}>
      {queue.length ? (
        <Stack>
          <Text tone="textMuted">{online ? t('These are being sent in order. Anything that needs your decision is marked.') : t('These are safe on this device. They’ll be sent as soon as you’re online.')}</Text>
          {queue.map((x) => {
            const w = words(x, groups);
            const failed = x.status === 'failed';
            const theirs = x.current;
            return (
              <Card key={x.id}><Stack gap={8}>
                <Row style={{ alignItems: 'flex-start' }}><View style={{ paddingTop: 2 }}><Icon name={failed ? 'alert' : 'clock'} size={20} color={failed ? c.negative : c.warning} /></View><View style={{ flex: 1 }}><Text variant="strong">{w.title}</Text><Text variant="small" tone="textMuted">{w.detail}</Text><Text variant="small" tone={failed ? 'negative' : 'warning'}>{failed ? x.error?.message ?? t('Not saved') : t('Waiting to sync')}</Text></View></Row>
                <Row wrap gap={8}>
                  {failed && theirs && w.group ? <Button small label={t('Choose a version')} busy={busy} onPress={() => void run(() => settle(x.id, zExpense.parse(theirs), x.saves[0] ? (zExpense.partial().parse({ ...x.saves[0] }) as never) : null, w.group!))} />
                    : failed ? <Button small icon="refresh" label={t('Try again')} busy={busy} onPress={() => void run(() => retryChange(x.id))} /> : null}
                  <Button kind="secondary" small label={t('Discard')} onPress={() => void drop(x)} />
                </Row>
              </Stack></Card>
            );
          })}
        </Stack>
      ) : <Empty icon="check" title={t('Everything is saved')} body={t('Changes you make offline wait here until this device is online again.')} />}
      {!online && !queue.length ? <Banner icon="offline">{t('You can still add, edit and delete expenses while you’re offline.')}</Banner> : null}
    </Page>
  );
}
