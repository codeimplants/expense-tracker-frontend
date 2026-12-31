import { LIMITS, SPLIT_NAMES, type Group } from '@app/contract';
import { cloneGroup, deleteGroup, groupInput, leaveGroup, makePublicLink, messageOf, myBalances, restoreGroup, savedPublicLink, saveGroup, setReminders, stopPublicLink, useGroup, useRecurring } from '@app/data';
import { Button, Icon, IconTile, List, ListRow, Stack, Switch, useColors, useOverlays } from '@app/ui';
import { useLocalSearchParams, useRouter } from '@app/nav';
import { useArchive } from '@/components/archive';
import { useExport } from '@/components/export';
import { settingRow } from '@/components/settings-sheet';
import { groupIcon } from '@/components/sidebar';
import { useStale } from '@/components/conflict';
import { Gate, Page, useAction, useFresh, useSaveCheck } from '@/components/page';
import { Section } from '@/components/rows-people';
import { share } from '@/components/device';
import { activeMembers, canWrite, mySentence, nameIn, orKept, plural } from '@/components/words';
import { View } from 'react-native';
import { t } from '@/i18n';

export default function GroupSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  const fresh = useFresh(group);
  return <Page back={`/group/${id}`} title={t('Group settings')}><Gate of={group}>{(g) => <Settings g={g} fresh={fresh} />}</Gate></Page>;
}
function Settings({ g, fresh }: { g: Group; fresh: boolean }) {
  const c = useColors();
  const router = useRouter();
  const { choose, confirm, toast } = useOverlays();
  const rules = useRecurring(g.id).data;
  const saveOver = useStale();
  const sure = useSaveCheck();
  const [busy, run] = useAction();
  const write = canWrite(g);
  const archive = useArchive(g);
  const change = (patch: Parameters<typeof groupInput>[1], text: string) => void run(async () => {
    if ((await saveOver('this group', g.version, (baseVersion) => saveGroup(g.id, groupInput(g, { ...patch, baseVersion: baseVersion! })))) === 'saved') toast(orKept(t(text)));
  });
  const ask = async (title: string, body: string, yes: string, work: () => void) => { if (await sure(body, title, yes)) work(); };
  const leave = async () => {
    const mine = myBalances(g);
    if (mine.length) {
      const pick = await choose({ title: t('Settle up before you leave'), body: t('{x}. Once that’s settled you can leave.', { x: mySentence(mine) }), options: [{ key: 'settle', label: t('Settle up'), kind: 'primary' }, { key: 'stay', label: t('Stay in the group') }] });
      if (pick === 'settle') router.push(`/group/${g.id}/settle`);
      return;
    }
    const words = { title: t('Leave {name}?', { name: g.name }), body: t('You won’t see it any more. Past expenses keep your name. Someone in the group can invite you back.'), confirm: t('Leave group') };
    if (!(await confirm({ ...words, danger: true }))) return;
    await run(async () => { await leaveGroup(g.id); router.dismissTo('/'); toast(orKept(t('You left {name}.', { name: g.name }))); });
  };
  const me = g.members.find((m) => m.id === g.myMemberId);
  const [saving, save] = useExport({ groupId: g.id });
  const publicLink = async () => {
    const send = async (url: string) => { if ((await share(url)) === 'copied') toast(t('Link copied.')); };
    if (!g.publicLink) {
      if (await confirm({ title: t('Make a public link?'), body: t('Anyone who has the link can read every expense, balance and name in this group, without signing in. They can’t change anything. You can turn it off at any time.'), confirm: t('Make the link') })) await run(async () => send(await makePublicLink(g.id)));
      return;
    }
    const saved = await savedPublicLink(g.id);
    const pick = await choose({ title: t('Public link'), body: saved ? t('Anyone with the link can read this group.') : t('Anyone with the link can read this group. The link itself is only kept on the device that made it. A new link replaces the old one.'), options: [saved ? { key: 'share', label: t('Share the link'), kind: 'primary' } : { key: 'new', label: t('Make a new link'), kind: 'primary' }, { key: 'stop', label: t('Turn it off'), kind: 'danger' }] });
    if (pick === 'share' && saved) await send(saved);
    if (pick === 'new') await run(async () => send(await makePublicLink(g.id)));
    if (pick === 'stop') await run(async () => { await stopPublicLink(g.id); toast(t('The public link no longer works.')); });
  };
  const copyGroup = async () => {
    if (await confirm({ title: t('Make a copy of {name}?', { name: g.name }), body: t('The new group has the same people, settings and categories, and no expenses.'), confirm: t('Make a copy') })) await run(async () => { const made = await cloneGroup(g.id, t('{name} (copy)', { name: g.name.slice(0, 60) })); router.push(`/group/${made.id}`); toast(t('{name} is ready.', { name: made.name })); });
  };
  const remove = async () => {
    if (!(await confirm({ title: t('Delete {name}?', { name: g.name }), body: t('It disappears for everyone in it{x}. An admin can bring it back from “deleted groups” for {days} days.', { days: LIMITS.restoreDays, x: g.balances.length ? t(', and its unpaid balances no longer count') : '' }), confirm: t('Delete group'), danger: true, swipe: true }))) return;
    await run(async () => {
      await deleteGroup(g.id);
      router.dismissTo('/');
      toast({ text: orKept(t('{name} deleted.', { name: g.name })), icon: 'trash', action: { label: t('Undo'), onPress: () => void restoreGroup(g.id, g.name).then(() => toast(orKept(t('{name} is back.', { name: g.name }))), (e: unknown) => toast({ text: messageOf(e), icon: 'alert' })) } });
    });
  };
  const go = (to: string) => () => router.push(`/group/${g.id}/${to}`);
  const split = g.defaultSplit;
  const splitWords = split ? t('New expenses start split {x} between {x2}.', { x: t(SPLIT_NAMES[split.splitType]), x2: split.people.map((p) => nameIn(g, p.memberId)).join(', ') }) : t('New expenses start split equally between everyone.');
  const usualSplit = async () => {
    if (!split) return void (await choose({ title: t('Usual split'), body: t('{splitWords} To change this, add an expense, choose how to split it, and turn on “Use this split next time”.', { splitWords }), options: [{ key: 'ok', label: t('OK'), kind: 'primary' }] }));
    if ((await choose({ title: t('Usual split'), body: splitWords, options: [{ key: 'equal', label: t('Go back to an equal split'), kind: 'primary' }, { key: 'keep', label: t('Keep it') }] })) === 'equal') change({ defaultSplit: null }, 'New expenses start with an equal split.');
  };
  const row = (label: string, help: string, value: boolean, onChange: (v: boolean) => void) => <View key={label} style={{ paddingHorizontal: 16, paddingVertical: 11 }}><Switch label={label} help={help} value={value} disabled={busy} onChange={onChange} /></View>;
  return (
    <Stack gap={14}>
      <List>{[<ListRow key="group" left={<IconTile icon={groupIcon[g.type]} color={g.color} size={48} />} title={g.name} subtitle={`${t({ trip: 'Trip', home: 'Home', couple: 'Couple', event: 'Event', other: 'Other' }[g.type])} · ${g.currency}`} {...(write ? { right: <Icon name="edit" size={20} color={c.textMuted} />, label: t('Edit {name}', { name: g.name }), onPress: go('edit') } : {})} />]}</List>
      <List>{[settingRow('people-two', t('Members'), plural(activeMembers(g).length, 'person', 'people'), go('members'))]}</List>
      {write ? (
        <>
          <Section title={t('How it works')} />
          <List>
            {g.hidden ? null : row(t('Fewer payments'), t('Combine debts so people pay less often. Nobody’s total changes.'), g.simplifyDebts, (on) => void ask(on ? t('Combine debts?') : t('Stop combining debts?'), t('Who pays whom changes for everyone in the group. Nobody’s total changes.'), on ? t('Combine them') : t('Stop combining'), () => change({ simplifyDebts: on }, on ? 'Debts are now combined.' : 'Debts now follow each expense.')))}
            {settingRow('divide', t('Usual split'), split ? t('{x}, set by you', { x: t(SPLIT_NAMES[split.splitType]) }) : t('Equally between everyone'), () => void usualSplit())}
            {settingRow('coins', t('Convert currency'), t('Balances are kept in {currency} and any other currency used', { currency: g.currency }), go('convert'))}
            {settingRow('chart', t('Exchange rates'), t('Change the rate of many expenses at once'), go('rates'))}
            {settingRow('tag', t('Categories'), g.categories.length ? t('{count} of your own', { count: plural(g.categories.length, 'category', 'categories') }) : t('Add your own'), go('categories'))}
            {settingRow('repeat', t('Repeating expenses'), rules ? (rules.length ? plural(rules.length, 'expense') : t('None yet')) : t('Rent, subscriptions and other regular costs'), go('recurring'))}
          </List>
        </>
      ) : null}
      {me ? <List>{[row(t('Reminders'), t('Others in this group can send you a reminder about what you owe.'), me.remindersEnabled, (on) => void ask(on ? t('Turn reminders on?') : t('Turn reminders off?'), on ? t('Others in this group can remind you about what you owe.') : t('Others in this group can’t remind you any more.'), on ? t('Turn on') : t('Turn off'), () => void run(async () => { await setReminders(g.id, on); toast(orKept(on ? t('You can be reminded in this group.') : t('You won’t get reminders from this group.'))); })))]}</List> : null}
      <Section title={t('More')} />
      <List>
        {settingRow('download', t('Export'), saving ? t('Making the file…') : t('Excel or CSV file with every expense and share'), save)}
        {write ? settingRow('upload', t('Bring in old expenses'), t('Read a file that Splitwise exported'), go('import')) : null}
        {g.myRole === 'owner' ? settingRow('globe', t('Public link'), g.publicLink ? t('On. Anyone with the link can read this group') : t('Off. Lets people read this group without an account'), () => void publicLink()) : null}
        {settingRow('copy', t('Copy this group'), t('Same people, no expenses'), () => void copyGroup())}
        {write ? settingRow('archive', g.archivedAt ? t('Take out of the archive') : t('Archive'), g.archivedAt ? t('Show it with your other groups again') : t('Hide it for everyone, keep everything'), archive) : null}
        {settingRow('sign-out', t('Leave group'), myBalances(g).length ? t('Settle up first') : '', () => { if (!busy && fresh) void leave(); })}
      </List>
      {g.myRole === 'owner' ? <Button kind="danger" icon="trash" label={t('Delete group')} busy={busy} onPress={() => void remove()} /> : null}
    </Stack>
  );
}
