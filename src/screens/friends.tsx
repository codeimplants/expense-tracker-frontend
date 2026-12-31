import { addUp, useFriends, type Person } from '@app/data';
import { Button, Chips, Empty, IconButton, Input, tabular, Text, useWide } from '@app/ui';
import { useRouter } from '@app/nav';
import { useState } from 'react';
import { t } from '@/i18n';
import { Gate, Page } from '@/components/page';
import { PeopleList, Section } from '@/components/rows-people';
import { openSettings } from '@/components/settings-sheet';
import { above, amounts, below } from '@/components/words';

type Show = 'all' | 'owed' | 'owe' | 'settled';
export default function Friends() {
  const router = useRouter();
  const wide = useWide();
  const people = useFriends();
  const [query, setQuery] = useState('');
  const [show, setShow] = useState<Show>('all');
  const add = () => router.push('/friend/new');
  const part = (title: string, list: Person[], tone?: 'positive' | 'negative') => list.length ? (
    <>
      <Section title={title} action={tone ? <Text variant="strong" tone={tone} style={tabular}>{amounts(addUp(list.flatMap((p) => (tone === 'positive' ? above : below)(p.balances))))}</Text> : null} />
      <PeopleList people={list} />
    </>
  ) : null;
  const many = (people.data?.length ?? 0) > 1;
  return (
    <Page tab title={t('Friends')} actions={wide ? <Button small icon="add-person" label={t('Add a friend')} onPress={add} /> : <><IconButton name="add-person" label={t('Add a friend')} onPress={add} /><IconButton name="settings" label={t('App settings')} onPress={openSettings} /></>}
      startOver={`${show} ${query}`} pinned={people.data?.length ? <><Input value={query} onChangeText={setQuery} placeholder={t('Find a friend')} aria-label={t('Find a friend')} autoCorrect={false} returnKeyType="search" />{many || show !== 'all' ? <Chips tight label={t('Show')} value={show} onChange={setShow} options={[{ key: 'all', label: t('All'), minWidth: 60 }, { key: 'owed', label: t('You get back') }, { key: 'owe', label: t('You owe') }, { key: 'settled', label: t('Settled') }]} /> : null}</> : null}>
      <Gate of={people}>
        {(all) => {
          if (!all.length) return <Empty icon="friends" title={t('Nobody here yet')} body={t('Add someone by name to share costs with them. They don’t need an account.')}><Button label={t('Add a friend')} onPress={add} /></Empty>;
          const looking = query.trim().toLowerCase();
          const named = all.filter((p) => p.name.toLowerCase().includes(looking));
          const shown = named.filter((p) => show === 'all' || (show === 'settled' ? !p.balances.length : (show === 'owe' ? below(p.balances) : above(p.balances)).length > 0));
          // Somebody who owes you in one currency and is owed in another is listed once, by the first.
          const owed = show === 'owe' ? [] : shown.filter((p) => above(p.balances).length);
          const owe = shown.filter((p) => !owed.includes(p) && p.balances.length);
          return (
            <>
              {part(t('Owe you'), owed, 'positive')}
              {part(t('You owe'), owe, 'negative')}
              {part(t('Settled up'), shown.filter((p) => !p.balances.length))}
              {shown.length ? null : <Text tone="textMuted" center style={{ paddingVertical: 24 }}>{looking && !named.length ? t('Nobody by that name.') : t('Nobody like that right now.')}</Text>}
            </>
          );
        }}
      </Gate>
    </Page>
  );
}
