import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, PanResponder, Platform, View } from 'react-native';
import { Button, Text } from './basics';
import { Icon } from './icons';
import { useColors, useWide } from './theme';
import { fonts, radii } from './tokens';

const isWeb = Platform.OS === 'web';
const HEIGHT = 58;
const GAP = 5;
const KNOB = HEIGHT - GAP * 2;

/**
 * For the few things that should never happen by accident, such as recording a payment. It works when the knob is pulled
 * to the end. With a mouse, on wide screens, it is an ordinary button. Screen readers and the keyboard can press it.
 */
export function SwipeButton({ label, onDone, busy, disabled, danger }: { label: string; onDone: () => void; busy?: boolean; disabled?: boolean; danger?: boolean }) {
  const c = useColors();
  const wide = useWide();
  const [x] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  const [swiped, setSwiped] = useState(0);
  const end = Math.max(1, width - KNOB - GAP * 2);
  const off = !!busy || !!disabled;
  // The gesture is made once, so it reads what is true now from here.
  const now = useRef({ end, off, onDone });
  useEffect(() => { now.current = { end, off, onDone }; });
  const [{ pan, finish }] = useState(() => {
    const to = (toValue: number) => Animated.spring(x, { toValue, bounciness: toValue ? 0 : 6, useNativeDriver: !isWeb });
    const finish = () => {
      if (now.current.off) return;
      to(now.current.end).start();
      setSwiped((n) => n + 1);
      now.current.onDone();
    };
    let sideways = false;
    const pan = PanResponder.create({
      onStartShouldSetPanResponder: () => !now.current.off,
      onMoveShouldSetPanResponder: (_, g) => !now.current.off && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => { sideways = false; },
      onPanResponderMove: (_, g) => {
        if (Math.abs(g.dx) > 8) sideways = true;
        x.setValue(Math.min(now.current.end, Math.max(0, g.dx)));
      },
      // Until it moves sideways, the page may take over and scroll.
      onPanResponderTerminationRequest: () => !sideways,
      onPanResponderRelease: (_, g) => {
        if (g.dx > now.current.end * 0.8) return finish();
        // A tap shows which way to pull.
        if (!sideways) return Animated.sequence([Animated.timing(x, { toValue: 28, duration: 130, useNativeDriver: !isWeb }), to(0)]).start();
        to(0).start();
      },
      onPanResponderTerminate: () => to(0).start(),
    });
    return { pan, finish };
  });
  // Still here afterwards means it did not go through, or there is more to do. The knob goes back.
  useEffect(() => {
    if (!swiped || busy) return;
    const timer = setTimeout(() => Animated.spring(x, { toValue: 0, bounciness: 0, useNativeDriver: !isWeb }).start(), 350);
    return () => clearTimeout(timer);
  }, [swiped, busy, x]);
  if (wide) return <Button label={label} kind={danger ? 'danger' : 'primary'} busy={!!busy} disabled={!!disabled} onPress={onDone} />;
  const [track, words, knob, mark] = danger ? [c.negativeSoft, c.negative, c.negative, c.surface] : [c.brand, c.onBrand, c.onBrand, c.brand];
  const press = isWeb
    ? { tabIndex: 0, onKeyDown: (e: { key: string; preventDefault: () => void }) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); finish(); } }, onClick: (e: { detail: number }) => { if (e.detail === 0) finish(); } }
    : { accessible: true, focusable: true, accessibilityActions: [{ name: 'activate' }], onAccessibilityAction: finish, onAccessibilityTap: finish };
  return (
    <View
      {...pan.panHandlers} {...(press as object)} role="button" aria-label={label} aria-disabled={off} testID="swipe" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[{ height: HEIGHT, borderRadius: radii.pill, backgroundColor: track, justifyContent: 'center', overflow: 'hidden', opacity: disabled ? 0.45 : 1 }, isWeb ? ({ touchAction: 'pan-y', userSelect: 'none', cursor: 'grab' } as object) : null]}
    >
      <Animated.View style={{ paddingLeft: KNOB + GAP * 2, paddingRight: 18, opacity: x.interpolate({ inputRange: [0, end * 0.7], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
        <Text center numberOfLines={1} adjustsFontSizeToFit style={{ color: words, fontFamily: fonts.semibold }}>{label}</Text>
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: GAP, top: GAP, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: knob, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: x }] }}>
        {busy ? <ActivityIndicator size="small" color={mark} /> : <Icon name="next" size={24} color={mark} />}
      </Animated.View>
    </View>
  );
}
