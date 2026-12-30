import { Redirect, useLocalSearchParams } from '@app/nav';

/** An address of its own, for links to this part of a group. */
export default function GroupNotes() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={`/group/${id}?tab=notes`} />;
}
