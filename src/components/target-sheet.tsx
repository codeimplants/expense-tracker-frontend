import { useFriends, useGroups } from '@app/data';
import { Avatar, IconTile, PickSheet, type PickOption } from '@app/ui';
import { useMemo } from 'react';
import { groupIcon } from './sidebar';
import { activeMembers, canWrite, plural } from './words';
import { t } from '@/i18n';

/** A group, or a friend you share a group with but have no two-person balance with yet. */
export interface Target {
  groupId: string | null;
  memberId: string | null;
}
export function TargetSheet({ open, onClose, value, onPick }: { open: boolean; onClose: () => void; value: string; onPick: (t: Target) => void }) {
  const groups = useGroups().data;
  const people = useFriends().data;
  const options = useMemo(() => {
    const list: (PickOption & Target)[] = [];
    for (const g of groups ?? []) if (!g.archivedAt && canWrite(g)) list.push({ key: g.id, groupId: g.id, memberId: null, label: g.name, detail: plural(activeMembers(g).length, 'person', 'people'), section: t('Groups'), left: <IconTile icon={groupIcon[g.type]} color={g.color} size={36} /> });
    for (const p of people ?? []) {
      const place = p.places.find((x) => x.member.userId);
      if (p.directGroupId) list.push({ key: p.directGroupId, groupId: p.directGroupId, memberId: null, label: p.name, detail: t('Just the two of you'), section: t('Friends'), left: <Avatar name={p.name} id={p.key} size={36} /> });
      else if (place) list.push({ key: p.key, groupId: null, memberId: place.member.id, label: p.name, detail: t('Just the two of you'), section: t('Friends'), left: <Avatar name={p.name} id={p.key} size={36} /> });
    }
    return list;
  }, [groups, people]);
  return <PickSheet open={open} onClose={onClose} title={t('Who is this with?')} options={options} value={value} onPick={(key) => { const t = options.find((o) => o.key === key); if (t) onPick(t); }} />;
}
