import { APP_NAME } from '@app/contract';
import { Avatar, Fade, Icon, Text, useColors } from '@app/ui';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@/i18n';
import { needsName } from './ask-name';
import { Logo, Mark } from './logo';

const RING = 132;
const native = Platform.OS !== 'web';
/** A ring that spreads out from the button, to show where to press. It stays still for people who asked for less movement. */
function Pulse({ delay }: { delay: number }) {
  const c = useColors();
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let run: Animated.CompositeAnimation | null = null;
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((calm) => {
      if (calm || gone) return;
      run = Animated.sequence([Animated.delay(delay), Animated.loop(Animated.timing(at, { toValue: 1, duration: 2400, easing: Easing.out(Easing.quad), useNativeDriver: native }))]);
      run.start();
    });
    return () => { gone = true; run?.stop(); };
  }, [at, delay]);
  return <Animated.View style={{ position: 'absolute', width: RING, height: RING, borderRadius: RING / 2, borderWidth: 2, borderColor: c.accent, pointerEvents: 'none', opacity: at.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 0.45, 0] }), transform: [{ scale: at.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }] }} />;
}
export type LockState = 'ready' | 'asking' | 'failed';
/** Covers the whole app. `curtain` only hides it from the list of open apps, so it says nothing about whose it is. */
export function LockScreen({ curtain, name, id, state, onUnlock, onLeave }: { curtain: boolean; name: string; id: string; state: LockState; onUnlock: () => void; onLeave: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const failed = state === 'failed';
  const first = needsName(name) ? '' : name.trim().split(/\s+/)[0] ?? '';
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg }}>
      <Fade height="100%" />
      {curtain ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Mark size={72} /></View> : (
        <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'space-between', gap: 24, paddingHorizontal: 24, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 16 }}>
          <Logo small />
          <View style={{ alignItems: 'center', gap: 8, maxWidth: 420 }}>
            {first ? <View style={{ borderRadius: 48, borderWidth: 4, borderColor: c.surface, marginBottom: 8 }}><Avatar name={name} id={id} size={80} /></View> : null}
            <Text variant="display" center>{first ? t('Welcome back, {name}', { name: first }) : t('Welcome back')}</Text>
            <Text center>{t('{app} is locked', { app: APP_NAME })}</Text>
          </View>
          <View style={{ alignItems: 'center', gap: 28 }}>
            <View style={{ width: RING * 1.6, height: RING * 1.6, alignItems: 'center', justifyContent: 'center' }}>
              {failed ? null : <><Pulse delay={0} /><Pulse delay={1200} /></>}
              <Pressable
                role="button" aria-label={t('Unlock')} aria-busy={state === 'asking'} onPress={onUnlock}
                style={({ pressed }) => ({ width: RING, height: RING, borderRadius: RING / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 2, borderColor: failed ? c.negative : c.accent, transform: [{ scale: pressed ? 0.95 : 1 }] })}
              >
                <View style={{ width: RING - 26, height: RING - 26, borderRadius: RING / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: failed ? c.negativeSoft : c.brand }}><Icon name="fingerprint" size={54} color={failed ? c.negative : c.onBrand} /></View>
              </Pressable>
            </View>
            <View aria-live="polite" style={{ alignItems: 'center', gap: 4 }}>
              <Text variant="strong" center tone={failed ? 'negative' : 'text'}>{failed ? t('Not unlocked. Tap to try again.') : state === 'asking' ? t('Waiting for you…') : t('Tap to unlock')}</Text>
              <Text variant="small" center>{t('Use your face, fingerprint or phone PIN.')}</Text>
            </View>
          </View>
          <Pressable role="button" onPress={onLeave} style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: 20, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Text variant="strong">{first ? t('Not you? Sign out') : t('Sign out instead')}</Text></Pressable>
        </ScrollView>
      )}
    </View>
  );
}
