import { addUp, useFriends, type Person } from '@app/data';
import { Button, Empty, IconButton, Input, tabular, Text, useWide } from '@app/ui';
import { useRouter } from '@app/nav';
import { useState } from 'react';
import { t } from '@/i18n';
import { Gate, Page } from '@/components/page';
import { PeopleList, Section } from '@/components/rows-people';
import { openSettings } from '@/components/settings-sheet';
import { above, amounts, below } from '@/components/words';

export default function Friends() {
  const router = useRouter();
  const wide = useWide();
  const people = useFriends();
  const [query, setQuery] = useState('');
  const add = () => router.push('/friend/new');
  const part = (title: string, list: Person[], tone?: 'positive' | 'negative') => list.length ? (
    <>
      <Section title={title} action={tone ? <Text variant="strong" tone={tone} style={tabular}>{amounts(addUp(list.flatMap((p) => (tone === 'positive' ? above : below)(p.balances))))}</Text> : null} />
      <PeopleList people={list} />
    </>
  ) : null;
  return (
    <Page tab title={t('Friends')} actions={wide ? <Button small icon="add-person" label={t('Add a friend')} onPress={add} /> : <><IconButton name="add-person" label={t('Add a friend')} onPress={add} /><IconButton name="settings" label={t('App settings')} onPress={openSettings} /></>}>
      <Gate of={people}>
        {(all) => {
          if (!all.length) return <Empty icon="friends" title={t('Nobody here yet')} body={t('Add someone by name to share costs with them. They don’t need an account.')}><Button label={t('Add a friend')} onPress={add} /></Empty>;
          const shown = all.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
          // Somebody who owes you in one currency and is owed in another is listed once, by the first.
          const owed = shown.filter((p) => above(p.balances).length);
          const owe = shown.filter((p) => !above(p.balances).length && p.balances.length);
          return (
            <>
              <Input value={query} onChangeText={setQuery} placeholder={t('Find a friend')} aria-label={t('Find a friend')} autoCorrect={false} returnKeyType="search" />
              {part(t('Owe you'), owed, 'positive')}
              {part(t('You owe'), owe, 'negative')}
              {part(t('Settled up'), shown.filter((p) => !p.balances.length))}
              {shown.length ? null : <Text tone="textMuted" center style={{ paddingVertical: 24 }}>{t('Nobody by that name.')}</Text>}
            </>
          );
        }}
      </Gate>
    </Page>
  );
}
