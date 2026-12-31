import { CATEGORIES, type GroupCategory } from '@app/contract';
import { CURRENCIES } from '@app/money';
import { IconTile, PickSheet, Text, type PickOption } from '@app/ui';
import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { currencyName, t, useSpoken } from '@/i18n';

export function CurrencySheet({ open, onClose, value, onPick, first = [] }: { open: boolean; onClose: () => void; value: string | null; onPick: (code: string) => void; first?: string[] }) {
  const key = first.join();
  const spoken = useSpoken();
  const options = useMemo(() => {
    const top = [...new Set(key.split(',').filter(Boolean))];
    const row = (code: string): PickOption => {
      const c = CURRENCIES.find((x) => x.code === code)!;
      return { key: c.code, label: currencyName(c), detail: c.code, left: <View style={{ width: 40 }}><Text variant="strong" center>{c.symbol}</Text></View> };
    };
    return [...top.map(row), ...CURRENCIES.filter((c) => !top.includes(c.code)).map((c) => row(c.code))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, spoken]);
  return <PickSheet open={open} onClose={onClose} title={t('Currency')} options={options} value={value} onPick={onPick} />;
}
const categories = () => CATEGORIES.map((c): PickOption => ({ key: c.id, label: t(c.name), section: t(c.section), left: <IconTile icon={c.icon} color={c.color} /> }));
/** A group's own categories come first. */
export function CategorySheet({ open, onClose, value, onPick, own, footer }: { open: boolean; onClose: () => void; value: string | null; onPick: (id: string) => void; own: readonly GroupCategory[]; footer?: ReactNode }) {
  const spoken = useSpoken();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const options = useMemo(() => [...own.map((c): PickOption => ({ key: c.id, label: c.name, section: t('Your own'), left: <IconTile icon={c.icon} color={c.color} /> })), ...categories()], [own, spoken]);
  return <PickSheet open={open} onClose={onClose} title={t('Category')} options={options} value={value} onPick={onPick} {...(footer ? { footer } : {})} />;
}

const REGION: Record<string, string> = { IN: 'INR', US: 'USD', GB: 'GBP', JP: 'JPY', AU: 'AUD', CA: 'CAD', SG: 'SGD', AE: 'AED', KW: 'KWD', DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', IE: 'EUR' };
/** From the phone's region. */
export const guessCurrency = (): string => {
  try {
    const { locale, timeZone } = Intl.DateTimeFormat().resolvedOptions();
    return timeZone === 'Asia/Kolkata' || timeZone === 'Asia/Calcutta' ? 'INR' : REGION[new Intl.Locale(locale).region ?? ''] ?? 'INR';
  } catch {
    return 'INR';
  }
};
