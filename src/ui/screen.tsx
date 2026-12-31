import type { ComponentRef, ReactNode, Ref } from 'react';
import { Platform, RefreshControl, ScrollView, View } from 'react-native';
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
}
/** Phones already slide from page to page. In a browser the content rises a little instead. */
const Rise = ({ children, still }: { children: ReactNode; still?: boolean | undefined }) => (Platform.OS === 'web' ? <Move from={{ opacity: 0, y: 8 }} ms={still ? 0 : 180} style={{ flex: 1 }}>{children}</Move> : <>{children}</>);
export function Screen({ title, kicker, onBack, actions, children, footer, notice, scroll = true, tab, refresh, width = 680, scrollRef, picture, head, fade = tab ? 230 : 150, closes, alone, still }: ScreenProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { bottom } = insets;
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
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Fade height={fade + insets.top} />
      {/* The footer stays outside, so the keyboard covers it instead of pushing it up. */}
      <KeyboardRoom style={{ flex: 1 }}>
      <View style={{ paddingTop: insets.top }}>{row}</View>
      <Rise still={still}>
      {scroll ? (
        <Pull refresh={refresh}><ScrollView {...(scrollRef ? { ref: scrollRef } : {})} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" refreshControl={refresh && Platform.OS !== 'web' ? <RefreshControl refreshing={refresh.busy} onRefresh={refresh.run} tintColor={c.accent} colors={[c.accent]} /> : undefined}>
          {body}
        </ScrollView></Pull>
      ) : body}
      </Rise>
      </KeyboardRoom>
      {footer ? <View style={[column, { paddingHorizontal: edge, paddingTop: space.s, paddingBottom: space.m + (tab ? under : bottom) }]}>{footer}</View> : null}
    </View>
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
