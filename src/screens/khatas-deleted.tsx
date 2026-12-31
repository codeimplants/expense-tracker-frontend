import { LIMITS } from '@app/contract';
import { restoreKhata, useDeletedKhatas, wasKept } from '@app/data';
import { Button, Empty, List, ListRow, timeText, useOverlays } from '@app/ui';
import { useRouter } from '@app/nav';
import { KhataIcon } from '@/components/khata';
import { Gate, Page, useAction } from '@/components/page';
import { keptWords, plural } from '@/components/words';
import { t } from '@/i18n';

const daysLeft = (deletedAt: string) => Math.max(1, Math.ceil(LIMITS.khataRestoreDays - (Date.now() - Date.parse(deletedAt)) / 86400_000));

export default function DeletedKhatas() {
  const router = useRouter();
  const khatas = useDeletedKhatas();
  const { toast } = useOverlays();
  const [busy, run] = useAction();
  const restore = (k: { id: string; name: string }) => void run(async () => {
    await restoreKhata(k.id, k.name);
    const kept = wasKept();
    toast(kept ? { text: keptWords(), icon: 'offline' } : { text: t('{name} is back.', { name: k.name }), icon: 'restore', action: { label: t('Open'), onPress: () => router.push(`/khata/${k.id}`) } });
  });
  return (
    <Page back="/khata" title={t('Deleted khatas')}>
      <Gate of={khatas}>
        {(list) => list.length ? (
          <List>{list.map((k) => <ListRow key={k.id} left={<KhataIcon kind={k.kind} size={42} />} title={k.name} subtitle={`${t('Deleted {x}', { x: timeText(k.deletedAt).toLowerCase() })} · ${t('{count} left', { count: plural(daysLeft(k.deletedAt), 'day') })}`} right={<Button kind="secondary" small icon="restore" label={t('Restore')} disabled={busy} onPress={() => restore(k)} />} />)}</List>
        ) : <Empty icon="trash" title={t('No deleted khatas')} body={t('A khata you delete stays here for {days} days, and you can bring it back with everything in it. After that it’s gone for good.', { days: LIMITS.khataRestoreDays })} />}
      </Gate>
    </Page>
  );
}
