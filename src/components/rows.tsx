import { categoryById, type Expense, type Group, type SyncState } from '@app/contract';
import { useLateChanges, type CurrencyAmount } from '@app/data';
import { formatMoney } from '@app/money';
import { dateText, Icon, IconTile, ListRow, Row, tabular, Text, useColors } from '@app/ui';
import { memo } from 'react';
import { View } from 'react-native';
import { t } from '@/i18n';
import { abs, effectWords, money, myEffect, paidBy, transferText } from './words';

/** An amount with the words that explain it. Colour only supports the words. */
export function Owed({ balances, plus, minus, none = t('settled up') }: { balances: readonly CurrencyAmount[]; plus: string; minus: string; none?: string }) {
  if (!balances.length) return <Text variant="small" tone="textMuted">{none}</Text>;
  return (
    <View style={{ alignItems: 'flex-end', gap: 2 }}>
      {balances.map((b, i) => {
        const up = b.amountMinor > 0n;
        const repeat = i > 0 && balances[i - 1]!.amountMinor > 0n === up;
        return (
          <View key={b.currency} style={{ alignItems: 'flex-end' }}>
            {repeat ? null : <Text variant="small" numberOfLines={1} tone={up ? 'positive' : 'negative'} style={{ textAlign: 'right' }}>{up ? plus : minus}</Text>}
            <Text variant="heading" role="none" tone={up ? 'positive' : 'negative'} style={tabular} numberOfLines={1} adjustsFontSizeToFit>{money(b)}</Text>
          </View>
        );
      })}
    </View>
  );
}
export function SyncBadge({ id, state }: { id: string; state: SyncState }) {
  const c = useColors();
  const late = useLateChanges().some((x) => x.expenseIds.includes(id));
  if (state === 'synced' || !late) return null;
  const failed = state === 'failed';
  return <Row gap={4}><Icon name={failed ? 'alert' : 'clock'} size={14} color={failed ? c.negative : c.warning} /><Text variant="small" tone={failed ? 'negative' : 'warning'}>{failed ? t('Not saved') : t('Waiting to sync')}</Text></Row>;
}

export const ExpenseRow = memo(function ExpenseRow({ expense: e, group, onPress, selected, showGroup, table }: {
  expense: Expense & { syncState: SyncState }; group: Group; onPress: (id: string) => void; selected?: boolean; showGroup?: string | undefined; /** Columns for payer and total, on wide screens. */ table?: boolean;
}) {
  const mine = myEffect(e, group);
  const transfer = e.kind === 'transfer';
  const c = categoryById(e.categoryId);
  const total = formatMoney(e.amountMinor, e.currency);
  const title = transfer ? transferText(e, group) : e.description;
  const day = dateText(e.occurredOn);
  const payer = paidBy(e, group);
  const detail = [transfer ? t('Payment') : t(e.kind === 'income' ? '{who} received {amount}' : '{who} paid {amount}', { who: payer, amount: total }), showGroup].filter(Boolean).join(' · ');
  const words = transfer ? '' : !mine.involved ? t('not involved') : mine.amountMinor === 0n ? t('no change') : effectWords(mine.amountMinor);
  const amount = transfer ? total : mine.amountMinor === 0n ? '' : formatMoney(abs(mine.amountMinor), mine.currency);
  const tone = transfer || mine.amountMinor === 0n ? 'textMuted' : mine.amountMinor > 0n ? 'positive' : 'negative';
  const wait = e.syncState === 'synced' ? null : <SyncBadge id={e.id} state={e.syncState} />;
  return (
    <ListRow
      testID="expense-row" selected={selected ?? false} onPress={() => onPress(e.id)} label={`${title}, ${day}, ${detail}${words || amount ? `, ${[words, amount].filter(Boolean).join(' ')}` : ''}${e.syncState === 'waiting' ? `, ${t('Waiting to sync')}` : e.syncState === 'failed' ? `, ${t('Not saved')}` : ''}`}
      left={<IconTile icon={transfer ? 'settle' : c.icon} color={transfer ? '#0A6B4B' : c.color} />} title={title}
      subtitle={<View style={{ gap: 2 }}><Text variant="small" tone="textMuted" numberOfLines={2}>{table ? day : detail}</Text>{wait}</View>}
      right={table ? (
        <Row gap={0}>
          <Text numberOfLines={1} style={{ width: COLUMNS[0] }}>{transfer ? '' : payer}</Text><Text style={[tabular, { width: COLUMNS[1], textAlign: 'right' }]} numberOfLines={1}>{total}</Text>
          <View style={{ width: COLUMNS[2] }}>{transfer ? null : <Text variant="strong" tone={tone} style={[tabular, { textAlign: 'right' }]} numberOfLines={1}>{amount ? `${mine.amountMinor > 0n ? '+' : '−'} ${amount}` : words}</Text>}</View>
        </Row>
      ) : <>{words ? <Text variant="small" tone={tone}>{words}</Text> : null}{amount ? <Text variant="heading" role="none" tone={transfer ? 'text' : tone} style={tabular} numberOfLines={1}>{amount}</Text> : null}</>}
    />
  );
});
/** Payer, total and what it means for you. */
const COLUMNS = [110, 110, 130] as const;
export function TableHead() {
  const c = useColors();
  const cell = (text: string, width?: number, right = true) => <Text variant="small" tone="textMuted" style={{ ...(width ? { width } : { flex: 1 }), textAlign: right ? 'right' : 'left' }}>{text}</Text>;
  return <View aria-hidden style={{ flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.border }}>{cell(t('Expense'), undefined, false)}{cell(t('Paid by'), COLUMNS[0], false)}{cell(t('Total'), COLUMNS[1])}{cell(t('For you'), COLUMNS[2])}</View>;
}
