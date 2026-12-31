import type { Group, Member } from '@app/contract';
import { countRecords, myBalances, takeOver } from '@app/data';
import { useOverlays } from '@app/ui';
import { t } from '@/i18n';
import { looksLike } from './same-name';
import { plural } from './words';

/** Asks first, then makes a name without an account the same person as you. True when it was done. */
export function useThisIsMe(g: Group): (m: Member) => Promise<boolean> {
  const { confirm, toast } = useOverlays();
  return async (m) => {
    const count = await countRecords(g.id, m.id);
    const yes = await confirm({
      title: t('Are you {name}?', { name: m.name }),
      body: `${count ? t('{count} saved under {name} will become yours, and the two balances are added together.', { count: plural(count, 'entry', 'entries'), name: m.name }) : t('Everything saved under {name} will become yours.', { name: m.name })} ${t('{name} is then removed from the group, and payments between the two of you are deleted. Everyone in the group sees this. It can’t be undone.', { name: m.name })}`,
      confirm: t('Yes, this is me'),
    });
    if (!yes) return false;
    await takeOver(g.id, m.id);
    toast(t('Done. Everything under {name} is yours now.', { name: m.name }));
    return true;
  };
}
/** Somebody an import probably added for you: they share your first name, never joined, and have a balance while you have none. */
export function maybeMe(g: Group): Member | null {
  const me = g.members.find((m) => m.id === g.myMemberId);
  if (!me || g.hidden || g.myRole === 'read' || myBalances(g).length) return null;
  const like = g.members.filter((m) => m.active && !m.userId && looksLike(m.name, me.name) && g.balances.some((b) => b.memberId === m.id));
  return like.length === 1 ? like[0]! : null;
}
