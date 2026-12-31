import { guessCategory, isBuiltInCategory, uuidv7, type DefaultSplit, type Expense, type Frequency, type Group, type Member, type SaveExpense } from '@app/contract';
import {
  calculate, computeShares, convertMinor, formatFixed, formatMoney, hasOperator, itemsTotal, leftToAssign, looksLikeEqualPercent, MoneyError, parseFixed, partsTotal, toDecimalString, tryParseAmount,
  type ExtraPart, type ItemKind, type SplitInput, type SplitItem, type SplitType,
} from '@app/money';
import { t } from '@/i18n';
import { fromServer } from '@/i18n/server';

export interface ItemDraft {
  id: string;
  name: string;
  kind: ItemKind;
  amount: string;
  people: Record<string, string>;
}
/** Tip or tax on top of a split that is not by item. */
export interface ExtraDraft {
  kind: ExtraPart['kind'];
  amount: string;
  mode: ExtraPart['mode'];
}
export interface Repeat {
  frequency: Frequency;
  /** 2 with `weekly` is every two weeks. */
  interval: number;
  untilOn: string | null;
  maxCount: number | null;
}
type TypedSplit = 'exact' | 'percent' | 'shares' | 'adjustment';
/** An amount somebody typed. It can be a sum, such as 120+45. */
export function readAmount(text: string | undefined, currency: string): bigint | null {
  if (!text?.trim()) return null;
  if (!hasOperator(text)) return tryParseAmount(text, currency);
  const r = calculate(text, currency);
  return r.ok ? r.minor : null;
}
export interface ExpenseForm {
  id: string;
  groupId: string;
  baseVersion: number | null;
  /** Income is money the group received, such as a refund: "payers" are who got it. */
  kind: 'expense' | 'income';
  description: string;
  /** Left empty, the total comes from the items or from what each person had. */
  amount: string;
  currency: string;
  categoryId: string | null;
  /** The user picked the category, so stop guessing. */
  categoryChosen: boolean;
  occurredOn: string;
  notes: string;
  /** The text beside each payer. It only matters when several people paid. */
  payers: Record<string, string>;
  severalPayers: boolean;
  split: SplitType;
  included: string[];
  text: Record<TypedSplit, Record<string, string>>;
  /** In an exact split, the people whose amount was worked out. They share what is left when the total changes. */
  filled: string[];
  extras: ExtraDraft[];
  items: ItemDraft[];
  rate: { rate: string; date: string; source: string } | null;
  repeat: Repeat | null;
  batchId: string | null;
  importKey: string | null;
}
/** Where a rate came from when a person typed it. */
export const TYPED_RATE = 'you';

const PLACES = { percent: 2, shares: 3 } as const;
export const blankItem = (kind: ItemKind = 'item', people: string[] = []): ItemDraft => ({ id: uuidv7(), name: kind === 'item' ? '' : t({ tax: 'Tax', tip: 'Tip', discount: 'Discount' }[kind]), kind, amount: '', people: Object.fromEntries(people.map((p) => [p, '1'])) });

export function newForm(group: Group, today: string, id = uuidv7()): ExpenseForm {
  const active = group.members.filter((m) => m.active);
  const form: ExpenseForm = {
    id, groupId: group.id, baseVersion: null, kind: 'expense', description: '', amount: '', currency: group.currency, categoryId: null, categoryChosen: false, occurredOn: today, notes: '',
    payers: { [group.myMemberId]: '' }, severalPayers: false, split: 'equal', included: active.map((m) => m.id), text: { exact: {}, percent: {}, adjustment: {}, shares: Object.fromEntries(active.map((m) => [m.id, formatFixed(BigInt(m.defaultWeight), 3)])) },
    filled: [], extras: [], items: [], rate: null, repeat: null, batchId: null, importKey: null,
  };
  return applyDefault(form, group.defaultSplit, active);
}

function applyDefault(form: ExpenseForm, split: DefaultSplit | null, active: readonly Member[]): ExpenseForm {
  if (!split || split.people.some((p) => !active.some((m) => m.id === p.memberId))) return form;
  if (split.splitType === 'equal') return { ...form, included: split.people.map((p) => p.memberId) };
  return { ...form, split: split.splitType, text: { ...form.text, [split.splitType]: Object.fromEntries(split.people.map((p) => [p.memberId, formatFixed(p.inputValue, PLACES[split.splitType as 'percent'])])) } };
}

/** Opens a saved expense with the split method and inputs it was made with. */
export function formFromExpense(e: Omit<Expense, 'version'> & { version: number | null }, group: Group): ExpenseForm {
  const base = newForm({ ...group, defaultSplit: null }, e.occurredOn, e.id);
  const values = (f: (v: bigint) => string) => Object.fromEntries(e.shares.filter((s) => s.inputValue !== null && s.inputValue !== 0n).map((s) => [s.memberId, f(s.inputValue!)]));
  const text = { ...base.text };
  if (e.splitType === 'exact' || e.splitType === 'adjustment') text[e.splitType] = values((v) => toDecimalString(v, e.currency));
  if (e.splitType === 'percent' || e.splitType === 'shares') text[e.splitType] = values((v) => formatFixed(v, PLACES[e.splitType as 'percent']));
  const typed = e.splitType === 'exact' && e.shares.some((s) => s.locked);
  return {
    ...base, baseVersion: e.version, kind: e.kind === 'income' ? 'income' : 'expense', description: e.description, amount: e.entryMode === 'parts' ? '' : toDecimalString(e.amountMinor, e.currency),
    filled: typed ? e.shares.filter((s) => !s.locked).map((s) => s.memberId) : [], extras: e.parts.map((p) => ({ kind: p.kind, mode: p.mode, amount: toDecimalString(p.amountMinor, e.currency) })), batchId: e.batchId, importKey: e.importKey, currency: e.currency, categoryId: e.categoryId, categoryChosen: e.categoryId !== null,
    notes: e.notes ?? '', payers: Object.fromEntries(e.payers.map((p) => [p.memberId, toDecimalString(p.amountMinor, e.currency)])), severalPayers: e.payers.length > 1, split: e.splitType, included: e.shares.map((s) => s.memberId), text,
    items: e.items.map((i) => ({ id: i.id, name: i.name, kind: i.kind, amount: toDecimalString(i.amountMinor, e.currency), people: Object.fromEntries(i.members.map((m) => [m.memberId, m.weight.toString()])) })),
    rate: e.rate ? { rate: e.rate, date: e.rateDate ?? e.occurredOn, source: e.rateSource ?? '' } : null,
  };
}

/** Moving a new expense to another group keeps what was typed and starts the people again. */
export function changeGroup(form: ExpenseForm, group: Group): ExpenseForm {
  const fresh = newForm(group, form.occurredOn, form.id);
  // A category that belongs to the other group has no meaning here.
  const keep = !form.categoryId || isBuiltInCategory(form.categoryId) || group.categories.some((c) => c.id === form.categoryId);
  return { ...fresh, kind: form.kind, description: form.description, amount: form.amount, extras: form.extras, notes: form.notes, categoryId: keep ? form.categoryId : null, categoryChosen: keep && form.categoryChosen, repeat: form.repeat };
}

export const withGuess = (form: ExpenseForm, memory: Record<string, string>): ExpenseForm => (form.categoryChosen ? form : { ...form, categoryId: guessCategory(form.description, memory) });

export interface FormResult {
  total: bigint | null;
  shares: Map<string, bigint> | null;
  /** What is still to assign, in words. Null when it all adds up or does not apply. */
  left: { text: string; over: boolean } | null;
  payersLeft: { text: string; over: boolean } | null;
  offerEqual: boolean;
  itemsTotal: bigint;
  /** The first thing to fix, in plain language. */
  problem: { field: 'description' | 'amount' | 'payers' | 'split' | 'rate'; message: string } | null;
  expense: SaveExpense | null;
  convertedText: string | null;
}

const gap = (value: bigint, format: (v: bigint) => string) => (value === 0n ? null : value > 0n ? { text: t('{amount} left to assign', { amount: format(value) }), over: false } : { text: t('{amount} too much', { amount: format(-value) }), over: true });

export function evaluate(form: ExpenseForm, group: Group): FormResult {
  const { currency, split } = form;
  const money = (v: bigint) => formatMoney(v, currency);
  const known = new Set(group.members.map((m) => m.id));
  const items: SplitItem[] = [];
  let badItem = false;
  for (const i of form.items) {
    const amountMinor = i.amount.trim() ? readAmount(i.amount, currency) : 0n;
    if (amountMinor === null || amountMinor < 0n) { badItem = true; continue; }
    items.push({ kind: i.kind, amountMinor, members: i.kind === 'item' ? Object.entries(i.people).filter(([id]) => known.has(id)).map(([memberId, w]) => ({ memberId, weight: BigInt(w) })) : [] });
  }
  const sum = itemsTotal(items);
  const parts: ExtraPart[] = [];
  let badPart = false;
  if (split !== 'itemized') {
    for (const x of form.extras) {
      if (!x.amount.trim()) continue;
      const amountMinor = readAmount(x.amount, currency);
      if (amountMinor === null || amountMinor < 0n) badPart = true;
      else if (amountMinor > 0n) parts.push({ kind: x.kind, mode: x.mode, amountMinor });
    }
  }

  const people: SplitInput[] = [];
  let badInput: string | null = null;
  if (split === 'equal') for (const id of form.included) people.push({ memberId: id, inputValue: 1n });
  else if (split === 'itemized') for (const id of new Set(items.flatMap((i) => i.members.map((m) => m.memberId)))) people.push({ memberId: id, inputValue: null });
  else {
    for (const m of group.members) {
      const text = (form.text[split][m.id] ?? '').trim();
      if (split === 'adjustment' ? !form.included.includes(m.id) : !text) continue;
      const v = split === 'exact' ? readAmount(text, currency) : split === 'adjustment' ? (text ? tryParseAmount(text, currency) : 0n) : parseFixed(text, PLACES[split]);
      if (v === null) badInput = t('Check the number for {name}.', { name: m.name });
      else if (v !== 0n || split === 'adjustment') people.push({ memberId: m.id, inputValue: v });
    }
  }

  // With no total typed, it is what the items or the people's amounts add up to.
  const had = split === 'exact' ? people.reduce((s, p) => s + (p.inputValue ?? 0n), 0n) : 0n;
  const fromParts = split === 'exact' && !form.amount.trim() && had > 0n;
  const total = form.amount.trim() ? readAmount(form.amount, currency) : split === 'itemized' && sum > 0n ? sum : fromParts ? had + partsTotal(parts) : null;

  let left: FormResult['left'] = null;
  const remaining = leftToAssign({ totalMinor: total ?? 0n, splitType: split, people, items, parts });
  if (remaining !== null && (total !== null || split === 'percent')) left = gap(remaining, split === 'percent' ? (v) => `${formatFixed(v, 2)}%` : money);

  const payerIds = form.severalPayers ? Object.keys(form.payers).filter((id) => form.payers[id]?.trim()) : Object.keys(form.payers).slice(0, 1);
  const payers = payerIds.map((memberId) => ({ memberId, amountMinor: !form.severalPayers ? (total ?? 0n) : readAmount(form.payers[memberId] || '0', currency) ?? -1n }));
  const payersLeft = form.severalPayers && total !== null && payers.every((p) => p.amountMinor >= 0n) ? gap(total - payers.reduce((s, p) => s + p.amountMinor, 0n), money) : null;

  let shares: Map<string, bigint> | null = null;
  let problem: FormResult['problem'] = null;
  const fail = (field: NonNullable<FormResult['problem']>['field'], message: string) => { problem ??= { field, message }; };
  if (!form.description.trim()) fail('description', t('Add a description.'));
  if (total === null) fail('amount', form.amount.trim() ? t('Enter a valid {currency} amount.', { currency }) : t('Enter an amount.'));
  else if (total <= 0n) fail('amount', t('Enter an amount above zero.'));
  const income = form.kind === 'income';
  if (!payerIds.length) fail('payers', t(form.severalPayers ? (income ? 'Enter what each person received.' : 'Enter what each person paid.') : income ? 'Choose who received it.' : 'Choose who paid.'));
  else if (payers.some((p) => p.amountMinor < 0n)) fail('payers', t(income ? 'Check the amounts received.' : 'Check the amounts paid.'));
  else if (payersLeft) fail('payers', t(income ? 'The amounts received must equal the total: {left}.' : 'The amounts paid must equal the total: {left}.', { left: payersLeft.text }));
  if (badPart) fail('split', t('Check the tip or tax.'));
  if (badInput) fail('split', badInput);
  if (badItem && split === 'itemized') fail('split', t('Check the item amounts.'));
  if (total !== null && total > 0n && !badInput && !badPart && !(badItem && split === 'itemized')) {
    try {
      shares = computeShares({ totalMinor: total, splitType: split, seed: form.id, people, items, parts });
    } catch (e) {
      if (!(e instanceof MoneyError)) throw e;
      fail('split', left ? t('The split does not match the total: {left}.', { left: left.text }) : fromServer(e.message));
    }
  }
  let convertedText: string | null = null;
  if (form.rate && currency !== group.currency) {
    try {
      if (total !== null) convertedText = formatMoney(convertMinor(total, currency, group.currency, form.rate.rate), group.currency);
    } catch (e) {
      fail('rate', e instanceof Error ? fromServer(e.message) : t('Check the rate.'));
    }
  }

  const rate = currency !== group.currency ? form.rate : null;
  const expense: SaveExpense | null = problem || !shares || total === null ? null : {
    id: form.id, groupId: form.groupId, kind: form.kind, description: form.description.trim(), categoryId: form.categoryId, amountMinor: total, currency,
    rate: rate?.rate ?? null, rateDate: rate?.date ?? null, rateSource: rate?.source || null, splitType: split, occurredOn: form.occurredOn, notes: form.notes.trim() || null,
    payers: payers.filter((p) => p.amountMinor > 0n), items: split === 'itemized' ? form.items.map((i, n) => ({ id: i.id, name: i.name.trim() || t('Item'), ...items[n]! })).filter((i) => i.amountMinor > 0n) : [],
    shares: [...shares].map(([memberId, amountMinor]) => ({ memberId, amountMinor, inputValue: people.find((p) => p.memberId === memberId)?.inputValue ?? null, locked: split === 'exact' && !form.filled.includes(memberId) })),
    parts, entryMode: fromParts ? 'parts' : 'total', batchId: form.batchId, importKey: form.importKey, baseVersion: form.baseVersion,
  };
  return { total, shares, left, payersLeft, offerEqual: split === 'percent' && looksLikeEqualPercent(people), itemsTotal: sum, problem, expense, convertedText };
}

/** Shares what is left equally between the people who have not been given an amount by hand. */
export function fillRest(form: ExpenseForm, group: Group): ExpenseForm {
  if (form.split !== 'exact' && form.split !== 'percent') return form;
  const kind = form.split;
  const extra = kind === 'exact' ? form.extras.reduce((s, x) => s + (readAmount(x.amount, form.currency) ?? 0n), 0n) : 0n;
  const total = kind === 'percent' ? 10000n : (readAmount(form.amount, form.currency) ?? 0n) - extra;
  if (total <= 0n) return form;
  const read = (t: string | undefined) => (!t?.trim() ? 0n : (kind === 'exact' ? readAmount(t, form.currency) : parseFixed(t, 2)) ?? 0n);
  const active = group.members.filter((m) => m.active);
  const free = (m: Member) => !form.text[kind][m.id]?.trim() || (kind === 'exact' && form.filled.includes(m.id));
  const empty = active.filter(free);
  const rest = total - group.members.filter((m) => !free(m)).reduce((s, m) => s + read(form.text[kind][m.id]), 0n);
  if (!empty.length || rest <= 0n) return form;
  const parts = computeShares({ totalMinor: rest, splitType: 'equal', seed: form.id, people: empty.map((m) => ({ memberId: m.id, inputValue: 1n })) });
  const text = { ...form.text[kind] };
  for (const [id, v] of parts) text[id] = kind === 'exact' ? toDecimalString(v, form.currency) : formatFixed(v, 2);
  return { ...form, text: { ...form.text, [kind]: text }, filled: kind === 'exact' ? empty.map((m) => m.id) : form.filled };
}
/** A new total keeps the amounts that were typed, and shares the rest again. */
export function withAmount(form: ExpenseForm, group: Group, amount: string): ExpenseForm {
  const next = { ...form, amount };
  return form.split === 'exact' && form.filled.length ? fillRest(next, group) : next;
}

/** The split to remember for a group, when its method does not depend on one bill's amounts. */
export function toDefaultSplit(form: ExpenseForm): DefaultSplit | null {
  if (form.split === 'equal') return { splitType: 'equal', people: form.included.map((memberId) => ({ memberId, inputValue: 1n })) };
  if (form.split !== 'percent' && form.split !== 'shares') return null;
  const split = form.split;
  const people = Object.entries(form.text[split]).flatMap(([memberId, t]) => { const inputValue = parseFixed(t, PLACES[split]); return inputValue ? [{ memberId, inputValue }] : []; });
  return people.length ? { splitType: split, people } : null;
}
