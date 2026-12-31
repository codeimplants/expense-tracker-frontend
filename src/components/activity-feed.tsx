import { useActivity } from '@app/data';
import { Button, Empty } from '@app/ui';
import { t } from '@/i18n';
import { ActivityList } from './activity-list';
import { Gate } from './page';

/** What happened in every group, or in one of them. */
export function Feed({ groupId }: { groupId?: string }) {
  const feed = useActivity(groupId);
  return (
    <Gate of={feed}>
      {(items) => items.length ? (
        <>
          <ActivityList items={items} />
          {feed.loadMore || feed.loadingMore ? <Button kind="secondary" label={t('Show older activity')} busy={feed.loadingMore} onPress={() => feed.loadMore?.()} /> : null}
        </>
      ) : <Empty icon="bell" title={t('Nothing has happened yet')} body={t('Every expense, edit, payment and deletion in your groups will be listed here.')} />}
    </Gate>
  );
}
