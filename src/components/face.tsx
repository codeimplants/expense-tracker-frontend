import type { Group } from '@app/contract';
import { personKey, useOverview } from '@app/data';
import { Avatar } from '@app/ui';

/** A member's avatar. The colour follows the person, so it is the same in every group and list. */
export function Face({ g, id, size = 36 }: { g: Group; id: string; size?: number }) {
  const friends = useOverview().data?.friends ?? [];
  const m = g.members.find((x) => x.id === id);
  return <Avatar name={m?.name ?? '?'} id={m ? personKey(m, friends) : id} size={size} />;
}
