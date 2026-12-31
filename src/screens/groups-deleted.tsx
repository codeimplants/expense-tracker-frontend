import { LIMITS } from '@app/contract';
import { restoreGroup, useDeletedGroups, wasKept } from '@app/data';
import { Button, Empty, IconTile, List, ListRow, timeText, useOverlays } from '@app/ui';
import { useRouter } from '@app/nav';
import { Gate, Page, useAction } from '@/components/page';
import { keptWords, plural } from '@/components/words';
import { t } from '@/i18n';

const daysLeft = (deletedAt: string) => Math.max(1, Math.ceil(LIMITS.restoreDays - (Date.now() - Date.parse(deletedAt)) / 86400_000));

export default function DeletedGroups() {
  const router = useRouter();
  const groups = useDeletedGroups();
  const { toast } = useOverlays();
  const [busy, run] = useAction();
  const restore = (g: { id: string; name: string }) => void run(async () => {
    await restoreGroup(g.id, g.name);
    const kept = wasKept();
    toast(kept ? { text: keptWords(), icon: 'offline' } : { text: t('{name} is back.', { name: g.name }), icon: 'restore', action: { label: t('Open'), onPress: () => router.push(`/group/${g.id}`) } });
  });
  return (
    <Page back="/" title={t('Deleted groups')}>
      <Gate of={groups}>
        {(list) => list.length ? (
          <List>{list.map((g) => <ListRow key={g.id} left={<IconTile icon="people" size={42} />} title={g.name} subtitle={`${t('Deleted {x}', { x: timeText(g.deletedAt).toLowerCase() })} · ${t('{count} left', { count: plural(daysLeft(g.deletedAt), 'day') })}`} right={<Button kind="secondary" small icon="restore" label={t('Restore')} disabled={busy} onPress={() => restore(g)} />} />)}</List>
        ) : <Empty icon="trash" title={t('No deleted groups')} body={t('A group you delete stays here for {days} days, and you can bring it back with everything in it. After that it’s gone for good.', { days: LIMITS.restoreDays })} />}
      </Gate>
    </Page>
  );
}
