import { allocate, type Shares } from './allocate';
import { MoneyError } from './currency';

export const SPLIT_TYPES = ['equal', 'exact', 'percent', 'shares', 'adjustment', 'itemized'] as const;
export type SplitType = (typeof SPLIT_TYPES)[number];
export const ITEM_KINDS = ['item', 'tax', 'tip', 'discount'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export interface SplitInput {
  memberId: string;
  /** Minor units, hundredths of a percent, or thousandths of a share, depending on the split type. */
  inputValue: bigint | null;
}
export interface SplitItem {
  kind: ItemKind;
  amountMinor: bigint;
  members: { memberId: string; weight: bigint }[];
}
/** Tip or tax added on top of a split that is not itemized. */
export interface ExtraPart {
  kind: 'tip' | 'tax';
  amountMinor: bigint;
  /** Shared evenly by everyone in the split, or in proportion to what each person had. */
  mode: 'even' | 'proportional';
}
export interface SplitRequest {
  totalMinor: bigint;
  splitType: SplitType;
  seed: string;
  people: readonly SplitInput[];
  items?: readonly SplitItem[];
  /** Included in `totalMinor`. */
  parts?: readonly ExtraPart[];
}

const sum = (values: Iterable<bigint>) => {
  let s = 0n;
  for (const v of values) s += v;
  return s;
};

export const PERCENT_TOTAL = 10000n;

export function itemsTotal(items: readonly Pick<SplitItem, 'kind' | 'amountMinor'>[]): bigint {
  return sum(items.map((i) => (i.kind === 'discount' ? -i.amountMinor : i.amountMinor)));
}

export const partsTotal = (parts: readonly Pick<ExtraPart, 'amountMinor'>[]): bigint => sum(parts.map((p) => p.amountMinor));

/** What is still to be assigned: positive is left over, negative is too much. Null when it does not apply. */
export function leftToAssign(req: Omit<SplitRequest, 'seed'>): bigint | null {
  const inputs = sum(req.people.map((p) => p.inputValue ?? 0n));
  if (req.splitType === 'exact') return req.totalMinor - partsTotal(req.parts ?? []) - inputs;
  if (req.splitType === 'percent') return PERCENT_TOTAL - inputs;
  if (req.splitType === 'itemized') return req.totalMinor - itemsTotal(req.items ?? []);
  return null;
}

/** 33/33/33 and similar: equal whole percentages that cannot reach 100. */
export function looksLikeEqualPercent(people: readonly SplitInput[]): boolean {
  const first = people[0]?.inputValue;
  if (people.length < 2 || !first) return false;
  if (!people.every((p) => p.inputValue === first)) return false;
  const total = first * BigInt(people.length);
  const gap = total > PERCENT_TOTAL ? total - PERCENT_TOTAL : PERCENT_TOTAL - total;
  return gap > 0n && gap <= BigInt(people.length) * 100n;
}

export function computeShares(req: SplitRequest): Shares {
  const parts = req.parts ?? [];
  if (parts.length === 0) return baseShares(req);
  if (req.splitType === 'itemized') throw new MoneyError('parts_too_big', 'Add tip and tax as items on an itemized bill.');
  if (parts.some((p) => p.amountMinor < 0n)) throw new MoneyError('bad_amount', 'Tip and tax cannot be negative.');
  const base = req.totalMinor - partsTotal(parts);
  if (base <= 0n) throw new MoneyError('parts_too_big', 'Tip and tax are more than the total.');
  const shares = baseShares({ ...req, totalMinor: base });
  const weighted = req.splitType === 'shares' || req.splitType === 'exact' || req.splitType === 'percent';
  const joined = new Set(req.people.filter((p) => !weighted || (p.inputValue ?? 0n) > 0n).map((p) => p.memberId));
  const result: Shares = new Map(shares);
  for (const part of parts) {
    const weights = [...shares].map(([id, v]) => ({ id, weight: part.mode === 'even' ? (joined.has(id) ? 1n : 0n) : v }));
    for (const [id, v] of allocate(part.amountMinor, weights, req.seed)) result.set(id, result.get(id)! + v);
  }
  return result;
}

/** Amounts somebody typed stay as they are. Everyone else shares what is left. */
export function refill(totalMinor: bigint, rows: readonly { memberId: string; amountMinor: bigint; locked: boolean }[], seed: string): Shares {
  const free = rows.filter((r) => !r.locked);
  const left = totalMinor - sum(rows.filter((r) => r.locked).map((r) => r.amountMinor));
  const filled = left >= 0n && free.length ? allocate(left, free.map((r) => ({ id: r.memberId, weight: 1n })), seed) : new Map<string, bigint>();
  return new Map(rows.map((r) => [r.memberId, r.locked ? r.amountMinor : filled.get(r.memberId) ?? 0n]));
}

function baseShares(req: SplitRequest): Shares {
  const { totalMinor, seed, people } = req;
  if (totalMinor <= 0n) throw new MoneyError('bad_amount', 'Enter an amount above zero.');
  const value = (p: SplitInput) => p.inputValue ?? 0n;

  switch (req.splitType) {
    case 'equal':
      return allocate(totalMinor, people.map((p) => ({ id: p.memberId, weight: 1n })), seed);

    case 'exact': {
      if (people.length === 0) throw new MoneyError('no_people', 'Choose at least one person.');
      if (people.some((p) => value(p) < 0n)) throw new MoneyError('negative_share', 'A share cannot be negative.');
      const difference = totalMinor - sum(people.map(value));
      if (difference !== 0n) throw new MoneyError('exact_mismatch', 'The amounts must add up to the total.', difference);
      return new Map(people.map((p) => [p.memberId, value(p)]));
    }

    case 'percent': {
      const difference = PERCENT_TOTAL - sum(people.map(value));
      if (difference !== 0n) throw new MoneyError('percent_mismatch', 'The percentages must add up to exactly 100.', difference);
      return allocate(totalMinor, people.map((p) => ({ id: p.memberId, weight: value(p) })), seed);
    }

    case 'shares':
      return allocate(totalMinor, people.map((p) => ({ id: p.memberId, weight: value(p) })), seed);

    case 'adjustment': {
      const rest = totalMinor - sum(people.map(value));
      if (rest < 0n) throw new MoneyError('adjustment_too_big', 'The adjustments are more than the total.', rest);
      const base = allocate(rest, people.map((p) => ({ id: p.memberId, weight: 1n })), seed);
      const result: Shares = new Map(people.map((p) => [p.memberId, base.get(p.memberId)! + value(p)]));
      if ([...result.values()].some((v) => v < 0n)) {
        throw new MoneyError('negative_share', 'That adjustment would make someone’s share negative.');
      }
      return result;
    }

    case 'itemized':
      return computeItemized(req);
  }
}

function computeItemized({ totalMinor, seed, people, items = [] }: SplitRequest): Shares {
  if (items.some((i) => i.amountMinor < 0n)) throw new MoneyError('bad_amount', 'An item cannot be negative.');
  const difference = totalMinor - itemsTotal(items);
  if (difference !== 0n) throw new MoneyError('items_mismatch', 'The items must add up to the total.', difference);

  const subtotal: Shares = new Map();
  for (const item of items) {
    if (item.kind !== 'item') continue;
    if (item.members.length === 0) throw new MoneyError('item_without_people', 'Choose who had each item.');
    const parts = allocate(item.amountMinor, item.members.map((m) => ({ id: m.memberId, weight: m.weight })), seed);
    for (const [id, amount] of parts) subtotal.set(id, (subtotal.get(id) ?? 0n) + amount);
  }
  const weights = [...subtotal].map(([id, weight]) => ({ id, weight }));
  const result: Shares = new Map(subtotal);
  for (const kind of ['tax', 'tip', 'discount'] as const) {
    const amount = sum(items.filter((i) => i.kind === kind).map((i) => i.amountMinor));
    if (amount === 0n) continue;
    for (const [id, part] of allocate(amount, weights, seed)) {
      result.set(id, result.get(id)! + (kind === 'discount' ? -part : part));
    }
  }
  if ([...result.values()].some((v) => v < 0n)) {
    throw new MoneyError('negative_share', 'The discount is more than the items.');
  }
  for (const p of people) if (!result.has(p.memberId)) result.set(p.memberId, 0n);
  return result;
}
