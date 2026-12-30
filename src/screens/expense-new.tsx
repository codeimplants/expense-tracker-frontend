import type { Expense, Group } from '@app/contract';
import { formFromExpense, newForm, openDirectGroup, useDeviceSetting, useGroups, useLiveSplit, useOverview, usePerson, useRecurring, type ExpenseForm } from '@app/data';
import { toDecimalString } from '@app/money';
import { Button, Empty, Loading, today } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { useEffect, useMemo, useState } from 'react';
import { ExpenseEditor, LAST_GROUP } from '@/components/expense-editor';
import { Gate, Page, useAction } from '@/components/page';
import { activeMembers, canWrite, groupTitle } from '@/components/words';
import { t } from '@/i18n';

type Params = { group?: string; person?: string; rule?: string; live?: string; people?: string };
export default function NewExpense() {
  const p = useLocalSearchParams<Params>();
  const overview = useOverview();
  if (!overview.data) return <Page back="/" title={t('New expense')}><Gate of={overview}>{() => null}</Gate></Page>;
  if (p.rule && p.group) return <FromRule groupId={p.group} ruleId={p.rule} />;
  if (p.live && p.group) return <FromLive groupId={p.group} liveId={p.live} people={p.people ?? '{}'} />;
  if (p.person) return <ForPerson personKey={p.person} />;
  return <ForGroup groupId={p.group ?? null} />;
}
function ForGroup({ groupId }: { groupId: string | null }) {
  const router = useRouter();
  const last = useDeviceSetting<string | null>(LAST_GROUP, null);
  const groups = useGroups({ hidden: true }).data;
  // Chosen once, so the form does not jump to another group while someone is typing.
  const [chosen, setChosen] = useState<Group | null>(null);
  const usable = groups?.filter((g) => canWrite(g) && (g.id === groupId || (!g.archivedAt && activeMembers(g).length > 1)));
  const pick = usable?.find((g) => g.id === groupId) ?? (groupId ? undefined : usable?.find((g) => g.id === last.value) ?? usable?.find((g) => !g.hidden) ?? usable?.[0]);
  useEffect(() => { if (!chosen && pick && last.ready) setChosen(pick); }, [chosen, pick, last.ready]);
  if (chosen) return <Fresh group={chosen} back={groupId ? `/group/${groupId}` : '/'} />;
  if (pick || !groups || !last.ready) return <Page back="/" title={t('New expense')}><Loading rows={3} /></Page>;
  return (
    <Page back="/" title={t('New expense')}>
      <Empty icon="people" title={groupId ? t('You can’t add an expense here') : t('Who are you sharing with?')} body={groupId ? t('The group was not found, or you can only read it.') : t('Add a friend or make a group first. Friends don’t need an account.')}>
        <Button icon="add-person" label={t('Add a friend')} onPress={() => router.replace('/friend/new')} />
        <Button kind="secondary" icon="people" label={t('Create a group')} onPress={() => router.replace('/group/new')} />
      </Empty>
    </Page>
  );
}
function Fresh({ group, back }: { group: Group; back: string }) {
  const [form] = useState<ExpenseForm>(() => newForm(group, today()));
  return <ExpenseEditor initial={form} group={group} mode={{ kind: 'new' }} back={back} />;
}
function ForPerson({ personKey }: { personKey: string }) {
  const router = useRouter();
  const person = usePerson(personKey);
  const [, run] = useAction();
  const d = person.data;
  const direct = d?.directGroupId ?? null;
  const account = d?.places.find((x) => x.member.userId)?.member.id ?? null;
  const only = d?.places[0]?.group.id ?? null;
  useEffect(() => {
    if (!d || direct) return;
    if (account) void run(async () => { router.replace(`/expense/new?group=${await openDirectGroup(account)}`); });
    else if (only) router.replace(`/expense/new?group=${only}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direct, account, only]);
  if (direct) return <ForGroup groupId={direct} />;
  return <Page back="/friends" title={t('New expense')}><Gate of={person}>{() => <Loading rows={3} />}</Gate></Page>;
}
function FromRule({ groupId, ruleId }: { groupId: string; ruleId: string }) {
  const group = useGroups({ hidden: true }).data?.find((g) => g.id === groupId);
  const rules = useRecurring(groupId);
  const rule = rules.data?.find((r) => r.id === ruleId);
  const initial = useMemo(() => {
    if (!rule || !group) return null;
    const { template: t } = rule;
    const e = { ...t, id: rule.id, groupId, occurredOn: rule.startOn, version: null, createdBy: null, createdAt: '', updatedAt: '', deletedAt: null, recurringRuleId: null, counted: true, batchId: null, importKey: null, commentCount: 0, attachmentIds: [] };
    return { ...formFromExpense(e satisfies Omit<Expense, 'version'> & { version: null }, group), repeat: { frequency: rule.frequency, interval: rule.interval, untilOn: rule.untilOn, maxCount: rule.maxCount } };
    // Opened once per version, so a refresh does not wipe what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rule?.version, !!group]);
  const back = `/group/${groupId}/recurring`;
  if (!rule || !group || !initial) return <Page back={back} title={t('Edit repeating expense')}><Gate of={rules}>{() => <Empty icon="repeat" title={t('This no longer repeats')} body={t('Someone may have stopped it.')} />}</Gate></Page>;
  return <ExpenseEditor key={rule.version} initial={initial} group={group} mode={{ kind: 'rule', rule }} back={back} />;
}
/** Items come from the shared bill. `people` says which member each guest is. */
function FromLive({ groupId, liveId, people }: { groupId: string; liveId: string; people: string }) {
  const group = useGroups({ hidden: true }).data?.find((g) => g.id === groupId);
  const bill = useLiveSplit(liveId);
  const [initial, setInitial] = useState<ExpenseForm | null>(null);
  const data = bill.data;
  useEffect(() => {
    if (initial || !group || !data) return;
    let match: Record<string, string> = {};
    try { match = JSON.parse(people) as Record<string, string>; } catch { /* nobody is matched, and the person can choose */ }
    setInitial({
      ...newForm({ ...group, defaultSplit: null }, today()), description: data.title, currency: data.currency, split: 'itemized',
      items: data.items.map((i) => ({ id: i.id, name: i.name, kind: i.kind, amount: toDecimalString(i.amountMinor, data.currency), people: i.kind === 'item' ? Object.fromEntries(i.guestIds.flatMap((g) => (match[g] ? [[match[g], '1']] : []))) : {} })),
    });
  }, [initial, group, data, people]);
  if (!group || !initial) return <Page back={`/live/${liveId}`} title={group ? groupTitle(group) : t('Review and save')}><Gate of={bill}>{() => <Loading rows={3} />}</Gate></Page>;
  return <ExpenseEditor initial={initial} group={group} mode={{ kind: 'live', liveId }} back={`/live/${liveId}`} />;
}
