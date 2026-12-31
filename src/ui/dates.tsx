import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { locale, t } from '@/i18n';
import { Button, IconButton, Row, Text } from './basics';
import { Icon } from './icons';
import { Sheet } from './overlays';
import { useColors } from './theme';
import { radii, space, TOUCH } from './tokens';

/** Dates are plain YYYY-MM-DD text everywhere, so a time zone can never move them. */
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const say = (date: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', ...o }).format(utc(date));
export const today = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const monthName = (date: string) => say(`${date.slice(0, 7)}-01`, { month: 'long', year: 'numeric' });
/** 1 is Monday. The first of January 2024 was one. */
export const weekdayName = (day: number, style: 'short' | 'long' = 'short') => say(`2024-01-0${day}`, { weekday: style });
export const shortMonth = (date: string, year = false) => say(`${date.slice(0, 7)}-01`, { month: 'short', ...(year ? { year: '2-digit' } : {}) });
export function dateText(date: string): string {
  const now = today();
  if (date === now) return t('Today');
  if (date === iso(new Date(utc(now).getTime() - 86400_000))) return t('Yesterday');
  return say(date, date.slice(0, 4) === now.slice(0, 4) ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}
/** "Monday, 28 December", or a word for the last two days. */
export const dayName = (date: string) => { const near = dateText(date); return /\d/.test(near) ? say(date, { weekday: 'long', day: 'numeric', month: 'long', ...(date.slice(0, 4) === today().slice(0, 4) ? {} : { year: 'numeric' }) }) : near; };
export const fullDate = (date: string) => say(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** A moment in time, in the reader's own time zone. */
export function timeText(stamp: string): string {
  const d = new Date(stamp);
  const minutes = Math.round((Date.now() - d.getTime()) / 60_000);
  if (minutes < 1) return t('Just now');
  if (minutes < 60) return t('{n} min ago', { n: minutes });
  if (minutes < 24 * 60) return t('{n} h ago', { n: Math.round(minutes / 60) });
  return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }).format(d);
}

export function DateSheet({ open, value, onPick, onClose, title = t('Choose a date') }: { open: boolean; value: string; onPick: (date: string) => void; onClose: () => void; title?: string }) {
  const c = useColors();
  const [month, setMonth] = useState(value.slice(0, 7));
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setMonth((value || today()).slice(0, 7));
  }
  const first = utc(`${month}-01`);
  const move = (n: number) => setMonth(iso(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + n, 1))).slice(0, 7));
  const lead = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = [...Array.from({ length: lead }, () => 0), ...Array.from({ length: count }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  const now = today();
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton name="back" label={t('Previous month')} onPress={() => move(-1)} />
        <Text variant="heading" aria-live="polite">{monthName(month)}</Text>
        <IconButton name="next" label={t('Next month')} onPress={() => move(1)} />
      </Row>
      <View style={{ backgroundColor: c.surface, borderRadius: radii.l, padding: space.m, borderWidth: 1, borderColor: c.edge }}>
        <View style={{ flexDirection: 'row' }} aria-hidden>{[1, 2, 3, 4, 5, 6, 7].map((d) => <Text key={d} variant="small" tone="textMuted" center style={{ flex: 1 }} numberOfLines={1}>{weekdayName(d)}</Text>)}</View>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <View key={w} style={{ flexDirection: 'row' }}>
            {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
              if (!d) return <View key={i} style={{ flex: 1, height: TOUCH }} />;
              const date = `${month}-${String(d).padStart(2, '0')}`;
              const on = date === value;
              return (
                <Pressable key={i} role="button" aria-label={fullDate(date)} aria-selected={on} onPress={() => { onPick(date); onClose(); }} style={({ pressed }) => ({ flex: 1, height: TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: radii.m, backgroundColor: on ? c.brand : pressed ? c.accentSoft : 'transparent', borderWidth: date === now && !on ? 1 : 0, borderColor: c.accent })}>
                  <Text variant={on ? 'strong' : 'body'} tone={on ? 'onBrand' : 'text'}>{d}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <Button kind="secondary" label={t('Today')} onPress={() => { onPick(now); onClose(); }} />
    </Sheet>
  );
}
/** A labelled button that opens the calendar. */
export function DateField({ label, value, onChange, empty = t('Any date'), onClear }: { label: string; value: string | null; onChange: (date: string) => void; empty?: string; onClear?: () => void }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 7, flex: 1 }}>
      <Text variant="label" aria-hidden style={{ fontFamily: 'Figtree_600SemiBold', paddingHorizontal: 4 }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: c.edge, borderRadius: radii.m, backgroundColor: c.surface, minHeight: 54 }}>
        <Pressable role="button" aria-label={`${label}: ${value ? [...new Set([dateText(value), fullDate(value)])].join(', ') : empty}`} onPress={() => setOpen(true)} style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.m }}>
          <Icon name="calendar" size={18} color={c.textMuted} />
          <Text tone={value ? 'text' : 'textMuted'} numberOfLines={1} style={{ flex: 1 }}>{value ? dateText(value) : empty}</Text>
        </Pressable>
        {value && onClear ? <IconButton name="close" label={t('Clear {x}', { x: label.toLowerCase() })} onPress={onClear} /> : null}
      </View>
      <DateSheet open={open} title={label} value={value ?? today()} onPick={onChange} onClose={() => setOpen(false)} />
    </View>
  );
}
