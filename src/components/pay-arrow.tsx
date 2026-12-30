import type { Group } from '@app/contract';
import { Icon, tabular, Text, useColors } from '@app/ui';
import { View } from 'react-native';
import { t } from '@/i18n';
import { Face } from './face';
import { cap, nameIn } from './words';

/** Payer on the left, receiver on the right, and the amount on the arrow between them. */
export function PayArrow({ g, from, to, size = 40, word, amount }: { g: Group; from: string; to: string; size?: number; word: string; amount?: string }) {
  const c = useColors();
  const who = (id: string) => <View style={{ width: Math.max(82, size + 16), alignItems: 'center', gap: 4 }}><Face g={g} id={id} size={size} /><Text variant="small" numberOfLines={1} style={{ fontFamily: 'Figtree_600SemiBold' }}>{cap(nameIn(g, id, t('You')))}</Text></View>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {who(from)}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text variant="small" tone="textMuted">{word}</Text>
        {amount ? <Text variant="title" role="none" style={[tabular, { lineHeight: 21.5 }]} numberOfLines={1} adjustsFontSizeToFit>{amount}</Text> : null}
        <View aria-hidden style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', height: 14 }}><View style={{ flex: 1, height: 2, backgroundColor: c.accent, marginRight: -9 }} /><Icon name="next" size={16} color={c.accent} /></View>
      </View>
      {who(to)}
    </View>
  );
}
