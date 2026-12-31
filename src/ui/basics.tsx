import { useEffect, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator, Animated, Platform, Pressable, Text as RNText, TextInput, View, type StyleProp, type TextInputProps, type TextProps as RNTextProps, type TextStyle, type ViewStyle, type ViewProps } from 'react-native';
import { Icon, isIcon, type IconName } from './icons';
import { Move } from './move';
import { useColors, useTheme, InCard, useSoft } from './theme';
import { numberText, type NumberKind } from './number-text';
import { fonts, radii, space, TINTS, tintOf, TOUCH, type, type Colors, type Tint } from './tokens';
import { language, t } from '@/i18n';

export type Tone = 'text' | 'textMuted' | 'positive' | 'negative' | 'warning' | 'accent' | 'onBrand';
export interface TextProps extends RNTextProps {
  variant?: keyof typeof type;
  tone?: Tone;
  center?: boolean;
}
/** Hindi, Marathi and Gujarati have marks above the letters, which a line made for English cuts off. */
const taller = (variant: keyof typeof type): TextStyle | null => (language() === 'en' || variant === 'huge' || variant === 'amount' ? null : { lineHeight: Math.ceil(type[variant].fontSize * 1.6), letterSpacing: 0 });
export function Text({ variant = 'body', tone = 'text', center, style, ...rest }: TextProps) {
  const c = useColors();
  const heading = variant === 'display' || variant === 'title' || variant === 'heading';
  return <RNText {...(heading ? { role: 'heading' as const } : {})} {...rest} style={[type[variant], taller(variant), { color: c[tone] }, center ? { textAlign: 'center' } : null, style]} />;
}
/** Amounts line up in columns when every digit has the same width. */
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

export function Row({ children, gap = space.m, style, wrap }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; wrap?: boolean }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, wrap ? { flexWrap: 'wrap' } : null, style]}>{children}</View>;
}
export function Stack({ children, gap = space.l, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ gap }, style]}>{children}</View>;
}

type ButtonKind = 'primary' | 'secondary' | 'neutral' | 'plain' | 'danger';
type Press = { pressed: boolean; hovered?: boolean };
/** Only a mouse lights up cards and rows. Under a finger they would flash each time somebody starts to scroll. */
const mouse = Platform.OS === 'web' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
export const cardFill = (c: Colors, { pressed, hovered }: Press, rest = 'transparent'): string => (!mouse ? rest : pressed ? c.accentSoft : hovered ? c.subtle : rest);
/** Buttons give way a little under the finger. */
const press = (pressed: boolean, off = false) => ({ transform: [{ scale: pressed && !off ? 0.96 : 1 }], ...(Platform.OS === 'web' ? ({ transitionProperty: 'transform, opacity', transitionDuration: '120ms' } as object) : null) });
export function Button({ label, onPress, kind = 'primary', icon, busy, disabled, small, style, hint }: {
  label: string; onPress: () => void; kind?: ButtonKind; icon?: IconName; busy?: boolean; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; hint?: string;
}) {
  const c = useColors();
  const soft = useSoft();
  const off = disabled || busy;
  const colour = kind === 'primary' ? c.onBrand : kind === 'danger' ? c.negative : kind === 'neutral' ? c.text : c.accent;
  const fill = { primary: c.brand, secondary: soft, neutral: c.surface, plain: 'transparent', danger: c.negativeSoft }[kind];
  return (
    <Pressable
      role="button" aria-label={label} aria-disabled={off} disabled={off} onPress={onPress} {...(hint ? { accessibilityHint: hint } : {})}
      style={({ pressed, hovered }: Press) => [{
        minHeight: small ? TOUCH : 54, paddingHorizontal: small ? space.l : 20, paddingVertical: 6, borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s,
        backgroundColor: fill, borderWidth: kind === 'neutral' ? 1.5 : 0, borderColor: c.border, opacity: disabled ? 0.45 : pressed ? 0.75 : hovered ? 0.9 : 1,
      }, press(pressed), style]}
    >
      {busy ? <ActivityIndicator size="small" color={colour} /> : icon ? <Icon name={icon} size={small ? 18 : 20} color={colour} /> : null}
      <RNText style={[type.button, small ? { fontSize: 13.4, lineHeight: 18 } : null, { color: colour, flexShrink: 1, textAlign: 'center' }]}>{label}</RNText>
    </Pressable>
  );
}
/** A button with only a picture. It has the colour of a card, so it stands out on the page and is quiet inside a card. */
export function IconButton({ name, label, onPress, badge, color, fill, disabled }: { name: IconName; label: string; onPress: () => void; badge?: number; color?: string | undefined; fill?: string; disabled?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      role="button" aria-label={badge ? t('{label}, {badge} new', { label, badge }) : label} aria-disabled={disabled} disabled={disabled} onPress={onPress}
      style={({ pressed, hovered }: Press) => ({ ...press(pressed), width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : fill && (pressed || hovered) ? 0.8 : 1, backgroundColor: fill ?? (pressed || hovered ? c.accentSoft : c.surface) })}
    >
      <Icon name={name} color={color ?? c.accent} />
      {badge ? <View style={{ position: 'absolute', top: 7, right: 8, width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: c.surface, backgroundColor: c.negative }} /> : null}
    </Pressable>
  );
}

export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const c = useColors();
  return <View style={[{ backgroundColor: c.surface, borderRadius: radii.l, overflow: 'hidden', borderWidth: 1, borderColor: c.edge }, padded ? { padding: space.l } : null, style]}><InCard>{children}</InCard></View>;
}
/** A card with its own spacing. */
export const Panel = ({ children, ...rest }: ViewProps) => <View {...rest}><InCard>{children}</InCard></View>;
export function Divider() {
  return <View style={{ height: 1, backgroundColor: useColors().border }} />;
}

/** A tappable row. `right` holds the amount, which never gets squeezed off the screen. */
export function ListRow({ left, title, subtitle, right, onPress, label, selected, chevron, testID }: {
  left?: ReactNode; title: ReactNode; subtitle?: ReactNode; right?: ReactNode; onPress?: () => void; label?: string; selected?: boolean; chevron?: boolean; testID?: string;
}) {
  const c = useColors();
  const body = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        {typeof title === 'string' ? <Text variant="strong" numberOfLines={2}>{title}</Text> : title}
        {typeof subtitle === 'string' ? <Text variant="small" tone="textMuted" numberOfLines={2}>{subtitle}</Text> : subtitle}
      </View>
      {right ? <View style={{ alignItems: 'flex-end', flexShrink: 0, maxWidth: '62%' }}>{right}</View> : null}
      {chevron ? <Icon name="next" size={20} color={c.textMuted} /> : null}
    </>
  );
  const base: ViewStyle = { minHeight: 66, paddingHorizontal: space.l, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: space.m };
  if (!onPress) return <View style={base} testID={testID}>{body}</View>;
  return (
    <Pressable role="button" aria-label={label} testID={testID} onPress={onPress} style={(state: Press) => [base, { backgroundColor: selected ? c.accentSoft : cardFill(c, state) }]}>
      {body}
    </Pressable>
  );
}
/** Rows on one card, with a line between them. */
export function List({ children }: { children: ReactNode[] }) {
  const c = useColors();
  const rows = children.flat().filter(Boolean);
  if (!rows.length) return null;
  return <View style={{ backgroundColor: c.surface, borderRadius: radii.l, overflow: 'hidden', borderWidth: 1, borderColor: c.edge }}><InCard>{rows.map((r, i) => <View key={i} style={i ? { borderTopWidth: 1, borderTopColor: c.border } : null}>{r}</View>)}</InCard></View>;
}

export type InputRef = ComponentRef<typeof TextInput>;
/** What the field's keyboard is for. A keyboard on a computer, or a paste, can still bring letters, so they are left out. */
const kindOf = (p: TextInputProps): NumberKind | null => {
  const k = p.inputMode ?? p.keyboardType;
  return k === 'numeric' || k === 'number-pad' ? 'whole' : k === 'decimal' || k === 'decimal-pad' ? 'decimal' : k === 'tel' || k === 'phone-pad' ? 'phone' : null;
};
export function Input({ invalid, bare, line, number, style, onFocus, onBlur, onChangeText, ref, ...rest }: Omit<TextInputProps, 'ref'> & { /** For number fields that also take a sign or a small sum. */ number?: NumberKind; invalid?: boolean; bare?: boolean; /** Only a line underneath. */ line?: boolean; ref?: Ref<InputRef> }) {
  const { colors: c, dark } = useTheme();
  const [focused, setFocused] = useState(false);
  const kind = number ?? kindOf(rest);
  return (
    <TextInput
      {...(ref ? { ref } : {})} placeholderTextColor={c.textMuted} keyboardAppearance={dark ? 'dark' : 'light'} selectionColor={c.accent} {...rest} {...(onChangeText ? { onChangeText: (v: string) => onChangeText(kind ? numberText(v, kind) : v) } : {})}
      onFocus={(e) => { setFocused(true); onFocus?.(e); }} onBlur={(e) => { setFocused(false); onBlur?.(e); }}
      style={[type.body, { color: c.text, minHeight: 54, minWidth: 0, lineHeight: undefined }, bare ? null : line ? {
        borderBottomWidth: 2, borderBottomColor: invalid ? c.negative : focused ? c.accent : c.outline, paddingVertical: space.s,
      } : {
        borderWidth: 1.5, borderColor: invalid ? c.negative : focused ? c.accent : c.edge, borderRadius: radii.m, paddingHorizontal: space.l, paddingVertical: space.m, backgroundColor: c.surface,
      }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null, style]}
    />
  );
}
export function Field({ label, error, help, ...rest }: TextInputProps & { label: string; error?: string | null; help?: string }) {
  return (
    <View style={{ gap: 7 }}>
      <Text variant="label" aria-hidden style={{ fontFamily: fonts.semibold, paddingHorizontal: 4 }}>{label}</Text>
      <Input aria-label={label} invalid={!!error} {...rest} />
      {error ? <ErrorText>{error}</ErrorText> : help ? <Text variant="small" tone="textMuted">{help}</Text> : null}
    </View>
  );
}
export function ErrorText({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View role="alert" style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
      <View style={{ paddingTop: 1 }}><Icon name="alert" size={16} color={c.negative} /></View>
      <Text variant="small" tone="negative" style={{ flex: 1 }}>{children}</Text>
    </View>
  );
}

export function Switch({ label, help, value, onChange, disabled }: { label: string; help?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const c = useColors();
  const [x] = useState(() => new Animated.Value(value ? 20 : 0));
  useEffect(() => { Animated.timing(x, { toValue: value ? 20 : 0, duration: 140, useNativeDriver: Platform.OS !== 'web' }).start(); }, [x, value]);
  return (
    <Row style={{ minHeight: TOUCH }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="strong">{label}</Text>
        {help ? <Text variant="small" tone="textMuted">{help}</Text> : null}
      </View>
      <Pressable role="switch" aria-label={label} aria-checked={value} aria-disabled={disabled} disabled={disabled} onPress={() => onChange(!value)} hitSlop={6} style={{ width: 52, height: 32, borderRadius: 16, padding: 3, justifyContent: 'center', opacity: disabled ? 0.5 : 1, backgroundColor: value ? c.brand : c.outline }}>
        <Animated.View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', transform: [{ translateX: x }] }} />
      </Pressable>
    </Row>
  );
}

export interface Choice<T extends string> {
  key: T;
  label: string;
  icon?: IconName;
  /** For a chip with a very short word, which would look like an oval. */
  minWidth?: number;
}
export function Chips<T extends string>({ options, value, onChange, label, wrap = true, tight }: { /** A little narrower, for four that belong on one line of a phone. */ tight?: boolean;  options: readonly Choice<T>[]; value: T | null; onChange: (v: T) => void; label: string; wrap?: boolean }) {
  return (
    <View role="radiogroup" aria-label={label} style={{ flexDirection: 'row', flexWrap: wrap ? 'wrap' : 'nowrap', gap: tight ? 6 : space.s }}>
      {options.map((o) => <Chip key={o.key} label={o.label} icon={o.icon} selected={o.key === value} onPress={() => onChange(o.key)} role="radio" minWidth={o.minWidth} {...(tight ? { tight } : {})} />)}
    </View>
  );
}
export function Chip({ label, icon, selected, onPress, role = 'checkbox', disabled, inCard, tight, minWidth }: { tight?: boolean; minWidth?: number | undefined;  /** Stands on a card, which has the colour chips usually have. */ inCard?: boolean;  label: string; icon?: IconName | undefined; selected: boolean; onPress: () => void; role?: 'radio' | 'checkbox'; disabled?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      role={role} aria-checked={selected} aria-label={label} onPress={onPress} disabled={disabled}
      style={({ pressed }) => ({ minHeight: TOUCH, minWidth, justifyContent: 'center', paddingHorizontal: tight ? 12 : 16, borderRadius: radii.pill, backgroundColor: selected ? c.brand : inCard ? c.subtle : c.surface, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: disabled ? 0.45 : pressed ? 0.7 : 1 })}
    >
      {icon ? <Icon name={icon} size={18} color={selected ? c.onBrand : c.text} /> : null}
      <Text variant="label" style={{ fontFamily: fonts.semibold, color: selected ? c.onBrand : c.text }}>{label}</Text>
    </Pressable>
  );
}
/** Two to four choices side by side on one track, such as the tabs of a group. */
export function Segments<T extends string>({ options, value, onChange, label, role = 'radiogroup' }: { options: readonly Choice<T>[]; value: T; onChange: (v: T) => void; label: string; role?: 'radiogroup' | 'tablist' }) {
  const c = useColors();
  return (
    <View role={role} aria-label={label} style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 26, backgroundColor: c.track }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} role={role === 'tablist' ? 'tab' : 'radio'} aria-label={o.label} {...(role === 'tablist' ? { 'aria-selected': on } : { 'aria-checked': on })} onPress={() => onChange(o.key)} style={({ pressed }) => ({ flex: 1, minHeight: TOUCH, paddingHorizontal: 4, borderRadius: 22, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.surface : 'transparent', opacity: pressed ? 0.7 : 1 })}>
            {o.icon ? <Icon name={o.icon} size={18} color={on ? c.accent : c.textMuted} /> : null}
            <Text variant="label" tone={on ? 'accent' : 'textMuted'} numberOfLines={1} style={{ fontFamily: fonts.semibold }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
/** The round tick beside a person's name. */
export function Tick({ checked }: { checked: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: checked ? 0 : 2, borderColor: c.outline, backgroundColor: checked ? c.brand : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {checked ? <Move from={{ scale: 0.4 }} ms={140}><Icon name="check" size={16} color={c.onBrand} /></Move> : null}
    </View>
  );
}

const PEOPLE = Object.keys(TINTS) as Tint[];
export function Avatar({ name, id, size = 44 }: { name: string; id: string; size?: number }) {
  let n = 0;
  for (const ch of id) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, ink] = TINTS[PEOPLE[n % PEOPLE.length]!];
  const letter = ([...name.trim()][0] ?? '?').toUpperCase();
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <RNText allowFontScaling={false} style={{ color: ink, fontFamily: fonts.bold, fontSize: size * 0.39 }}>{letter}</RNText>
    </View>
  );
}
/** An icon on a tinted square, in the category's or group's own colour. */
export function IconTile({ icon, color, size = 44 }: { icon: string; color?: string | undefined; size?: number }) {
  const c = useColors();
  const soft = useSoft();
  const [bg, ink] = color ? TINTS[tintOf(color)] : [soft, c.accent];
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={isIcon(icon) ? icon : 'receipt'} size={size * 0.5} color={ink} />
    </View>
  );
}

export function Banner({ icon, tone = 'accent', children, action }: { icon: IconName; tone?: 'accent' | 'warning' | 'negative' | 'positive'; children: ReactNode; action?: { label: string; onPress: () => void } }) {
  const c = useColors();
  const soft = useSoft();
  return (
    <View role="status" style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, backgroundColor: { accent: soft, warning: c.warningSoft, negative: c.negativeSoft, positive: c.positiveSoft }[tone], borderRadius: radii.m, paddingLeft: space.l, paddingRight: action ? space.xs : space.l, paddingVertical: action ? 2 : space.m, minHeight: 48, ...(tone === 'accent' ? { borderWidth: 1, borderColor: c.edge } : null) }}>
      <Icon name={icon} size={20} color={c[tone]} />
      <Text variant="label" style={{ flex: 1, paddingVertical: 4 }}>{children}</Text>
      {action ? <Button kind="plain" small label={action.label} onPress={action.onPress} /> : null}
    </View>
  );
}
export function Empty({ icon, title, body, children }: { icon: IconName; title: string; body: string; children?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', gap: space.m, paddingVertical: space.xxl, paddingHorizontal: space.l }}>
      <IconTile icon={icon} size={72} />
      <Text variant="title" center>{title}</Text>
      <Text tone="textMuted" center style={{ maxWidth: 380 }}>{body}</Text>
      {children ? <View style={{ gap: space.s, marginTop: space.s, alignItems: 'stretch', minWidth: 220 }}>{children}</View> : null}
    </View>
  );
}
export function Loading({ rows = 5 }: { rows?: number }) {
  const c = useColors();
  return (
    <View role="progressbar" aria-label={t('Loading')}>
      <List>
        {Array.from({ length: rows }, (_, i) => (
          <View key={i} style={{ height: 66, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l }}>
            <View style={{ width: 44, height: 44, borderRadius: radii.s, backgroundColor: c.skeleton }} />
            <View style={{ flex: 1, gap: 8 }}>
              <View style={{ height: 12, width: `${62 - (i % 3) * 12}%`, borderRadius: 6, backgroundColor: c.skeleton }} />
              <View style={{ height: 10, width: `${38 + (i % 2) * 10}%`, borderRadius: 5, backgroundColor: c.skeleton }} />
            </View>
          </View>
        ))}
      </List>
    </View>
  );
}
export type { Colors };
