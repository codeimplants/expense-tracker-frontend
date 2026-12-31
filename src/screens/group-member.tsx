import { ROLES, uuidv7, zUpiId, type Group, type Member, type Role } from '@app/contract';
import { ApiFailure, saveMember, setRole, useFriends, useGroup } from '@app/data';
import { formatFixed, parseFixed } from '@app/money';
import { Avatar, Banner, Button, Chips, Empty, Field, List, ListRow, Stack, Text, useOverlays } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { useState } from 'react';
import { useStale } from '@/components/conflict';
import { Gate, Page, useAction, useBack, useSaveCheck, useUnsavedGuard } from '@/components/page';
import { Section } from '@/components/rows-people';
import { activeMembers, orKept, ROLE_NAMES } from '@/components/words';
import { Face } from '@/components/face';
import { t } from '@/i18n';

export default function MemberPage() {
  const { id, memberId } = useLocalSearchParams<{ id: string; memberId: string }>();
  const group = useGroup(id);
  const back = `/group/${id}/settings`;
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
  const settle = async () => {
    const pick = await choose({ title: t('{name} still has a balance', { name: m.name }), body: t('Settle it first, then remove them.'), options: [{ key: 'settle', label: t('Settle up'), kind: 'primary' }, { key: 'no', label: t('Not now') }] });
    if (pick === 'settle') leave(() => router.push(`/group/${g.id}/settle`));
  };
  const remove = async () => {
    if (g.balances.some((b) => b.memberId === m.id)) return settle();
    if (!(await confirm({ title: t('Remove {name}?', { name: m.name }), body: t('Past expenses keep their name. New ones won’t include them.'), confirm: t('Remove'), danger: true }))) return;
    await run(async () => {
      try {
        await saveMember(g.id, m.id, { ...body(false), name: m.name, defaultWeight: m.defaultWeight, baseVersion: m.version });
      } catch (e) {
        if (e instanceof ApiFailure && e.code === 'has_debts') return void settle();
        throw e;
      }
      toast(orKept(t('{name} removed.', { name: m.name })));
      leave(goBack);
    });
  };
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
      <Button kind="danger" icon="trash" label={t('Remove from group')} busy={busy} onPress={() => void remove()} />
    </Page>
  );
}
