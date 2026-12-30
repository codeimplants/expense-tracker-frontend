import { useState, type ReactNode } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Divider, Empty, Input, ListRow, Text, Tick } from './basics';
import { Icon, type IconName } from './icons';
import { Sheet } from './overlays';
import { useColors } from './theme';
import { radii, space, TOUCH } from './tokens';
import { t } from '@/i18n';

export interface PickOption {
  key: string;
  label: string;
  detail?: string | undefined;
  left?: ReactNode;
  /** Shown as a heading above the first option of each section. */
  section?: string;
}
/** Chooses one thing from a list, with search when the list is long. */
export function PickSheet({ open, onClose, title, options, value, onPick, search = options.length > 9, footer }: {
  open: boolean; onClose: () => void; title: string; options: readonly PickOption[]; value?: string | null; onPick: (key: string) => void; search?: boolean; footer?: ReactNode;
}) {
  const c = useColors();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => `${o.label} ${o.detail ?? ''} ${o.section ?? ''}`.toLowerCase().includes(q)) : options;
  const close = () => { setQuery(''); onClose(); };
  return (
    <Sheet open={open} onClose={close} title={title} scroll={false} footer={footer}>
      {search ? <View style={{ paddingHorizontal: space.l, paddingBottom: space.s }}><Input value={query} onChangeText={setQuery} placeholder={t('Search')} aria-label={t('Search: {title}', { title })} autoCorrect={false} /></View> : null}
      <FlatList
        data={shown} keyExtractor={(o) => o.key} keyboardShouldPersistTaps="handled" style={{ flexShrink: 1, flexGrow: 0, marginHorizontal: space.l, marginBottom: space.s, borderRadius: radii.l, backgroundColor: c.surface, borderWidth: 1, borderColor: c.edge }} ItemSeparatorComponent={Divider}
        ListEmptyComponent={<Empty icon="search" title={t('Nothing found')} body={t('Try another word.')} />}
        renderItem={({ item, index }) => (
          <View>
            {item.section && item.section !== shown[index - 1]?.section ? <Text variant="label" tone="textMuted" style={{ paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.xs }}>{item.section}</Text> : null}
            <ListRow left={item.left} title={item.label} subtitle={item.detail} label={item.detail ? `${item.label}, ${item.detail}` : item.label} right={item.key === value ? <Tick checked /> : undefined} onPress={() => { onPick(item.key); close(); }} />
          </View>
        )}
      />
    </Sheet>
  );
}
/** A labelled button that shows the current choice and opens a list. */
export function SelectButton({ label, value, icon, onPress }: { label: string; value: string; icon?: IconName; onPress: () => void }) {
  const c = useColors();
  return (
    <View style={{ gap: 7 }}>
      <Text variant="label" aria-hidden style={{ fontFamily: 'Figtree_600SemiBold', paddingHorizontal: 4 }}>{label}</Text>
      <Pressable role="button" aria-label={`${label}: ${value}`} onPress={onPress} style={({ pressed }) => ({ minHeight: Math.max(54, TOUCH), borderWidth: 1.5, borderColor: c.edge, borderRadius: radii.m, backgroundColor: pressed ? c.accentSoft : c.surface, flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.l })}>
        {icon ? <Icon name={icon} size={18} color={c.textMuted} /> : null}
        <Text style={{ flex: 1 }} numberOfLines={1}>{value}</Text>
        <Icon name="down" size={18} color={c.textMuted} />
      </Pressable>
    </View>
  );
}
