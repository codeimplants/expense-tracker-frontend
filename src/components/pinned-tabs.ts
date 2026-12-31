import { PIN_GAP } from '@app/ui';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from 'react-native';
import { isWeb } from './device';
import type { ExpenseListRef } from './expense-list';

/**
 * Tabs that scroll with the top of the page, and stay once they reach the title. Each tab may have a scroll view of its
 * own, so after a change the new one is brought to the same place: the tabs do not move under the finger.
 */
export function usePinnedTabs(tab: string) {
  const [pinned, setPinned] = useState(false);
  const [at0, setAt] = useState(Infinity);
  const [scrolled] = useState(() => new Animated.Value(0));
  const page = useRef<ScrollView>(null);
  const list = useRef<ExpenseListRef>(null);
  const now = useRef({ y: 0, top: 0, tabs: Infinity, want: null as number | null, node: null as unknown, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  /** How far the page scrolls before the tabs touch the title. */
  const at = () => now.current.top + now.current.tabs - PIN_GAP;
  const check = useCallback(() => { if (now.current.want === null) setPinned(now.current.y > 0 && now.current.y >= at()); }, []);
  const settle = useCallback(() => {
    const { want } = now.current;
    if (want === null) return;
    const y = Math.min(want, at());
    page.current?.scrollTo({ y, animated: false });
    list.current?.getScrollResponder()?.scrollTo({ y, animated: false });
  }, []);
  useLayoutEffect(() => {
    const n = now.current;
    if (n.want === null) return;
    // A scroll view that was just made begins at its top, and says nothing about it.
    const node = page.current ?? list.current;
    if (node !== n.node) n.y = 0;
    settle();
    // The new tab may still be growing. After this the page belongs to the finger again.
    clearTimeout(n.timer);
    n.timer = setTimeout(() => { n.want = null; scrolled.setValue(n.y); check(); }, 300);
  }, [tab, settle, check, scrolled]);
  useLayoutEffect(() => { const n = now.current; return () => clearTimeout(n.timer); }, []);
  const placed = useCallback(() => { setAt(at()); settle(); check(); }, [settle, check]);
  // The phone itself shows the tabs, at the very moment they reach the title. Drawing the page again would be too late.
  const opacity = useMemo(() => (Number.isFinite(at0) ? scrolled.interpolate({ inputRange: [at0 - 0.5, at0], outputRange: [0, 1], extrapolate: 'clamp' }) : 0), [at0, scrolled]);
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrolled } } }], {
    useNativeDriver: !isWeb, listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => { now.current.y = e.nativeEvent.contentOffset.y; check(); },
  }), [scrolled, check]);
  return {
    pinned, opacity, onScroll, page, list, settle,
    /** Called just before the tab changes. */
    keep: useCallback(() => { now.current.want = now.current.y; now.current.node = page.current ?? list.current; }, []),
    onTop: useCallback((e: LayoutChangeEvent) => { now.current.top = e.nativeEvent.layout.y; placed(); }, [placed]),
    onTabs: useCallback((e: LayoutChangeEvent) => { now.current.tabs = e.nativeEvent.layout.y; placed(); }, [placed]),
  };
}
