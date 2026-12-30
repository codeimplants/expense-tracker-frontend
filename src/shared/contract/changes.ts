import { formatMoney, isCurrency, type SplitType } from '@app/money';
import { categoryById } from './categories';

export const SPLIT_NAMES: Record<SplitType, string> = {
  equal: 'equally', exact: 'by exact amounts', percent: 'by percent', shares: 'by shares', adjustment: 'with adjustments', itemized: 'by item',
};
type Json = Record<string, unknown>;
export interface Change {
  label: string;
  before: string;
  after: string;
}

const money = (v: unknown, currency: unknown) =>
  typeof v === 'string' && typeof currency === 'string' && isCurrency(currency) ? formatMoney(BigInt(v), currency) : '';

function lines(record: Json, key: 'payers' | 'shares', nameOf: (id: string) => string): string {
  const rows = (record[key] as { memberId: string; amountMinor: string }[] | undefined) ?? [];
  return [...rows].sort((a, b) => (a.memberId < b.memberId ? -1 : 1)).filter((r) => r.amountMinor !== '0')
    .map((r) => `${nameOf(r.memberId)} ${money(r.amountMinor, record.currency)}`).join(', ');
}

const extras = (r: Json): string => ((r.parts as { kind: string; amountMinor: string; mode: string }[] | undefined) ?? [])
  .map((p) => `${p.kind === 'tip' ? 'Tip' : 'Tax'} ${money(p.amountMinor, r.currency)}${p.mode === 'even' ? ' shared evenly' : ''}`).join(', ');

/** The automatic before/after note for an edit. Works from the snapshots in activity_log. */
export function describeChanges(before: Json | null, after: Json | null, nameOf: (memberId: string) => string): Change[] {
  if (!before || !after) return [];
  const out: Change[] = [];
  const add = (label: string, b: string, a: string) => {
    if (b !== a) out.push({ label, before: b || 'none', after: a || 'none' });
  };
  const text = (r: Json, k: string) => (r[k] == null ? '' : String(r[k]));
  const onOff = (v: unknown) => (v ? 'on' : 'off');
  if ('amountMinor' in after) {
    add('Description', text(before, 'description'), text(after, 'description'));
    add('Amount', money(before.amountMinor, before.currency), money(after.amountMinor, after.currency));
    add('Date', text(before, 'occurredOn'), text(after, 'occurredOn'));
    add('Category', categoryById(before.categoryId as string).name, categoryById(after.categoryId as string).name);
    add('Paid by', lines(before, 'payers', nameOf), lines(after, 'payers', nameOf));
    add('Split', SPLIT_NAMES[before.splitType as SplitType] ?? '', SPLIT_NAMES[after.splitType as SplitType] ?? '');
    add('Shares', lines(before, 'shares', nameOf), lines(after, 'shares', nameOf));
    add('Rate', text(before, 'rate'), text(after, 'rate'));
    add('Tip and tax', extras(before), extras(after));
    add('Notes', text(before, 'notes'), text(after, 'notes'));
  } else {
    for (const [key, label] of [['name', 'Name'], ['type', 'Type'], ['currency', 'Currency'], ['title', 'Title'], ['body', 'Text'], ['email', 'Email'], ['phone', 'Phone'], ['upiId', 'UPI ID']] as const) {
      if (key in after) add(label, text(before, key), text(after, key));
    }
    if ('simplifyDebts' in after) add('Simplify debts', onOff(before.simplifyDebts), onOff(after.simplifyDebts));
    if ('archivedAt' in after) add('Archived', before.archivedAt ? 'yes' : 'no', after.archivedAt ? 'yes' : 'no');
    if ('defaultSplit' in after && JSON.stringify(before.defaultSplit) !== JSON.stringify(after.defaultSplit)) {
      out.push({ label: 'Default split', before: before.defaultSplit ? 'saved split' : 'equal', after: after.defaultSplit ? 'saved split' : 'equal' });
    }
  }
  return out;
}
