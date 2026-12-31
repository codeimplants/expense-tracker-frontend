import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Animated, Platform, RefreshControl, ScrollView, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, Row, Text } from './basics';
import { Fade } from './fade';
import { KeyboardRoom } from './keyboard';
import { Move } from './move';
import { Pull } from './pull';
import { useColors, useWide } from './theme';
import { PLUS, space } from './tokens';
import { t } from '@/i18n';

export interface ScreenProps {
  title?: string;
  /** Shown above the title, such as the group's name. */
  kicker?: string | undefined;
  onBack?: (() => void) | undefined;
  actions?: ReactNode;
  children: ReactNode;
  /** Stays at the bottom, above the keyboard. */
  footer?: ReactNode;
  notice?: ReactNode;
  scroll?: boolean;
  /** The screen sits above the phone's tab bar, which already leaves room at the bottom. */
  tab?: boolean;
  refresh?: { busy: boolean; run: () => void };
  /** The widest a page opened from a link gets. The app's own pages always fill the window. */
  width?: number;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  /** A small picture beside the title, such as the group's icon. */
  picture?: ReactNode;
  /** In place of the title. */
  head?: ReactNode;
  /** How far the soft colour at the top reaches. */
  fade?: number;
  /** A form that opens over the app closes with a cross instead of an arrow. */
  closes?: boolean;
  /** A page opened from a link, without the app's sidebar: centred, and no header bar on wide screens. */
  alone?: boolean;
  /** Without the small movement at the start, for a page that takes the place of a similar one. */
  still?: boolean;
  /** Stays under the title while the page scrolls, such as a search field or tabs. */
  pinned?: ReactNode;
  /** When this changes, the page goes back to its top: it shows something else now. */
  startOver?: string;
  /** Lies over the top of the part that scrolls. See `PinnedBar`. */
  over?: ReactNode;
  /** May be an `Animated.event`, so something can follow the scrolling without drawing the page again. */
  onScroll?: ScrollViewProps['onScroll'];
  onContentSizeChange?: () => void;
}
/** Where the scrolling part begins and how far the soft colour reaches, so a bar over the page can carry on the same colour. */
const Backdrop = createContext({ top: 0, fade: 0 });
/** Tabs that have reached the top of the page. What scrolls goes behind them, without an edge in the colour. `below`: how far under the title they are. */
export function PinnedBar({ children, below = 0, on, opacity }: { children: ReactNode; below?: number; /** Can be used now. */ on: boolean; opacity: Animated.AnimatedInterpolation<number> | number }) {
  const c = useColors();
  const wide = useWide();
  const { top, fade } = useContext(Backdrop);
  return (
    <Animated.View testID="pinned-bar" aria-hidden={!on} style={{ pointerEvents: on ? 'auto' : 'none', opacity, position: 'absolute', zIndex: 1, top: -below, left: 0, right: 0, overflow: 'hidden', backgroundColor: c.bg, paddingHorizontal: wide ? space.xxl : space.l, paddingTop: PIN_GAP + below, paddingBottom: space.s }}>
      <View style={{ position: 'absolute', top: -top, left: 0, right: 0, height: fade, pointerEvents: 'none' }}><Fade height={fade} /></View>
      {children}
    </Animated.View>
  );
}
export const PIN_GAP = 4;
/** Phones already slide from page to page. In a browser the content rises a little instead. */
const Rise = ({ children, still }: { children: ReactNode; still?: boolean | undefined }) => (Platform.OS === 'web' ? <Move from={{ opacity: 0, y: 8 }} ms={still ? 0 : 180} style={{ flex: 1 }}>{children}</Move> : <>{children}</>);
export function Screen({ title, kicker, onBack, actions, children, footer, notice, scroll = true, tab, refresh, width = 680, scrollRef, picture, head, fade = tab ? 230 : 150, closes, alone, still, pinned, startOver, over, onScroll, onContentSizeChange }: ScreenProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { bottom } = insets;
  const Scroller = (onScroll ? Animated.ScrollView : ScrollView) as typeof ScrollView;
  const [top, setTop] = useState(0);
  const own = useRef<ComponentRef<typeof ScrollView>>(null);
  const backdrop = useMemo(() => ({ top, fade: fade + insets.top }), [top, fade, insets.top]);
  useEffect(() => { if (startOver !== undefined) own.current?.scrollTo({ y: 0, animated: false }); }, [startOver]);
  const wide = useWide();
  const inside = wide && !alone;
  // The tab bar's round button and the gap around it lie over the end of the page.
  const under = tab && !wide ? PLUS.room : 0;
  const edge = inside ? space.xxl : space.l;
  const column = { width: '100%', alignSelf: 'center', ...(alone ? { maxWidth: width + edge * 2 } : null) } as const;
  const body = <View style={[column, { gap: 14, paddingHorizontal: edge, paddingTop: space.xs, paddingBottom: space.xl + (footer ? 0 : tab ? under : bottom) }, scroll ? null : { flex: 1, paddingBottom: 0 }]}>{notice}{children}</View>;
  const row = (
    <Row gap={space.s} style={[column, { minHeight: inside ? 92 : 64, paddingHorizontal: edge, paddingTop: inside ? space.l : space.s, paddingBottom: space.s }]}>
      {onBack && !(inside && tab) ? <IconButton name={closes ? 'close' : 'arrow-back'} label={closes ? t('Close') : t('Back')} onPress={onBack} /> : null}
      {picture}
      <View style={{ flex: 1, minWidth: 0, paddingLeft: onBack || picture ? space.xs : 2 }}>
        {head ?? (
          <>
            {kicker ? <Text variant="small" tone="textMuted" numberOfLines={1}>{kicker}</Text> : null}
            {title ? <Text variant={inside || (tab && !onBack) ? 'display' : 'title'} numberOfLines={1}>{title}</Text> : null}
          </>
        )}
      </View>
      {actions}
    </Row>
  );
  return (
    <Backdrop.Provider value={backdrop}>
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Fade height={fade + insets.top} />
      {/* The footer stays outside, so the keyboard covers it instead of pushing it up. */}
      <KeyboardRoom style={{ flex: 1 }}>
      <View onLayout={(e) => setTop(e.nativeEvent.layout.height)} style={{ paddingTop: insets.top, zIndex: 2, overflow: 'hidden', backgroundColor: c.bg }}>
        {/* Solid, in the same colour as behind it, so nothing that scrolls is ever seen beside the buttons. */}
        <Fade height={fade + insets.top} />
        {row}
      </View>
      <Rise still={still}>
      {pinned ? <View style={[column, { gap: 10, paddingHorizontal: edge, paddingTop: space.xs, paddingBottom: space.s }]}>{pinned}</View> : null}
      {scroll ? (
        <Pull refresh={refresh}><Scroller ref={scrollRef ?? own} {...(onScroll ? { onScroll, scrollEventThrottle: 16 } : {})} {...(onContentSizeChange ? { onContentSizeChange } : {})} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" refreshControl={refresh && Platform.OS !== 'web' ? <RefreshControl refreshing={refresh.busy} onRefresh={refresh.run} tintColor={c.accent} colors={[c.accent]} /> : undefined}>
          {body}
        </Scroller>{over}</Pull>
      ) : body}
      </Rise>
      </KeyboardRoom>
      {footer ? <View style={[column, { paddingHorizontal: edge, paddingTop: space.s, paddingBottom: space.m + (tab ? under : bottom) }]}>{footer}</View> : null}
    </View>
    </Backdrop.Provider>
  );
}
/** The column to the right of a page on wide screens. The soft colour at the top runs on through it. */
export function SideColumn({ children }: { children: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ width: 380 }}>
      <Fade height={230 + top} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 100 + top, paddingRight: 32, paddingBottom: 32, gap: 14 }}>{children}</ScrollView>
    </View>
  );
}
