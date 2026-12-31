import { LIMITS } from '@app/contract';
import { myBalances, useDeletedGroups, useGroups, useMyRequests } from '@app/data';
import { Button, Chips, Empty, IconButton, IconTile, Input, List, ListRow, Text, useWide } from '@app/ui';
import { useRouter } from '@app/nav';
import { useState } from 'react';
import { t } from '@/i18n';
import { JoinSheet } from '@/components/join-sheet';
import { Gate, Page } from '@/components/page';
import { GroupList, Section } from '@/components/rows-people';
import { openSettings, settingRow } from '@/components/settings-sheet';
import { groupIcon } from '@/components/sidebar';
import { above, below, plural } from '@/components/words';

type Show = 'all' | 'owed' | 'owe' | 'settled';
export default function Groups() {
  const router = useRouter();
  const wide = useWide();
  const groups = useGroups();
  const [query, setQuery] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [archived, setArchived] = useState(false);
  const [joining, setJoining] = useState(false);
  const asked = useMyRequests().data ?? [];
  const deleted = useDeletedGroups().data?.length ?? 0;
  const many = (groups.data?.filter((g) => !g.archivedAt && g.name.toLowerCase().includes(query.trim().toLowerCase())).length ?? 0) > 1;
  return (
    <Page tab title={t('Groups')} actions={<>{wide ? <Button small icon="plus" label={t('New group')} onPress={() => router.push('/group/new')} /> : <><IconButton name="search" label={t('Search')} onPress={() => router.push('/search')} /><IconButton name="plus" label={t('New group')} onPress={() => router.push('/group/new')} /><IconButton name="settings" label={t('App settings')} onPress={openSettings} /></>}</>}
      startOver={`${show} ${query}`} pinned={groups.data?.length ? <><Input value={query} onChangeText={setQuery} placeholder={t('Find a group')} aria-label={t('Find a group')} autoCorrect={false} returnKeyType="search" />{many || show !== 'all' ? <Chips tight label={t('Show')} value={show} onChange={setShow} options={[{ key: 'all', label: t('All'), minWidth: 60 }, { key: 'owed', label: t('You get back') }, { key: 'owe', label: t('You owe') }, { key: 'settled', label: t('Settled') }]} /> : null}</> : null}>
      <Gate of={groups}>
        {(all) => {
          const looking = query.trim().toLowerCase();
          const named = all.filter((g) => g.name.toLowerCase().includes(looking));
          const open = named.filter((g) => !g.archivedAt);
          const old = named.filter((g) => g.archivedAt);
          const shown = open.filter((g) => { const mine = myBalances(g); return show === 'all' || (show === 'settled' ? !mine.length && !g.debts.length : (show === 'owe' ? below(mine) : above(mine)).length > 0); });
          const busy = shown.filter((g) => myBalances(g).length);
          const settled = shown.filter((g) => !myBalances(g).length);
          return (
            <>
              {open.length || looking ? null : <Empty icon="people-two" title={t('No groups yet')} body={t('Make one for a trip, your home or a night out.')}><Button icon="plus" label={t('Create a group')} onPress={() => router.push('/group/new')} /></Empty>}
              {busy.length ? <GroupList groups={busy} /> : null}
              {settled.length ? <GroupList groups={settled} /> : null}
              {open.length && !shown.length ? <Text tone="textMuted" center style={{ paddingVertical: 24 }}>{t('No groups like that right now.')}</Text> : null}
              {looking && !named.length ? <Text tone="textMuted" center style={{ paddingVertical: 24 }}>{t('No group by that name.')}</Text> : null}
              {looking || !asked.length ? null : <><Section title={t('Waiting for an admin')} /><List>{asked.map((r) => <ListRow key={r.code} chevron left={<IconTile icon={groupIcon[r.groupType]} />} title={r.groupName} subtitle={t('You asked to join')} onPress={() => router.push(`/ask/${r.code}`)} />)}</List></>}
              {looking ? null : <List>
                {settingRow('link', t('Join a group'), t('Type its ID or open an invite link'), () => setJoining(true))}
                {old.length ? settingRow('archive', t('Archived groups'), archived ? t('Hide them again') : plural(old.length, 'group'), () => setArchived(!archived)) : null}
                {deleted ? settingRow('trash', t('Deleted groups'), t('They can be brought back for {days} days', { days: LIMITS.restoreDays }), () => router.push('/groups/deleted')) : null}
              </List>}
              {(archived || looking) && old.length ? <><Section title={t('Archived groups')} /><GroupList groups={old} /></> : null}
            </>
          );
        }}
      </Gate>
      <JoinSheet open={joining} onClose={() => setJoining(false)} />
    </Page>
  );
}
