import type { Activity } from '@app/contract';
import { restoreExpense, useGroups, useSession } from '@app/data';
import { Avatar, Button, dayName, Icon, isIcon, List, Text, timeText, useColors, useOverlays } from '@app/ui';
import { useRouter } from '@app/nav';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useAction } from './page';
import { activityWords } from './words';
import { t } from '@/i18n';

export function Changes({ changes }: { changes: { label: string; before: string; after: string }[] }) {
  return (
    <View style={{ gap: 6, paddingTop: 4 }}>
      {changes.map((ch) => <Text key={ch.label} variant="small"><Text variant="small" tone="textMuted">{`${ch.label}: `}</Text><Text variant="small" tone="textMuted" style={{ textDecorationLine: 'line-through' }}>{ch.before}</Text>{` → ${ch.after}`}</Text>)}
    </View>
  );
}
function Entry({ a, link }: { a: Activity; link: boolean }) {
  const c = useColors();
  const router = useRouter();
  const { toast } = useOverlays();
  const me = useSession().profile?.userId ?? '';
  const group = useGroups({ hidden: true }).data?.find((g) => g.id === a.groupId);
  const [open, setOpen] = useState(false);
  const [busy, run] = useAction();
  const w = activityWords(a, me, group);
  const expenseId = a.entityType === 'expense' ? a.entityId : typeof (a.after ?? a.before)?.expenseId === 'string' ? String((a.after ?? a.before)!.expenseId) : null;
  const target = !link || !group ? null : expenseId ? `/expense/${expenseId}` : a.entityType === 'note' ? `/group/${a.groupId}/notes` : a.entityType === 'recurring' ? `/group/${a.groupId}/recurring` : group.hidden ? null : `/group/${a.groupId}`;
  const restore = () => void run(async () => {
    const r = await restoreExpense(a.entityId);
    if (r.state === 'failed') throw new Error(r.message ?? t('That could not be restored.'));
    toast({ text: r.state === 'waiting' ? t('Restored on this device. Waiting to sync.') : t('Restored. Balances are back as they were.'), icon: 'restore' });
  });
  return (
    <View style={{ paddingVertical: 12, paddingHorizontal: 16, flexDirection: 'row', gap: 12 }}>
      <View>
        <Avatar name={a.actorName} id={a.actorUserId ? `u_${a.actorUserId}` : a.id} />
        <View aria-hidden style={{ position: 'absolute', right: -4, top: 24, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface }}><Icon name={isIcon(w.icon) ? w.icon : 'activity'} size={14} color={c.textMuted} /></View>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Pressable role={target ? 'link' : undefined} disabled={!target} onPress={() => target && router.push(target)}>
          <Text variant="strong">{w.title}</Text>
          <Text variant="small" tone="textMuted" numberOfLines={3}>{[w.detail, timeText(a.createdAt)].filter(Boolean).join(' · ')}</Text>
        </Pressable>
        {w.changes.length ? (
          <>
            <Pressable role="button" aria-expanded={open} aria-label={open ? t('Hide what changed') : t('Show what changed')} onPress={() => setOpen(!open)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text variant="small" tone="accent">{open ? t('Hide what changed') : t('What changed: {x}', { x: w.changes.map((x) => x.label.toLowerCase()).join(', ') })}</Text><Icon name="down" size={15} color={c.accent} /></Pressable>
            {open ? <Changes changes={w.changes} /> : null}
          </>
        ) : null}
        {a.canRestore ? <View style={{ alignItems: 'flex-start', paddingTop: 6 }}><Button kind="secondary" small icon="restore" label={t('Restore')} busy={busy} onPress={restore} /></View> : null}
      </View>
    </View>
  );
}
/** Under the day each thing happened, in the reader's own time zone. */
export function ActivityList({ items, link = true }: { items: readonly Activity[]; link?: boolean }) {
  const days: { day: string; list: Activity[] }[] = [];
  for (const a of items) {
    const d = new Date(a.createdAt);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const last = days.at(-1);
    if (last?.day === day) last.list.push(a);
    else days.push({ day, list: [a] });
  }
  if (!link) return <List>{items.map((a) => <Entry key={a.id} a={a} link={false} />)}</List>;
  return <View style={{ gap: 8 }}>{days.map(({ day, list }) => <View key={day} style={{ gap: 8 }}><Text variant="small" role="heading" tone="textMuted" style={{ paddingHorizontal: 4, paddingTop: 6 }}>{dayName(day)}</Text><List>{list.map((a) => <Entry key={a.id} a={a} link />)}</List></View>)}</View>;
}
