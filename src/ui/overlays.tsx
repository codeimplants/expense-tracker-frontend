import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, PanResponder, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton, Row, Text } from './basics';
import { useBackCloses } from './back-closes';
import { useBottomInset, useCovered } from './bottom';
import { Icon, type IconName } from './icons';
import { KeyboardRoom } from './keyboard';
import { Move } from './move';
import { SwipeButton } from './swipe';
import { InCard, useColors, useWide } from './theme';
import { PLUS, radii, space } from './tokens';
import { t } from '@/i18n';

/** In a browser the Modal itself is the dialog. */
const isWeb = Platform.OS === 'web';

const OUT = 180;
/** Stays true until something that closes has finished leaving. */
function usePresent(open: boolean): boolean {
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);
  useEffect(() => {
    if (open || !present) return;
    const timer = setTimeout(() => setPresent(false), OUT);
    return () => clearTimeout(timer);
  }, [open, present]);
  return open || present;
}
/** What was last shown while open, so a window does not lose its content on the way out. */
export function useKept<T>(open: boolean, value: T): T {
  const [kept, setKept] = useState(value);
  if (open && kept !== value) setKept(value);
  return open ? value : kept;
}
const FULL = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } as const;

/** Slides up on phones and sits in the middle of wide screens. */
export function Sheet({ open, onClose, scroll = true, ...now }: { open: boolean; onClose: () => void; title: string; picture?: ReactNode; children: ReactNode; scroll?: boolean; footer?: ReactNode }) {
  const c = useColors();
  const wide = useWide();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset();
  const covered = useCovered(open);
  const present = usePresent(open);
  // Compared part by part would keep changing, so the newest content is simply remembered.
  const last = useRef(now);
  useEffect(() => { if (open) last.current = now; });
  const { title, children, footer, picture } = open ? now : last.current;
  useBackCloses(open, onClose);
  return (
    <Modal visible={present} aria-label={title} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, pointerEvents: open ? 'auto' : 'none' }}>
      <Move on={open} from={{ opacity: 0 }} ms={open ? 220 : OUT} style={{ ...FULL, backgroundColor: c.scrim }} />
      <KeyboardRoom style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center', ...(covered ? { paddingBottom: covered } : null) }}>
        <Pressable aria-label={t('Close')} onPress={onClose} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} tabIndex={-1} />
        <Move on={open} from={wide ? { opacity: 0, scale: 0.96 } : { y: '100%' }} ms={open ? 260 : OUT} {...(isWeb ? {} : { role: 'dialog', 'aria-label': title, 'aria-modal': true })} style={{ width: '100%', maxWidth: 520, maxHeight: wide ? '84%' : '90%', flexShrink: 1, backgroundColor: c.bg, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, borderBottomLeftRadius: wide ? radii.xl : 0, borderBottomRightRadius: wide ? radii.xl : 0, overflow: 'hidden', paddingBottom: wide ? space.s : bottom + space.s, marginTop: insets.top }}>
          <Row style={{ paddingLeft: 20, paddingRight: space.l, paddingTop: space.l, paddingBottom: space.m }}>
            {picture}<Text variant="title" style={{ flex: 1 }}>{title}</Text>
            <IconButton name="close" label={t('Close')} onPress={onClose} />
          </Row>
          {scroll ? <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ padding: space.l, paddingTop: space.xs, gap: 14 }}>{children}</ScrollView> : children}
          {footer ? <View style={{ padding: space.l, paddingTop: space.s }}>{footer}</View> : null}
        </Move>
      </KeyboardRoom>
      </View>
    </Modal>
  );
}

export interface Option {
  key: string;
  label: string;
  kind?: 'primary' | 'secondary' | 'danger';
  /** Has to be swiped, for what cannot be undone. */
  swipe?: boolean;
}
interface Ask {
  title: string;
  body?: string;
  options: Option[];
}
interface Toast {
  text: string;
  icon?: IconName;
  action?: { label: string; onPress: () => void };
}
interface Overlays {
  /** Resolves with the chosen key, or null when the person backs out. */
  choose(ask: Ask): Promise<string | null>;
  confirm(ask: { title: string; body?: string; confirm: string; cancel?: string; danger?: boolean; swipe?: boolean }): Promise<boolean>;
  toast(t: Toast | string): void;
}
const Context = createContext<Overlays | null>(null);
export function useOverlays(): Overlays {
  const v = useContext(Context);
  if (!v) throw new Error(t('OverlayProvider is missing'));
  return v;
}

let toasts = 0;
/** What just happened. It leaves by itself, or at once when it is pulled down. */
function ToastBar({ toast, onGone, tabs }: { toast: Toast; onGone: () => void; tabs: boolean }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const gone = useRef(onGone);
  const [y] = useState(() => new Animated.Value(96));
  const [away] = useState(() => () => Animated.timing(y, { toValue: 240, duration: 180, useNativeDriver: !isWeb }).start(() => gone.current()));
  useEffect(() => { Animated.timing(y, { toValue: 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: !isWeb }).start(); }, [y]);
  const [held, setHeld] = useState(false);
  useEffect(() => { gone.current = onGone; });
  const time = toast.action ? 5000 : 2500;
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(away, time);
    return () => clearTimeout(timer);
  }, [held, time, away]);
  const [pan] = useState(() => {
    const stay = () => { setHeld(false); Animated.spring(y, { toValue: 0, useNativeDriver: !isWeb }).start(); };
    return PanResponder.create({
      // A tap still reaches the button. Only a pull moves the bar.
      onMoveShouldSetPanResponder: (_, g) => g.dy > 4 && g.dy > Math.abs(g.dx),
      onPanResponderGrant: () => setHeld(true),
      onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy < 12 && g.vy < 0.3) return stay();
        away();
      },
      onPanResponderTerminate: stay,
    });
  });
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: tabs ? PLUS.room : space.m + insets.bottom, alignItems: 'center', paddingHorizontal: space.l }}>
      <Animated.View {...pan.panHandlers} role="status" aria-live="polite" style={[{ maxWidth: 480, width: '100%', minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.m, backgroundColor: c.text, borderRadius: radii.m, paddingLeft: space.l, paddingRight: toast.action ? space.xs : space.l, transform: [{ translateY: y }] }, isWeb ? ({ touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object) : null]}>
        <Icon name={toast.icon ?? 'check'} size={19} color={c.bg} />
        <Text variant="label" style={{ flex: 1, color: c.bg, paddingVertical: space.m }}>{toast.text}</Text>
        {toast.action ? (
          <Pressable role="button" aria-label={toast.action.label} onPress={() => { const run = toast.action!.onPress; onGone(); run(); }} style={{ minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.m }}>
            <Text variant="strong" style={{ color: c.bg, textDecorationLine: 'underline' }}>{toast.action.label}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const Shown = createContext<{ toast: (Toast & { id: number }) | null; clear: (id: number) => void } | null>(null);
/** Where messages appear: at the bottom of the page. With `tabs` the bar below covers them as they slide away. */
export function ToastSpot({ tabs }: { tabs: boolean }) {
  const shown = useContext(Shown);
  const toast = shown?.toast;
  return toast ? <ToastBar key={toast.id} toast={toast} tabs={tabs} onGone={() => shown.clear(toast.id)} /> : null;
}

export function OverlayProvider({ children }: { children: ReactNode }) {
  const c = useColors();
  const [ask, setAsk] = useState<(Ask & { done: (v: string | null) => void }) | null>(null);
  const [toast, setToast] = useState<(Toast & { id: number }) | null>(null);

  const choose = useCallback((a: Ask) => new Promise<string | null>((resolve) => setAsk({ ...a, done: resolve })), []);
  const show = useCallback((t: Toast | string) => {
    setToast({ ...(typeof t === 'string' ? { text: t } : t), id: ++toasts });
  }, []);
  const value = useMemo<Overlays>(() => ({
    choose, toast: show,
    confirm: async (a) => (await choose({ title: a.title, ...(a.body ? { body: a.body } : {}), options: [{ key: 'yes', label: a.confirm, kind: a.danger ? 'danger' : 'primary', swipe: !!a.swipe }, { key: 'no', label: a.cancel ?? t('Cancel'), kind: 'secondary' }] })) === 'yes',
  }), [choose, show]);
  const shown = useMemo(() => ({ toast, clear: (id: number) => setToast((now) => (now?.id === id ? null : now)) }), [toast]);
  const present = usePresent(!!ask);
  const shownAsk = useKept(!!ask, ask);
  const finish = (v: string | null) => {
    ask?.done(v);
    setAsk(null);
  };
  useBackCloses(!!ask, () => finish(null));

  return (
    <Context.Provider value={value}>
      <Shown.Provider value={shown}>{children}</Shown.Provider>
      {/* Made anew for each question. In a browser it would otherwise open behind a sheet that opened after the app did. */}
      {present ? <Modal visible aria-label={shownAsk?.title} transparent animationType="none" onRequestClose={() => finish(null)} statusBarTranslucent navigationBarTranslucent>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, pointerEvents: ask ? 'auto' : 'none' }}>
          <Move on={!!ask} from={{ opacity: 0 }} ms={OUT} style={{ ...FULL, backgroundColor: c.scrim }} />
          <Pressable aria-label={t('Close')} onPress={() => finish(null)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} tabIndex={-1} />
          <Move on={!!ask} from={{ opacity: 0, scale: 0.94 }} ms={OUT} role="alertdialog" aria-label={shownAsk?.title} aria-modal style={{ width: '100%', maxWidth: 400, maxHeight: '90%', backgroundColor: c.surface, borderRadius: radii.xl, padding: space.xl, gap: space.l }}>
            <Row style={{ alignItems: 'flex-start' }}><Text variant="title" style={{ flex: 1, paddingTop: 10 }}>{shownAsk?.title}</Text><IconButton name="close" label={t('Close')} onPress={() => finish(null)} /></Row>
            {shownAsk?.body ? <ScrollView style={{ flexShrink: 1, flexGrow: 0 }}><Text tone="textMuted">{shownAsk.body}</Text></ScrollView> : null}
            <InCard><View style={{ gap: space.s }}>
              {shownAsk?.options.map((o) => o.swipe ? <SwipeButton key={o.key} label={o.label} danger={o.kind === 'danger'} onDone={() => finish(o.key)} /> : <Button key={o.key} label={o.label} kind={o.kind ?? 'secondary'} onPress={() => finish(o.key)} />)}
            </View></InCard>
          </Move>
        </View>
      </Modal> : null}
    </Context.Provider>
  );
}
