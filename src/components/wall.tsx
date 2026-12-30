import { Avatar, Fade, Icon, KeyboardRoom, radii, Row, Text, useColors, useTyping, useWide, type IconName } from '@app/ui';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { t } from '@/i18n';
import { LanguageButton } from './language';
import { Logo } from './logo';

const PEOPLE = [['N', 'n', 0.02, 0.12], ['K', 'k', 0.76, 0.16], ['P', 'p', 0.05, 0.64], ['M', 'm', 0.72, 0.68]] as const;
/** The two halves of the logo, with people around them, or with one icon between them. */
export function Halves({ size, icon, missing }: { size: number; icon?: IconName; /** The second half is only an outline, for something that isn't there. */ missing?: boolean }) {
  const c = useColors();
  const dot = size * 0.24;
  return (
    <View aria-hidden style={{ width: size * 1.3, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Path d="M46 6a42 42 0 0 0 0 84z" fill={c.accent} />
        {missing ? <Path d="M55 12a41 41 0 0 1 0 82z" fill="none" stroke={c.outline} strokeWidth={2} strokeDasharray="6 4" /> : <Path d="M55 12a42 42 0 0 1 0 84z" fill={c.barDown} />}
      </Svg>
      {icon ? <View style={{ position: 'absolute', width: size * 0.42, height: size * 0.42, borderRadius: size, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={size * 0.2} color={c.accent} /></View>
        : PEOPLE.map(([name, id, left, top]) => <View key={id} style={{ position: 'absolute', left: size * 1.3 * left, top: size * top, borderRadius: size, borderWidth: 3, borderColor: c.surface }}><Avatar name={name} id={id} size={dot} /></View>)}
    </View>
  );
}
/** Soft colour above, a sheet with the form below. On wide screens the two stand side by side. */
export function Wall({ title, body, icon, missing, picture, onBack, languages = true, center, children }: { /** For a page that only tells something. */ center?: boolean;  title: string; body?: ReactNode; icon?: IconName; missing?: boolean; picture?: ReactNode; onBack?: (() => void) | undefined; languages?: boolean; children: ReactNode }) {
  const c = useColors();
  const wide = useWide();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const typing = useTyping();
  // The page keeps its height while the keyboard is open and scrolls instead, so nothing on it moves closer together.
  const [full, setFull] = useState(0);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const at = useRef({ y: 0, content: 0 });
  /** Brings the buttons below a field into view too, as far as the field and its label stay visible. */
  const showForm = (top: number, visible: number) => TextInput.State.currentlyFocusedInput()?.measureInWindow((_x, y) => {
    const end = at.current.content - insets.bottom - visible;
    const field = at.current.y + y - top - 40;
    if (Math.min(end, field) > at.current.y) page.current?.scrollTo({ y: Math.min(end, field), animated: true });
  });
  const size = wide ? 230 : Math.max(96, Math.min(176, height * 0.19));
  const art = picture ?? <Halves size={size} {...(icon ? { icon } : {})} {...(missing ? { missing } : {})} />;
  const top = (
    <Row style={{ minHeight: 64, paddingHorizontal: 16 }} gap={12}>
      {onBack ? <Pressable role="button" aria-label={t('Back')} onPress={onBack} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface }}><Icon name="arrow-back" /></Pressable> : null}
      <View style={{ flex: 1 }}><Logo /></View>{languages ? <LanguageButton /> : null}
    </Row>
  );
  const middle = !!center && !wide;
  const words = <View style={{ gap: 4 }}><Text variant="display" center={middle}>{title}</Text>{typeof body === 'string' ? <Text center={middle}>{body}</Text> : body}</View>;
  return (
    <KeyboardRoom style={{ flex: 1, backgroundColor: c.bg }}>
      <Fade height="100%" />
      <View style={{ paddingTop: insets.top, paddingHorizontal: wide ? 32 : 0, paddingVertical: wide ? 20 : 0 }}>{top}</View>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, ...(typing ? { minHeight: full } : null) }} ref={page} scrollEventThrottle={32} onScroll={(e) => { at.current.y = e.nativeEvent.contentOffset.y; }} onContentSizeChange={(_w, h) => { at.current.content = h; }}
        onLayout={(e) => { const { y, height: visible } = e.nativeEvent.layout; if (typing) showForm(y, visible); else setFull(visible); }}>
        {wide ? (
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 120, padding: 32, paddingBottom: 96 }}>
            <View style={{ width: 380, gap: 40 }}><View style={{ marginLeft: -30 }}>{art}</View>{words}</View>
            <View style={{ width: 440, backgroundColor: c.bg, borderRadius: radii.xl, padding: 28, gap: 14 }}>{children}</View>
          </View>
        ) : (
          <>
            <View style={{ flexGrow: 1, minHeight: size + 24, alignItems: 'center', justifyContent: 'center' }}>{art}</View>
            <View style={{ paddingHorizontal: 22, paddingTop: 12, paddingBottom: 20 }}>{words}</View>
            <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 20, paddingTop: 24, paddingBottom: insets.bottom + 20 }}><View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', gap: 14 }}>{children}</View></View>
          </>
        )}
      </ScrollView>
    </KeyboardRoom>
  );
}
