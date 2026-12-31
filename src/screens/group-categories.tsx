import { GROUP_COLORS, uuidv7, type Group, type SaveCategory } from '@app/contract';
import { deleteCategory, saveCategory, useGroup } from '@app/data';
import { Button, Empty, Field, Icon, IconButton, IconTile, List, ListRow, Sheet, Stack, Text, useColors, useOverlays, type IconName } from '@app/ui';
import { useLocalSearchParams } from '@app/nav';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Gate, Page, useAction, useSaveCheck } from '@/components/page';
import { canWrite, orKept } from '@/components/words';
import { t } from '@/i18n';

const ICONS: [IconName, string][] = [
  ['tag', 'Label'], ['shopping-basket', 'Basket'], ['utensils', 'Food'], ['coffee', 'Coffee'], ['wine', 'Drinks'], ['house', 'House'], ['zap', 'Electricity'], ['wifi', 'Internet'], ['wrench', 'Tools'], ['car', 'Car'], ['fuel', 'Fuel'],
  ['plane', 'Plane'], ['bed-double', 'Bed'], ['map', 'Map'], ['party-popper', 'Party'], ['clapperboard', 'Film'], ['dumbbell', 'Sport'], ['gamepad-2', 'Game'], ['shopping-bag', 'Shopping'], ['heart-pulse', 'Health'], ['gift', 'Gift'],
  ['baby', 'Baby'], ['paw-print', 'Pet'], ['graduation-cap', 'School'], ['camera', 'Camera'], ['receipt', 'Receipt'],
];
const COLOURS = ['Indigo', 'Teal', 'Amber', 'Pink', 'Blue', 'Violet', 'Green', 'Red'];

export default function Categories() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  return <Page back={`/group/${id}/settings`} kicker={group.data?.name} title={t('Categories')}><Gate of={group}>{(g) => <Own g={g} />}</Gate></Page>;
}
function Own({ g }: { g: Group }) {
  const { confirm, toast } = useOverlays();
  const sure = useSaveCheck();
  const [busy, run] = useAction();
  const [draft, setDraft] = useState<(SaveCategory & { id: string; isNew: boolean }) | null>(null);
  const write = canWrite(g);
  const add = () => setDraft({ id: uuidv7(), isNew: true, name: '', icon: 'tag', color: GROUP_COLORS[g.categories.length % GROUP_COLORS.length]! });
  const remove = async (c: { id: string; name: string }) => {
    if (await confirm({ title: t('Delete “{name}”?', { name: c.name }), body: t('Expenses in it are kept, and move to “Something else”.'), confirm: t('Delete'), danger: true })) await run(async () => { await deleteCategory(g.id, c.id); toast(orKept(t('Deleted.'))); });
  };
  const save = async (d: SaveCategory & { id: string; isNew: boolean }) => {
    if (!d.isNew && !(await sure(t('Expenses in it show the new name and picture.')))) return;
    await run(async () => { await saveCategory(g.id, d.id, { name: d.name.trim(), icon: d.icon, color: d.color }); setDraft(null); toast(orKept(t('Saved.'))); });
  };
  return (
    <Stack>
      <Text tone="textMuted">{t('These appear above the usual categories when someone adds an expense in this group.')}</Text>
      {g.categories.length ? (
        <List>{g.categories.map((c) => <ListRow key={c.id} left={<IconTile icon={c.icon} color={c.color} />} title={c.name} {...(write ? { onPress: () => setDraft({ id: c.id, isNew: false, name: c.name, icon: c.icon, color: c.color }), right: <IconButton name="trash" label={t('Delete {name}', { name: c.name })} disabled={busy} onPress={() => void remove(c)} /> } : {})} />)}</List>
      ) : <Empty icon="tag" title={t('No categories of your own')} body={t('Add one for something you often pay for, such as a boat or a school trip.')} />}
      {write ? <Button icon="plus" label={t('Add a category')} onPress={add} /> : null}
      <Editor draft={draft} set={setDraft} busy={busy} save={(d) => void save(d)} />
    </Stack>
  );
}
type Draft = SaveCategory & { id: string; isNew: boolean };
function Editor({ draft: d, set, save, busy }: { draft: Draft | null; set: (d: Draft | null) => void; save: (d: Draft) => void; busy: boolean }) {
  const c = useColors();
  const [tried, setTried] = useState(false);
  const id = d?.id;
  useEffect(() => { if (id) setTried(false); }, [id]);
  const pick = (on: boolean) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 2, borderColor: on ? c.text : 'transparent' }) as const;
  return (
    <Sheet open={!!d} onClose={() => set(null)} title={d?.isNew ? t('New category') : t('Edit category')} footer={<Button label={t('Save')} busy={busy} onPress={() => { setTried(true); if (d?.name.trim()) save(d); }} />}>
      {d ? (
        <>
          <Field label={t('Name')} value={d.name} onChangeText={(name) => set({ ...d, name })} maxLength={40} error={tried && !d.name.trim() ? t('Enter a name.') : null} />
          <Text variant="label">{t('Icon')}</Text>
          <View role="radiogroup" aria-label={t('Icon')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
            {ICONS.map(([icon, label]) => <Pressable key={icon} role="radio" aria-checked={icon === d.icon} aria-label={t(label)} onPress={() => set({ ...d, icon })} style={pick(icon === d.icon)}><Icon name={icon} /></Pressable>)}
          </View>
          <Text variant="label">{t('Colour')}</Text>
          <View role="radiogroup" aria-label={t('Colour')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
            {GROUP_COLORS.map((color, i) => <Pressable key={color} role="radio" aria-checked={color === d.color} aria-label={t(COLOURS[i]!)} onPress={() => set({ ...d, color })} style={pick(color === d.color)}><View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>{color === d.color ? <Icon name="check" size={17} color="#FFFFFF" /> : null}</View></Pressable>)}
          </View>
        </>
      ) : null}
    </Sheet>
  );
}
