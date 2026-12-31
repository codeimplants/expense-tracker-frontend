import type { AppNotification } from '@app/contract';
import { markRead, useNotifications } from '@app/data';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { Button, Empty, IconButton, IconTile, List, ListRow, Segments, Text, timeText, type IconName } from '@app/ui';
import { View } from 'react-native';
import { t } from '@/i18n';
import { fromServer } from '@/i18n/server';
import { Feed } from '@/components/activity-feed';
import { newsTarget } from '@/components/news';
import { Gate, Page, useAction } from '@/components/page';
import { Section } from '@/components/rows-people';

type Tab = 'all' | 'you';
/** What is meant for you, and everything that happened in your groups. */
export default function ActivityFeed() {
  const router = useRouter();
  const { tab: asked } = useLocalSearchParams<{ tab?: string }>();
  const notes = useNotifications();
  const [busy, run] = useAction();
  const tab: Tab = asked === 'all' ? 'all' : 'you';
  return (
    <Page back="/" title={t('Activity')}
      actions={<>{tab === 'you' && notes.unread ? <Button kind="plain" small label={t('Mark as read')} busy={busy} onPress={() => void run(() => markRead(null))} /> : null}<IconButton name="search" label={t('Search everything')} onPress={() => router.push('/search')} /></>}
      pinned={<Segments<Tab> role="tablist" label={t('Show')} value={tab} onChange={(v) => router.setParams({ tab: v === 'all' ? v : undefined })} options={[{ key: 'you', label: notes.unread ? `${t('For you')} · ${notes.unread}` : t('For you') }, { key: 'all', label: t('Everything') }]} />}
      startOver={tab}>
      {tab === 'you' ? <ForYou list={notes} /> : <Feed />}
    </Page>
  );
}
const ICONS: Record<string, IconName> = { expense: 'receipt', payment: 'settle', comment: 'comment', reminder: 'bell', joined: 'add-person', join_request: 'add-person', admin: 'key', recurring: 'repeat', khata: 'khata' };
/** A comment or a personal reminder is in somebody's own words, so it is never translated. */
const bodyOf = (n: AppNotification) => (n.kind === 'comment' || n.title.startsWith('Reminder from ') ? n.body : fromServer(n.body));
function ForYou({ list }: { list: ReturnType<typeof useNotifications> }) {
  const router = useRouter();
  const open = (n: AppNotification) => {
    if (!n.readAt) void markRead(n.id).catch(() => {});
    const to = newsTarget(n);
    if (to) router.push(to);
  };
  const rows = (some: AppNotification[]) => <List>{some.map((n) => (
    <ListRow key={n.id} label={`${n.readAt ? '' : `${t('New')}. `}${fromServer(n.title)}. ${bodyOf(n)}`} onPress={() => open(n)} left={<IconTile icon={ICONS[n.kind] ?? 'bell'} />} title={fromServer(n.title)}
      subtitle={<View><Text variant="small" numberOfLines={3}>{bodyOf(n)}</Text><Text variant="small" tone="textMuted">{timeText(n.createdAt)}</Text></View>} />
  ))}</List>;
  return (
    <Gate of={list}>
      {(all) => {
        if (!all.length) return <Empty icon="bell" title={t('Nothing new')} body={t('New expenses, payments, comments and reminders will show up here.')} />;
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
