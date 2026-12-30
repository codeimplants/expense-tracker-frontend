import { useGroup } from '@app/data';
import { useLocalSearchParams } from '@app/nav';
import { GroupForm } from '@/components/group-form';
import { Gate, Page } from '@/components/page';
import { t } from '@/i18n';

export default function EditGroup() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  const back = `/group/${id}/settings`;
  return group.data ? <GroupForm group={group.data} back={back} /> : <Page back={back} title={t('Edit group')}><Gate of={group}>{() => null}</Gate></Page>;
}
