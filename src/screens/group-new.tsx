import { GROUP_TYPES } from '@app/contract';
import { useLocalSearchParams } from '@app/nav';
import { GroupForm } from '@/components/group-form';

export default function NewGroup() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  return <GroupForm back="/" kind={GROUP_TYPES.find((k) => k === type)} />;
}
