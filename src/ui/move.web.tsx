import { useLayoutEffect, useRef } from 'react';
import { View } from 'react-native';
import type { MoveProps } from './move.types';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Comes in softly when it first appears. The browser moves it by itself, so a busy page does not make it stutter. */
export function Move({ on = true, from, ms = 200, children, ...rest }: MoveProps) {
  const box = useRef<View>(null);
  const was = useRef<boolean | null>(null);
  const start = useRef(from);
  useLayoutEffect(() => {
    const el = box.current as unknown as HTMLElement | null;
    if (!el?.animate || was.current === on) return;
    was.current = on;
    const { opacity, y, scale } = start.current;
    const move = [y === undefined ? '' : `translateY(${typeof y === 'number' ? `${y}px` : y})`, scale === undefined ? '' : `scale(${scale})`].filter(Boolean).join(' ');
    const away = { ...(opacity === undefined ? {} : { opacity }), ...(move ? { transform: move } : {}) };
    const here = { ...(opacity === undefined ? {} : { opacity: 1 }), ...(move ? { transform: 'none' } : {}) };
    // Opened again while it was leaving: the old movement would keep holding it away.
    el.getAnimations().forEach((a) => a.cancel());
    el.animate(on ? [away, here] : [here, away], { duration: calm.matches ? 0 : ms, easing: on ? 'cubic-bezier(0.22, 0.8, 0.3, 1)' : 'cubic-bezier(0.4, 0, 0.9, 0.6)', fill: on ? 'none' : 'forwards' });
  }, [on, ms]);
  return <View ref={box} {...rest}>{children}</View>;
}
