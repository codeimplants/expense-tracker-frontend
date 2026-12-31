import type { Expense, Group } from '@app/contract';
import { discardChange, readAmount, recordTransfer, saveExpense, useSession } from '@app/data';
import { formatMoney, getCurrency } from '@app/money';
import { wentWell } from '@app/sdk';
import { Button, DateField, ErrorText, Field, Icon, IconButton, Input, PickSheet, Row, Stack, SwipeButton, tabular, Text, today, useColors, useOverlays } from '@app/ui';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useConflict } from './conflict';
import { Page, useAction, useBack, useSaveCheck, useUnsavedGuard } from './page';
import { CurrencySheet } from './pickers';
import { UpiPay } from './upi';
import { activeMembers, amountText, groupTitle, keptWords, nameIn } from './words';
import { Face } from '@/components/face';
import { t } from '@/i18n';

/** Records money that changed hands outside the app: all of a debt, or part of it. */
export function PaymentEditor({ group: g, expense, from: from0, to: to0, currency: currency0, back, amount: amount0, inside }: { group: Group; expense?: Expense; from?: string | undefined; to?: string | undefined; currency?: string | undefined; back: string; amount?: string;
  /** Shown as the Transfer tab of a new expense: its tabs and group, and whether the expense itself has something to lose. */
  inside?: { tabs: ReactNode; actions: ReactNode; dirty: boolean };
}) {
  const c = useColors();
  const { toast } = useOverlays();
  const settle = useConflict();
  const goBack = useBack(back);
  const sure = useSaveCheck();
  const { profile } = useSession();
  const [busy, run] = useAction();
  const other = activeMembers(g).find((m) => m.id !== g.myMemberId)?.id ?? g.myMemberId;
  const debtFor = (f: string, t: string, cur: string) => g.debts.find((d) => d.from === f && d.to === t && d.currency === cur)?.amountMinor ?? 0n;
  const [form, setForm] = useState(() => {
    if (expense) return { from: expense.payers[0]!.memberId, to: expense.shares[0]!.memberId, currency: expense.currency, amount: amountText(expense.amountMinor, expense.currency), date: expense.occurredOn, notes: expense.notes ?? '' };
    const [from, to, currency] = [from0 ?? g.myMemberId, to0 ?? other, currency0 ?? g.currency];
    const due = debtFor(from, to, currency);
    return { from, to, currency, amount: amount0 || (due ? amountText(due, currency) : ''), date: today(), notes: '' };
  });
  const [start] = useState(form);
  const [sheet, setSheet] = useState<'from' | 'to' | 'currency' | null>(null);
  const [tried, setTried] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(start);
  const leave = useUnsavedGuard(dirty || !!inside?.dirty);
  const amount = readAmount(form.amount, form.currency) ?? 0n;
  const due = expense ? 0n : debtFor(form.from, form.to, form.currency);
  const problem = amount <= 0n ? t('Enter an amount above zero.') : form.from === form.to ? t('Choose two different people.') : null;
  const [payer, payee] = [nameIn(g, form.from, t('You')), nameIn(g, form.to)];
  const set = (patch: Partial<typeof form>) => setForm((f) => {
    const next = { ...f, ...patch };
    // Changing who is paying refills the amount, unless it was typed by hand.
    const before = debtFor(f.from, f.to, f.currency);
    if (!expense && !('amount' in patch) && !('notes' in patch) && !('date' in patch) && (f.amount === '' || f.amount === amountText(before, f.currency))) {
      const now = debtFor(next.from, next.to, next.currency);
      next.amount = now ? amountText(now, next.currency) : '';
    }
    return next;
  });
  const save = async () => {
    setTried(true);
    if (problem) return;
    if (expense && !(await sure(t('Everyone in the group sees the change, and balances are worked out again.')))) return;
    void run(async () => {
      const r = expense
        ? await saveExpense({ ...expense, baseVersion: expense.version, amountMinor: amount, currency: form.currency, ...(form.currency === expense.currency ? {} : { rate: null, rateDate: null, rateSource: null }), occurredOn: form.date, notes: form.notes.trim() || null, payers: [{ memberId: form.from, amountMinor: amount }], shares: [{ memberId: form.to, amountMinor: amount, inputValue: amount, locked: false }], items: [], parts: [], entryMode: 'total' })
        : await recordTransfer({ groupId: g.id, from: form.from, to: form.to, amountMinor: amount, currency: form.currency, occurredOn: form.date, notes: form.notes.trim() || null });
      if (r.state === 'failed') {
        if (r.current && expense) {
          await settle(r.changeId, r.current, { ...expense, amountMinor: amount, currency: form.currency, occurredOn: form.date, payers: [{ memberId: form.from, amountMinor: amount }] }, g);
          return leave(goBack);
        }
        await discardChange(r.changeId);
        throw new Error(r.message ?? t('That could not be saved.'));
      }
      const left = due - amount;
      if (!expense && left <= 0n && r.state === 'synced') wentWell();
      toast(`${expense ? t('Payment changed.') : left > 0n ? t('Recorded. {amount} is still owed.', { amount: formatMoney(left, form.currency) }) : t('Recorded.')}${r.state === 'waiting' ? ` ${keptWords()}` : ''}`);
      leave(goBack);
    });
  };
  // Somebody who was removed can still owe money, or be owed.
  const gone = g.members.filter((m) => !m.active && (m.id === form.from || m.id === form.to || g.debts.some((d) => d.from === m.id || d.to === m.id)));
  const options = [...activeMembers(g), ...gone].map((m) => ({ key: m.id, label: m.id === g.myMemberId ? t(t('You')) : m.name, left: <Face g={g} id={m.id} /> }));
  const who = (id: string, label: string, key: 'from' | 'to') => (
    <Pressable role="button" aria-label={`${label}: ${nameIn(g, id, t('You'))}`} onPress={() => setSheet(key)} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, padding: 14, borderRadius: 22, backgroundColor: pressed ? c.accentSoft : c.surface, borderWidth: 1, borderColor: c.edge })}>
      <Face g={g} id={id} size={56} /><Text variant="small" tone="textMuted">{label}</Text><Row gap={2}><Text variant="strong" numberOfLines={1}>{nameIn(g, id, t('You'))}</Text><Icon name="down" size={15} color={c.textMuted} /></Row>
    </Pressable>
  );
  const target = g.members.find((m) => m.id === form.to);
  return (
    <Page back={back} closes {...(inside ? { still: true, actions: inside.actions } : { kicker: groupTitle(g) })} title={expense ? t('Edit payment') : inside ? t('New transfer') : t('Record a payment')} footer={<Stack gap={8}>{tried && problem ? <ErrorText>{problem}</ErrorText> : null}{expense ? <Button label={t('Save')} busy={busy} onPress={save} /> : <SwipeButton label={t('Record payment')} busy={busy} onDone={() => void save()} />}</Stack>}>
      {inside?.tabs}
      <Row gap={4}>{who(form.from, t('Paid by'), 'from')}<IconButton name="transfer" label={t('Swap who paid')} onPress={() => set({ from: form.to, to: form.from })} />{who(form.to, t('Paid to'), 'to')}</Row>
      <Row gap={6} style={{ backgroundColor: c.surface, borderRadius: 22, paddingHorizontal: 18, borderWidth: 1, borderColor: tried && amount <= 0n ? c.negative : c.edge }}>
        <Pressable role="button" aria-label={t('Currency: {currency}', { currency: form.currency })} onPress={() => setSheet('currency')} hitSlop={10} style={{ minWidth: 26, height: 76, justifyContent: 'center' }}><Text variant="title" role="none" tone="textMuted" style={{ fontSize: 23.3, lineHeight: 30.6 }}>{getCurrency(form.currency).symbol}</Text></Pressable>
        <Input bare aria-label={t('Amount')} value={form.amount} onChangeText={(a) => set({ amount: a })} placeholder="0" inputMode="decimal" number="sum" invalid={tried && amount <= 0n} style={[{ flex: 1, fontSize: 35.9, fontFamily: 'Figtree_700Bold', height: 76, paddingVertical: 0 }, tabular]} />
      </Row>
      {due > 0n ? (
        <View style={{ gap: 4, alignItems: 'center' }}>
          <Text center tone={amount === due ? 'positive' : 'textMuted'} testID="payment-effect">{amount <= 0n ? t('{amount} is owed.', { amount: formatMoney(due, form.currency) }) : amount === due ? t('This settles all of it.') : amount < due ? t('{amount} will still be owed.', { amount: formatMoney(due - amount, form.currency) }) : t('This is {amount} more than what is owed.', { amount: formatMoney(amount - due, form.currency) })}</Text>
          {amount !== due ? <Button kind="plain" small label={t('Use the full {amount}', { amount: formatMoney(due, form.currency) })} onPress={() => set({ amount: amountText(due, form.currency) })} /> : null}
        </View>
      ) : null}
      <Row><DateField label={t('Date')} value={form.date} onChange={(date) => set({ date })} /></Row>
      <Field label={t('Note (optional)')} value={form.notes} onChangeText={(notes) => set({ notes })} maxLength={2000} placeholder={t('Cash, bank transfer…')} />
      {!expense && form.currency === 'INR' && form.from !== form.to && (form.from === g.myMemberId || form.to === g.myMemberId) ? (
        <UpiPay key={form.to} receiving={form.to === g.myMemberId} upiId={form.to === g.myMemberId ? profile?.upiId ?? null : target?.upiId ?? null} name={form.to === g.myMemberId ? profile?.name ?? t('You') : target?.name ?? ''} amountMinor={amount} note={g.hidden ? 'Shared expenses' : g.name} onPaid={save} />
      ) : null}
      <Text variant="small" center tone="textMuted">{t('{payer} paid {payee}{x}.{x2}', { payer, payee, x: amount > 0n ? ` ${formatMoney(amount, form.currency)}` : '', x2: ` ${t('Everyone in {x} will see it. No money moves here.', { x: g.hidden ? t('this balance') : t('the group') })}` })}</Text>
      <PickSheet open={sheet === 'from'} onClose={() => setSheet(null)} title={t('Who paid?')} options={options} value={form.from} onPick={(from) => set({ from, ...(from === form.to ? { to: form.from } : {}) })} />
      <PickSheet open={sheet === 'to'} onClose={() => setSheet(null)} title={t('Who received it?')} options={options} value={form.to} onPick={(to) => set({ to, ...(to === form.from ? { from: form.to } : {}) })} />
      <CurrencySheet open={sheet === 'currency'} value={form.currency} first={[g.currency]} onPick={(currency) => set({ currency })} onClose={() => setSheet(null)} />
    </Page>
  );
}
