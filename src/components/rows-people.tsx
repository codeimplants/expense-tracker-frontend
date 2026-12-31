import type { Group } from '@app/contract';
import { myBalances, type Person } from '@app/data';
import { useRouter } from '@app/nav';
import { Avatar, List, ListRow, Row, Text } from '@app/ui';
import type { ReactNode } from 'react';
import { t } from '@/i18n';
import { Owed } from './rows';
import { shortBalance } from './sidebar';
import { activeMembers, plural, settledWords } from './words';
import { GroupPicture } from './group-picture';

export function GroupList({ groups }: { groups: readonly Group[] }) {
  const router = useRouter();
  return (
    <List>
      {groups.map((g) => {
        const mine = myBalances(g);
        const count = activeMembers(g).length;
        const people = count > 1 ? plural(count, 'person', 'people') : t('nobody else here yet');
        return (
          <ListRow key={g.id} testID="group-row" left={<GroupPicture g={g} size={48} />} title={g.name} subtitle={g.archivedAt ? `${people} · ${t('Archived')}` : people}
            label={[g.name, people, shortBalance(mine) || settledWords(g)].join(', ')} right={<Owed balances={mine} plus={t('you get back')} minus={t('you owe')} none={settledWords(g)} />} onPress={() => router.push(`/group/${g.id}`)} />
        );
      })}
    </List>
  );
}
export function PeopleList({ people }: { people: readonly Person[] }) {
  const router = useRouter();
  return (
    <List>
      {people.map((p) => {
        const shared = p.places.filter((x) => !x.group.hidden).map((x) => x.group.name);
        const where = shared.length ? shared.slice(0, 2).join(', ') + (shared.length > 2 ? ` ${t('and {n} more', { n: shared.length - 2 })}` : '') : t('Just the two of you');
        return (
          <ListRow key={p.key} testID="person-row" left={<Avatar name={p.name} id={p.key} size={48} />} title={p.name} subtitle={where} chevron={!p.balances.length}
            label={`${p.name}, ${where}, ${shortBalance(p.balances, t('owes you')) || t('settled up')}`} {...(p.balances.length ? { right: <Owed balances={p.balances} plus={t('owes you')} minus={t('you owe')} /> } : {})} onPress={() => router.push(`/friend/${encodeURIComponent(p.key)}`)} />
        );
      })}
    </List>
  );
}
export const Section = ({ title, action }: { title: string; action?: ReactNode }) => <Row style={{ minHeight: 28, justifyContent: 'space-between', paddingHorizontal: 4, ...(action ? { marginTop: -6, marginBottom: -12 } : { marginBottom: -4 }) }}><Text variant="heading" style={{ flex: 1 }}>{title}</Text>{action}</Row>;
