import { GROUP_COLORS, GROUP_TYPES, uuidv7, type Group, type GroupType, type SaveGroup } from '@app/contract';
import { groupInput, removeGroupPhoto, saveGroup, setGroupPhoto, useFriends, useSession, type PickedImage } from '@app/data';
import { CURRENCIES } from '@app/money';
import { Avatar, Button, Chip, Field, Icon, IconButton, Input, List, ListRow, Row, SelectButton, Text, useColors, useOverlays } from '@app/ui';
import { useRouter } from '@app/nav';
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { useStale } from './conflict';
import { Page, useAction, useBack, useSaveCheck, useUnsavedGuard } from './page';
import { GroupPicture } from './group-picture';
import { CurrencySheet } from './pickers';
import { usePhoto } from './receipts';
import { groupIcon } from './sidebar';
import { orKept } from './words';
import { currencyName, t } from '@/i18n';

const TYPES: Record<GroupType, string> = { home: 'Home', trip: 'Trip', couple: 'Couple', event: 'Event', other: 'Other' };
const COLOUR_NAMES = ['Indigo', 'Teal', 'Amber', 'Pink', 'Blue', 'Violet', 'Green', 'Red'];
type Draft = NonNullable<SaveGroup['members']>[number];

export function GroupForm({ group, back, kind }: { group?: Group; back: string; /** Chosen before the form opened. */ kind?: GroupType | undefined }) {
  const c = useColors();
  const router = useRouter();
  const goBack = useBack(back);
  const sure = useSaveCheck();
  const { toast } = useOverlays();
  const { profile } = useSession();
  const friends = useFriends().data?.filter((p) => p.friend || p.userId) ?? [];
  const saveOver = useStale();
  const [busy, run] = useAction();
  const [ids] = useState(() => ({ group: group?.id ?? uuidv7(), me: uuidv7() }));
  const [start] = useState(() => ({ name: group?.name ?? '', type: group?.type ?? kind ?? ('trip' as GroupType), currency: group?.currency ?? profile?.defaultCurrency ?? 'INR', color: (group?.color ?? GROUP_COLORS[0]) as SaveGroup['color'], people: [] as Draft[] }));
  const [form, setForm] = useState(start);
  const [person, setPerson] = useState('');
  const [picking, setPicking] = useState(false);
  const [tried, setTried] = useState(false);
  /** Undefined: not changed. Null: taken away. */
  const [photo, setPhoto] = useState<PickedImage | null>();
  const choosePhoto = usePhoto(t('Group photo'), 1000);
  const edited = JSON.stringify(form) !== JSON.stringify(start) || person.trim() !== '';
  const dirty = edited || photo !== undefined;
  const leave = useUnsavedGuard(dirty);
  const addName = (people = form.people): Draft[] => {
    const name = person.trim();
    return name ? [...people, { id: uuidv7(), name, friendId: null }] : people;
  };
  const save = async () => {
    setTried(true);
    if (!form.name.trim()) return;
    if (group && !(await sure(t('Everyone in the group sees the change.')))) return;
    void run(async () => {
      const { people: _p, ...fields } = form;
      const members = addName();
      if (!group || edited) await saveOver('this group', group?.version ?? null, (baseVersion) => saveGroup(ids.group, group ? groupInput(group, { ...fields, name: form.name.trim(), baseVersion }) : { ...fields, name: form.name.trim(), simplifyDebts: false, archived: false, defaultSplit: null, baseVersion: null, myMemberId: ids.me, members }));
      const to = { id: ids.group, name: form.name.trim() };
      if (photo) await setGroupPhoto(to, photo);
      else if (photo === null && group?.photoId) await removeGroupPhoto(to, group.photoId);
      toast(orKept(group ? t('Saved.') : t('{x} is ready.', { x: form.name.trim() })));
      leave(group ? goBack : () => router.replace(`/group/${ids.group}`));
    });
  };
  const pick = () => void run(async () => { const p = await choosePhoto(); if (p) setPhoto(p); });
  const has = photo !== undefined ? photo !== null : !!group?.photoId;
  const cur = CURRENCIES.find((x) => x.code === form.currency)!;
  return (
    <Page back={back} closes title={group ? t('Edit group') : t('New group')} footer={<Button label={group ? t('Save') : t('Create group')} busy={busy} onPress={save} />}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Pressable role="button" aria-label={has ? t('Change photo') : t('Add a photo')} onPress={pick}>
          {photo ? <Image testID="group-photo" source={{ uri: photo.uri }} resizeMode="cover" style={{ width: 88, height: 88, borderRadius: 28 }} /> : <GroupPicture g={{ type: form.type, color: form.color, hidden: false, photoId: photo === null ? null : group?.photoId ?? null }} size={88} />}
          <View aria-hidden style={{ position: 'absolute', right: -6, bottom: -6, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.brand, borderWidth: 3, borderColor: c.bg }}><Icon name="camera" size={16} color={c.onBrand} /></View>
        </Pressable>
        <Row gap={4}><Button kind="plain" small label={has ? t('Change photo') : t('Add a photo')} onPress={pick} />{has ? <Button kind="plain" small label={t('Remove photo')} onPress={() => setPhoto(group?.photoId ? null : undefined)} /> : null}</Row>
      </View>
      {/* Runs to the edges of the screen, so a tile that is cut off shows there is more to see. */}
      <ScrollView horizontal role="radiogroup" aria-label={t('What kind of group is it?')} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -16, flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
        {GROUP_TYPES.map((k) => {
          const on = k === form.type;
          return (
            <Pressable key={k} role="radio" aria-checked={on} aria-label={t(TYPES[k])} onPress={() => setForm({ ...form, type: k })} style={({ pressed }) => ({ width: 96, minHeight: 86, paddingHorizontal: 6, borderRadius: 20, gap: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accentSoft : c.surface, borderWidth: on ? 2 : 1, borderColor: on ? c.accent : c.edge, opacity: pressed ? 0.7 : 1 })}>
              <Icon name={groupIcon[k]} color={on ? c.accent : c.text} /><Text variant="small" tone={on ? 'accent' : 'text'} numberOfLines={1} style={{ fontFamily: 'Figtree_600SemiBold' }}>{t(TYPES[k])}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Field label={t('Group name')} value={form.name} onChangeText={(name) => setForm({ ...form, name })} placeholder={t('Goa trip, Flat 402…')} maxLength={80} error={tried && !form.name.trim() ? t('Enter a name.') : null} />
      {group ? null : <SelectButton label={t('Main currency')} value={`${currencyName(cur)} (${cur.symbol})`} onPress={() => setPicking(true)} />}
      <View style={{ gap: 8 }}>
        <Text variant="heading">{t('Colour')}</Text>
        <View role="radiogroup" aria-label={t('Colour')} style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
          {GROUP_COLORS.map((color, i) => (
            <Pressable key={color} role="radio" aria-checked={color === form.color} aria-label={t(COLOUR_NAMES[i]!)} onPress={() => setForm({ ...form, color })} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderWidth: color === form.color ? 2 : 0, borderColor: c.text }}>{color === form.color ? <Icon name="check" size={18} color="#FFFFFF" /> : null}</View>
            </Pressable>
          ))}
        </View>
      </View>
      {group ? null : (
        <>
          <View style={{ gap: 8 }}>
            <Text variant="heading">{t('Who is in it?')}</Text>
            <Row gap={8}><Input aria-label={t('Name of a person')} placeholder={t('Type a name')} value={person} onChangeText={setPerson} autoCapitalize="words" submitBehavior="submit" onSubmitEditing={() => { setForm({ ...form, people: addName() }); setPerson(''); }} style={{ flex: 1 }} /><Button kind="secondary" label={t('Add')} disabled={!person.trim()} onPress={() => { setForm({ ...form, people: addName() }); setPerson(''); }} /></Row>
            {friends.length ? <Row wrap gap={8}>{friends.slice(0, 24).map((p) => {
              const source = p.places.find((x) => x.member.userId)?.member.id ?? null;
              const on = form.people.find((d) => (p.friend ? d.friendId === p.friend.id : d.sourceMemberId === source));
              return <Chip key={p.key} label={p.name} selected={!!on} onPress={() => setForm({ ...form, people: on ? form.people.filter((d) => d !== on) : [...form.people, { id: uuidv7(), name: p.name, friendId: p.friend?.id ?? null, sourceMemberId: p.friend ? null : source }] })} />;
            })}</Row> : null}
          </View>
          <List>{[<ListRow key="me" left={<Avatar name={profile?.name ?? ''} id={`u_${profile?.userId}`} size={36} />} title={t('{x} (you)', { x: profile?.name ?? '' })} />, ...form.people.map((d) => <ListRow key={d.id} left={<Avatar name={d.name} id={d.id} size={36} />} title={d.name} right={<IconButton name="close" label={t('Remove {name}', { name: d.name })} onPress={() => setForm({ ...form, people: form.people.filter((x) => x.id !== d.id) })} />} />)]}</List>
          <Text variant="small" tone="textMuted">{t('People you add by name don’t need an account. You can send them an invite link afterwards.')}</Text>
        </>
      )}
      <CurrencySheet open={picking} onClose={() => setPicking(false)} value={form.currency} first={[profile?.defaultCurrency ?? 'INR']} onPick={(currency) => setForm({ ...form, currency })} />
    </Page>
  );
}
