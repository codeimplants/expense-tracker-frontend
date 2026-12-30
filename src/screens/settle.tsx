import { useFriends, useGroups, type Person } from '@app/data';
import { useRouter } from '@app/nav';
import { Avatar, Empty, IconTile, List, ListRow, tabular, Text } from '@app/ui';
import { t } from '@/i18n';
import { Gate, Page } from '@/components/page';
import { Section } from '@/components/rows-people';
import { groupIcon } from '@/components/sidebar';
import { above, amounts, below, canWrite, plural } from '@/components/words';

/** Starts from the person, or from a whole group. */
export default function Settle() {
  const router = useRouter();
  const people = useFriends();
  const groups = useGroups().data?.filter((g) => !g.archivedAt && g.debts.length && canWrite(g)) ?? [];
  const rows = (list: Person[], side: typeof above, tone: 'positive' | 'negative') => (
    <List>{list.map((p) => <ListRow key={p.key} chevron left={<Avatar name={p.name} id={p.key} size={48} />} title={p.name} subtitle={p.places.filter((x) => side(x.balances).length).map((x) => (x.group.hidden ? t('Just the two of you') : x.group.name)).join(', ')} right={<Text variant="strong" tone={tone} style={tabular}>{amounts(side(p.balances))}</Text>} onPress={() => router.push(`/friend/${encodeURIComponent(p.key)}/settle`)} />)}</List>
  );
  return (
    <Page back="/" closes title={t('Settle up')}>
      <Gate of={people}>
        {(all) => {
          const [owe, owed] = [all.filter((p) => below(p.balances).length), all.filter((p) => above(p.balances).length)];
          if (!owe.length && !owed.length && !groups.length) return <Empty icon="check-all" title={t('You’re all settled up')} body={t('There’s nothing to pay.')} />;
          return (
            <>
              {owe.length ? <><Section title={t('You owe')} />{rows(owe, below, 'negative')}</> : null}
              {owed.length ? <><Section title={t('Owes you')} />{rows(owed, above, 'positive')}</> : null}
              {groups.length ? <><Section title={t('Or a whole group')} /><List>{groups.map((g) => <ListRow key={g.id} chevron left={<IconTile icon={groupIcon[g.type]} color={g.color} size={48} />} title={g.name} subtitle={t('{payments} clear everything', { payments: plural(g.debts.length, 'payment') })} onPress={() => router.push(`/group/${g.id}/settle`)} />)}</List></> : null}
            </>
          );
        }}
      </Gate>
    </Page>
  );
}
