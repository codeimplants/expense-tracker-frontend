import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useColors } from './theme';

const AT = [0, 0.45, 0.8, 1] as const;
/** The soft colour behind the top of a page. It ends in the page's own background, so there is no edge. */
export function Fade({ height }: { height: number | `${number}%` }) {
  const c = useColors();
  const id = `fade${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View aria-hidden style={{ position: 'absolute', top: 0, left: 0, right: 0, height, pointerEvents: 'none' }}>
      <Svg width="100%" height="100%">
        <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">{c.fade.map((color, i) => <Stop key={i} offset={AT[i]!} stopColor={color} />)}</LinearGradient></Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
