import QRCode from 'qrcode';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** Always dark on white with a quiet border, because scanners need the contrast in dark mode too. */
export function Qr({ value, size = 220, label }: { value: string; size?: number; label: string }) {
  const { path, count } = useMemo(() => {
    const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' });
    let d = '';
    for (let y = 0; y < modules.size; y++) for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { path: d, count: modules.size + 8 };
  }, [value]);
  return (
    <View role="img" aria-label={label} style={{ backgroundColor: '#FFFFFF', borderRadius: 12, overflow: 'hidden', width: size, height: size, alignSelf: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${count} ${count}`}><Path d={path} fill="#111122" /></Svg>
    </View>
  );
}
