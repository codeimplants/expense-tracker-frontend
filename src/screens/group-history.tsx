import { useGroup } from '@app/data';
import { useLocalSearchParams } from '@app/nav';
import { t } from '@/i18n';
import { Feed } from '@/components/activity-feed';
import { Page } from '@/components/page';

export default function GroupHistory() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const g = useGroup(id).data;
  return <Page back={`/group/${id}`} kicker={g?.name} title={t('History')}><Feed groupId={id} /></Page>;
}
