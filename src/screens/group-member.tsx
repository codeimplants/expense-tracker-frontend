import { ROLES, uuidv7, zUpiId, type Group, type Member, type Role } from '@app/contract';
import { countRecords, saveMember, setRole, useFriends, useGroup } from '@app/data';
import { formatFixed, parseFixed } from '@app/money';
import { Avatar, Banner, Button, Chips, Empty, Field, List, ListRow, Stack, Text, useOverlays } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { useState } from 'react';
import { useStale } from '@/components/conflict';
import { Gate, Page, useAction, useBack, useSaveCheck, useUnsavedGuard } from '@/components/page';
import { Section } from '@/components/rows-people';
import { activeMembers, orKept, plural, ROLE_NAMES } from '@/components/words';
import { Face } from '@/components/face';
import { useThisIsMe } from '@/components/this-is-me';
import { t } from '@/i18n';

export default function MemberPage() {
  const { id, memberId } = useLocalSearchParams<{ id: string; memberId: string }>();
  const group = useGroup(id);
  const back = `/group/${id}/members`;
  const g = group.data;
  if (!g) return <Page back={back} title={t('Person')}><Gate of={group}>{() => null}</Gate></Page>;
  if (memberId === 'new') return <AddPeople g={g} back={back} />;
  const m = g.members.find((x) => x.id === memberId);
  return m ? <EditMember key={m.id} g={g} m={m} back={back} /> : <Page back={back} title={t('Person')}><Empty icon="person" title={t('That person was not found')} body={t('They may have been removed from the group.')} /></Page>;
}
function AddPeople({ g, back }: { g: Group; back: string }) {
  const { toast } = useOverlays();
  const [busy, run] = useAction();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const friends = useFriends().data ?? [];
  const inside = activeMembers(g);
  const others = friends.filter((p) => (p.friend || p.userId) && !inside.some((m) => (p.userId && m.userId === p.userId) || (p.friend && m.friendId === p.friend.id)));
  const blank = { email: null, phone: null, upiId: null, defaultWeight: 1000, active: true, baseVersion: null };
  const add = () => {
    if (!name.trim()) return setError(t('Enter a name.'));
    void run(async () => {
      await saveMember(g.id, uuidv7(), { ...blank, name: name.trim(), friendId: null });
      toast(orKept(t('{x} added.', { x: name.trim() })));
      setName('');
    });
  };
  return (
    <Page back={back} kicker={g.name} title={t('Add people')}>
      <Field label={t('Name')} value={name} onChangeText={(v) => { setName(v); setError(null); }} autoCapitalize="words" error={error} help={t('They don’t need an account. Everything saved under this name is theirs if they join later.')} submitBehavior="submit" onSubmitEditing={add} />
      <Button icon="plus" label={t('Add')} busy={busy} onPress={add} />
      {others.length ? <><Section title={t('Your friends')} /><List>{others.map((p) => <ListRow key={p.key} left={<Avatar name={p.name} id={p.key} size={36} />} title={p.name} label={t('Add {name}', { name: p.name })} right={<Text variant="label" tone="accent">{t('Add')}</Text>} onPress={() => void run(async () => {
        await saveMember(g.id, uuidv7(), { ...blank, name: p.name, friendId: p.friend?.id ?? null, sourceMemberId: p.friend ? null : p.places.find((x) => x.member.userId)?.member.id ?? null });
        toast(orKept(t('{name} added.', { name: p.name })));
      })} />)}</List></> : null}
      <Section title={t('In the group now')} />
      <List>{inside.map((m) => <ListRow key={m.id} left={<Face g={g} id={m.id} />} title={m.id === g.myMemberId ? t('{name} (you)', { name: m.name }) : m.name} />)}</List>
    </Page>
  );
}
function EditMember({ g, m, back }: { g: Group; m: Member; back: string }) {
  const router = useRouter();
  const goBack = useBack(back);
  const { choose, confirm, toast } = useOverlays();
  const sure = useSaveCheck();
  const saveOver = useStale();
  const [busy, run] = useAction();
  const [start] = useState({ name: m.name, email: m.email ?? '', phone: m.phone ?? '', upiId: m.upiId ?? '', weight: formatFixed(BigInt(m.defaultWeight), 3) });
  const [form, setForm] = useState(start);
  const [tried, setTried] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(start);
  const leave = useUnsavedGuard(dirty);
  const thisIsMe = useThisIsMe(g);
  const account = !!m.userId;
  const weight = parseFixed(form.weight, 3);
  const errors = {
    name: form.name.trim() ? null : t('Enter a name.'), email: form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim()) ? t('Enter a valid email address, or leave it empty.') : null,
    upiId: !account && form.upiId.trim() && !zUpiId.safeParse(form.upiId.trim()).success ? t('A UPI ID looks like name@bank.') : null, weight: weight === null || weight < 0n || weight > 1000000n ? t('Enter a number, such as 1 or 1.5.') : null,
  };
  const body = (active: boolean) => ({ name: form.name.trim(), email: account ? m.email : form.email.trim() || null, phone: account ? m.phone : form.phone.trim() || null, upiId: account ? null : form.upiId.trim() || null, defaultWeight: Number(weight ?? 1000n), active, friendId: m.friendId });
  const save = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    if (!(await sure(t('Everyone in the group sees the change.')))) return;
    void run(async () => {
      await saveOver('this person', m.version, (baseVersion) => saveMember(g.id, m.id, { ...body(true), baseVersion }));
      toast(orKept(t('Saved.')));
      leave(goBack);
    });
  };
  const change = async (role: Role) => {
    if (role === m.role) return;
    if (role === 'owner' && !(await confirm({ title: t('Make {name} an admin?', { name: m.name }), body: t('They can let people in, choose what others can do, and delete the group. You stay an admin too.'), confirm: t('Make admin') }))) return;
    if (role !== 'owner' && !(await sure(undefined, t('Change what {name} can do to “{role}”?', { name: m.name, role: t(ROLE_NAMES[role]) }), t('Change it')))) return;
    await run(async () => { await setRole(g.id, m.id, role); toast(orKept(t('Changed.'))); });
  };
  /** What should happen to the expenses and payments somebody is in. Null: nobody is removed after all. */
  const askRecords = async (): Promise<'keep' | 'delete' | null> => {
    const count = g.lastExpenseOn || g.expenseCount || g.balances.length ? await countRecords(g.id, m.id) : 0;
    const title = t('Remove {name}?', { name: m.name });
    if (count === 0) return (await confirm({ title, body: t('They have no expenses or payments in this group.'), confirm: t('Remove'), danger: true })) ? 'keep' : null;
    const pick = await choose({
      title,
      body: `${count === null ? t('{name} may have expenses and payments in this group.', { name: m.name }) : t('{name} is part of {count} in this group.', { name: m.name, count: plural(count, 'entry', 'entries') })}\n\n${t('Keep them, and everything stays under their name, with any balance. Only the person leaves the group.')}`,
      options: [{ key: 'keep', label: t('Keep records, remove person'), kind: 'primary' }, { key: 'delete', label: t('Delete records too'), kind: 'danger' }, { key: 'no', label: t('Cancel'), kind: 'secondary' }],
    });
    if (pick !== 'delete') return pick === 'keep' ? 'keep' : null;
    const sureTo = await confirm({
      title: count === null ? t('Delete all their records?') : t('Delete {count}?', { count: plural(count, 'entry', 'entries') }),
      body: t('Every expense and payment with {name} is deleted for the whole group, including what other people paid or shared in them. Balances are worked out again. You can restore each one from the group’s history.', { name: m.name }), confirm: t('Delete and remove'), danger: true,
    });
    return sureTo ? 'delete' : null;
  };
  const remove = () => void run(async () => {
    const records = await askRecords();
    if (!records) return;
    if ((await saveOver('this person', m.version, (baseVersion) => saveMember(g.id, m.id, { ...body(false), name: m.name, defaultWeight: m.defaultWeight, records, baseVersion }))) !== 'saved') return;
    toast(orKept(t('{name} removed.', { name: m.name })));
    leave(goBack);
  });
  return (
    <Page back={back} kicker={g.name} title={m.name} footer={<Button label={t('Save')} busy={busy} disabled={!dirty} onPress={save} />}>
      {account ? <Banner icon="person">{t('{name} has an account and looks after their own name and details.', { name: m.name })}</Banner> : (
        <Stack>
          <Field label={t('Name')} value={form.name} onChangeText={(name) => setForm({ ...form, name })} error={tried ? errors.name : null} />
          {<Field label={t('Email (optional)')} value={form.email} onChangeText={(email) => setForm({ ...form, email })} inputMode="email" autoCapitalize="none" autoCorrect={false} error={tried ? errors.email : null} />}
          <Field label={t('Phone (optional)')} value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} inputMode="tel" />
          <Field label={t('UPI ID (optional)')} value={form.upiId} onChangeText={(upiId) => setForm({ ...form, upiId })} autoCapitalize="none" autoCorrect={false} error={tried ? errors.upiId : null} />
          {<Button kind="secondary" icon="link" label={t('Invite {name}', { name: m.name })} onPress={() => router.push(`/group/${g.id}/invite?member=${m.id}`)} />}
        </Stack>
      )}
      <Field label={t('Usual number of shares')} value={form.weight} onChangeText={(v) => setForm({ ...form, weight: v })} inputMode="decimal" error={tried ? errors.weight : null} help={t('Filled in for you when you split by shares. Use 2 for a couple counted as one person.')} />
      {account && g.myRole === 'owner' ? (
        <Stack gap={8}>
          <Text variant="label">{t('What {name} can do', { name: m.name })}</Text>
          <Chips<Role> label={t('Permission')} value={m.role} onChange={(role) => void change(role)} options={ROLES.map((r) => ({ key: r, label: t(ROLE_NAMES[r]) }))} />
        </Stack>
      ) : null}
      {account || g.hidden ? null : (
        <Stack gap={6}>
          <Button kind="secondary" icon="person" label={t('This is me')} busy={busy} onPress={() => void run(async () => { if (await thisIsMe(m)) leave(goBack); })} />
          <Text variant="small" tone="textMuted" center>{t('If an import added you a second time, this joins the two.')}</Text>
        </Stack>
      )}
      <Button kind="danger" icon="trash" label={t('Remove from group')} busy={busy} onPress={remove} />
    </Page>
  );
}
