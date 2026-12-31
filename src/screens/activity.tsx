import type { AppNotification } from '@app/contract';
import { markRead, useActivity, useGroup, useNotifications } from '@app/data';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { Button, Empty, IconButton, IconTile, List, ListRow, Segments, Text, timeText, useWide, type IconName } from '@app/ui';
import { View } from 'react-native';
import { t } from '@/i18n';
import { fromServer } from '@/i18n/server';
import { ActivityList } from '@/components/activity-list';
import { Gate, Page, useAction } from '@/components/page';
import { Section } from '@/components/rows-people';
import { openSettings } from '@/components/settings-sheet';

type Tab = 'all' | 'you';
/** Everything that happened in your groups, and what is meant for you. */
export default function ActivityFeed() {
  const router = useRouter();
  const wide = useWide();
  const { tab: asked, group: groupId } = useLocalSearchParams<{ tab?: string; group?: string }>();
  const notes = useNotifications();
  const [busy, run] = useAction();
  const tab: Tab = asked === 'you' ? 'you' : 'all';
  if (groupId) return <History groupId={groupId} />;
  return (
    <Page tab title={t('Activity')}
      actions={<>{tab === 'you' && notes.unread ? <Button kind="plain" small label={t('Mark as read')} busy={busy} onPress={() => void run(() => markRead(null))} /> : null}<IconButton name="search" label={t('Search everything')} onPress={() => router.push('/search')} />{wide ? null : <IconButton name="settings" label={t('App settings')} onPress={openSettings} />}</>}>
      <Segments<Tab> role="tablist" label={t('Show')} value={tab} onChange={(v) => router.setParams({ tab: v === 'you' ? v : undefined })} options={[{ key: 'all', label: t('Everything') }, { key: 'you', label: notes.unread ? `${t('For you')} · ${notes.unread}` : t('For you') }]} />
      {tab === 'you' ? <ForYou list={notes} /> : <Feed />}
    </Page>
  );
}
function History({ groupId }: { groupId: string }) {
  const g = useGroup(groupId).data;
  return <Page back={`/group/${groupId}`} kicker={g?.name} title={t('History')}><Feed groupId={groupId} /></Page>;
}
function Feed({ groupId }: { groupId?: string }) {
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
const ICONS: Record<string, IconName> = { comment: 'comment', reminder: 'bell', joined: 'add-person', join_request: 'add-person', admin: 'key', recurring: 'repeat' };
const target = (n: AppNotification) => n.entityType === 'expense' && n.entityId ? `/expense/${n.entityId}` : n.entityType === 'join_request' && n.groupId ? `/group/${n.groupId}/members` : n.entityType === 'recurring' && n.groupId ? `/group/${n.groupId}/recurring` : n.groupId ? `/group/${n.groupId}` : null;
function ForYou({ list }: { list: ReturnType<typeof useNotifications> }) {
  const router = useRouter();
  const open = (n: AppNotification) => {
    if (!n.readAt) void markRead(n.id).catch(() => {});
    const to = target(n);
    if (to) router.push(to);
  };
  const rows = (some: AppNotification[]) => <List>{some.map((n) => (
    <ListRow key={n.id} label={`${n.readAt ? '' : `${t('New')}. `}${fromServer(n.title)}. ${fromServer(n.body)}`} onPress={() => open(n)} left={<IconTile icon={ICONS[n.kind] ?? 'bell'} />} title={fromServer(n.title)}
      subtitle={<View><Text variant="small" numberOfLines={3}>{fromServer(n.body)}</Text><Text variant="small" tone="textMuted">{timeText(n.createdAt)}</Text></View>} />
  ))}</List>;
  return (
    <Gate of={list}>
      {(all) => {
        if (!all.length) return <Empty icon="bell" title={t('Nothing new')} body={t('Comments, reminders and people joining your groups will show up here.')} />;
        const [fresh, old] = [all.filter((n) => !n.readAt), all.filter((n) => n.readAt)];
        return (
          <>
            {fresh.length ? <><Section title={t('New')} />{rows(fresh)}</> : null}
            {old.length ? <><Section title={t('Earlier')} />{rows(old)}</> : null}
            {list.loadMore || list.loadingMore ? <Button kind="secondary" label={t('Show older')} busy={list.loadingMore} onPress={() => list.loadMore?.()} /> : null}
          </>
        );
      }}
    </Gate>
  );
}
