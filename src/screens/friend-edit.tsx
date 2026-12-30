import { usePerson } from '@app/data';
import { Empty } from '@app/ui';
import { useLocalSearchParams } from '@app/nav';
import { FriendForm } from '@/components/friend-form';
import { Gate, Page } from '@/components/page';
import { t } from '@/i18n';

export default function EditFriend() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const person = usePerson(key);
  const back = `/friend/${encodeURIComponent(key)}`;
  if (person.data?.friend) return <FriendForm friend={person.data.friend} back={back} />;
  return <Page back={back} title={t('Edit friend')}><Gate of={person}>{(p) => <Empty icon="person" title={t('{name} looks after their own details', { name: p.name })} body={t('You know each other through a group, so there’s nothing to edit here.')} />}</Gate></Page>;
}
