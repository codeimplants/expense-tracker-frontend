import { APP_NAME } from '@app/contract';
import { Row, Text, useColors } from '@app/ui';
import Svg, { Path } from 'react-native-svg';

/** A bill in two halves. */
export function Mark({ size = 28 }: { size?: number }) {
  const c = useColors();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <Path d="M14.5 4a11 11 0 0 0 0 22z" fill={c.accent} />
      <Path d="M17.5 6a11 11 0 0 1 0 22z" fill={c.barDown} />
    </Svg>
  );
}
export const Logo = ({ size = 28, small }: { size?: number; small?: boolean }) => <Row gap={10}><Mark size={size} /><Text variant={small ? 'heading' : 'title'} role="none" numberOfLines={1}>{APP_NAME}</Text></Row>;
