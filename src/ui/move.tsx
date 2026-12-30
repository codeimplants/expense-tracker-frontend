import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, useWindowDimensions } from 'react-native';
import type { MoveProps } from './move.types';

/** People can ask their phone for less movement. Then everything is simply there. */
let calm = false;
void AccessibilityInfo.isReduceMotionEnabled().then((v) => { calm = v; }, () => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { calm = v; });

/** Comes in softly when it first appears. The phone's own drawing thread moves it, so a busy app does not make it stutter. */
export function Move({ on = true, from, ms = 200, style, children, ...rest }: MoveProps) {
  const { height } = useWindowDimensions();
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const run = Animated.timing(at, { toValue: on ? 1 : 0, duration: calm ? 0 : ms, easing: on ? Easing.out(Easing.cubic) : Easing.in(Easing.quad), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [at, on, ms]);
  const between = (start: number, end: number) => at.interpolate({ inputRange: [0, 1], outputRange: [start, end] });
  const { opacity, y, scale } = from;
  return (
    <Animated.View {...rest} style={[style, {
      ...(opacity === undefined ? {} : { opacity: between(opacity, 1) }),
      transform: [...(y === undefined ? [] : [{ translateY: between(y === '100%' ? height : y, 0) }]), ...(scale === undefined ? [] : [{ scale: between(scale, 1) }])],
    }]}>{children}</Animated.View>
  );
}
