import { zExpense, type Group } from '@app/contract';
import { discardChange, isQuiet, retryChange, useGroups, useOnline, useWaiting, type Op, type QueuedChange } from '@app/data';
import { formatMoney } from '@app/money';
import { Banner, Button, Card, Empty, Icon, Row, Stack, Text, timeText, useColors, useOverlays, type IconName } from '@app/ui';
import { View } from 'react-native';
import { useConflict } from '@/components/conflict';
import { Page, useAction } from '@/components/page';
import { groupTitle } from '@/components/words';
import { t } from '@/i18n';
import { fromServer } from '@/i18n/server';

const VERB = { add: 'Add “{name}”', save: 'Edit “{name}”', delete: 'Delete “{name}”', restore: 'Restore “{name}”' } as const;
const PAYMENT = { add: 'Record a payment', save: 'Edit a payment', delete: 'Delete a payment', restore: 'Restore a payment' } as const;
const OPS: Record<string, string> = {
  'group.new': 'Create the group “{name}”', 'group.save': 'Change the group “{name}”', 'group.delete': 'Delete the group “{name}”', 'group.restore': 'Restore the group “{name}”', 'group.leave': 'Leave the group “{name}”',
  'member.new': 'Add {name} to the group', 'member.save': 'Change the details of {name}', 'member.delete': 'Remove {name} from the group', 'role.save': 'Change what {name} can do', 'reminders.save': 'Change the reminder setting', 'archive.save': 'Archive the group “{name}”', 'archive.back': 'Take {name} out of the archive',
  'category.new': 'Add the category “{name}”', 'category.save': 'Change the category “{name}”', 'category.delete': 'Delete the category “{name}”', 'friend.new': 'Add {name} as a friend', 'friend.save': 'Change the details of {name}',
  'comment.new': 'Add a comment', 'comment.save': 'Add a comment', 'comment.delete': 'Delete a comment', 'note.new': 'Add the note “{name}”', 'note.save': 'Change the note “{name}”', 'note.delete': 'Delete the note “{name}”',
  'recurring.new': 'Set up the repeating expense “{name}”', 'recurring.save': 'Change the repeating expense “{name}”', 'recurring.delete': 'Stop the repeating expense “{name}”',
  'khata.new': 'Add the khata “{name}”', 'khata.save': 'Change the khata “{name}”', 'khata.delete': 'Delete the khata “{name}”', 'khata.restore': 'Restore the khata “{name}”',
  'khata-entry.new': 'Add an entry to “{name}”', 'khata-entry.save': 'Change an entry in “{name}”', 'khata-entry.delete': 'Delete an entry from “{name}”',
  'receipt.new': 'Add a receipt', 'receipt.save': 'Add a receipt', 'receipt.link': 'Add a receipt', 'receipt.delete': 'Remove a receipt', 'photo.new': 'Change the photo of “{name}”', 'photo.delete': 'Remove the photo of “{name}”', 'profile.save': 'Change your profile',
};
const actOf = (op: Op) => (op.isNew && op.act === 'save' ? 'new' : op.kind === 'member' && op.body.active === false ? 'delete' : op.kind === 'archive' && !op.body.archived ? 'back' : op.act);
const opWords = (op: Op) => t(OPS[`${op.kind}.${actOf(op)}`] ?? 'Change “{name}”', { name: op.name });
function words(c: QueuedChange, groups: readonly Group[]) {
  const g = groups.find((x) => c.groupIds.includes(x.id) || x.id === c.op?.groupId);
  const s = c.saves[0] ?? c.before;
  const act = c.type === 'delete' || c.type === 'restore' ? c.type : c.type === 'transfers' || c.saves[0]?.baseVersion === null ? 'add' : 'save';
  const title = c.op ? opWords(c.op) : s?.kind === 'transfer' ? t(PAYMENT[act]) : t(VERB[act], { name: s?.description ?? t('expense') });
  const amount = s ? formatMoney(BigInt(s.amountMinor), s.currency) : '';
  return { title, detail: [amount, g && (c.op?.kind !== 'group' || g.hidden) && groupTitle(g), timeText(c.createdAt)].filter(Boolean).join(' · '), group: g };
}
/** Changes the server has not accepted yet. Nothing disappears from here without the person choosing it. */
export default function Sync() {
  const c = useColors();
  const queue = useWaiting().filter((x) => !isQuiet(x));
  const online = useOnline();
  const groups = useGroups({ hidden: true }).data ?? [];
  const settle = useConflict();
  const { confirm } = useOverlays();
  const [busy, run] = useAction();
  const drop = async (x: QueuedChange) => { if (await confirm({ title: t('Discard this change?'), body: t('It was never saved, so it can’t be brought back. Other waiting changes that depend on it are discarded too.'), confirm: t('Discard'), danger: true })) await run(() => discardChange(x.id)); };
  return (
    <Page back="/account" title={t('Changes waiting to sync')}>
      {queue.length ? (
        <Stack>
          <Text tone="textMuted">{online ? t('These are being sent in order. Anything that needs your decision is marked.') : t('These are safe on this device. They’ll be sent as soon as you’re online.')}</Text>
          {queue.map((x) => {
            const w = words(x, groups);
            const failed = x.status === 'failed';
            const theirs = x.current;
            const newer = x.op && x.error?.code === 'stale_version' ? (theirs as { version?: number } | null)?.version : undefined;
            const icon: IconName = failed ? 'alert' : 'clock';
            return (
              <Card key={x.id}><Stack gap={8}>
                <Row style={{ alignItems: 'flex-start' }}><View style={{ paddingTop: 2 }}><Icon name={icon} size={20} color={failed ? c.negative : c.warning} /></View><View style={{ flex: 1 }}><Text variant="strong">{w.title}</Text><Text variant="small" tone="textMuted">{w.detail}</Text><Text variant="small" tone={failed ? 'negative' : 'warning'}>{failed ? (x.error ? fromServer(x.error.message) : t('Not saved')) : t('Waiting to sync')}</Text></View></Row>
                <Row wrap gap={8}>
                  {failed && theirs && !x.op && w.group ? <Button small label={t('Choose a version')} busy={busy} onPress={() => void run(() => settle(x.id, zExpense.parse(theirs), x.saves[0] ? (zExpense.partial().parse({ ...x.saves[0] }) as never) : null, w.group!))} />
                    : failed && newer !== undefined ? <Button small label={t('Use my version')} busy={busy} onPress={() => void run(() => retryChange(x.id, newer))} />
                      : failed ? <Button small icon="refresh" label={t('Try again')} busy={busy} onPress={() => void run(() => retryChange(x.id))} /> : null}
                  <Button kind="secondary" small label={t('Discard')} onPress={() => void drop(x)} />
                </Row>
              </Stack></Card>
            );
          })}
        </Stack>
      ) : <Empty icon="check" title={t('Everything is saved')} body={t('Changes you make offline wait here until this device is online again.')} />}
      {!online && !queue.length ? <Banner icon="offline">{t('You’re offline. You can keep working, and your changes will sync once you’re online.')}</Banner> : null}
    </Page>
  );
}
