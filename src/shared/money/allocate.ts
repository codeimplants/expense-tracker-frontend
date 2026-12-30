import { decimalsOf, MoneyError } from './currency';

export interface Weight {
  id: string;
  weight: bigint;
}
export type Shares = Map<string, bigint>;

export const compareIds = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function seedOffset(seed: string, count: number): number {
  const hex = seed.replace(/[^0-9a-fA-F]/g, '').slice(-8);
  return Number(BigInt(`0x${hex || '0'}`) % BigInt(count));
}

/** Largest remainder. Ties go round the members, starting at a place taken from the expense ID. */
export function allocate(total: bigint, weights: readonly Weight[], seed: string): Shares {
  if (weights.length === 0) throw new MoneyError('no_people', 'Choose at least one person.');
  if (total < 0n) throw new MoneyError('bad_amount', 'The amount cannot be negative.');
  const sorted = [...weights].sort((x, y) => compareIds(x.id, y.id));
  if (new Set(sorted.map((w) => w.id)).size !== sorted.length) {
    throw new MoneyError('bad_weights', 'The same person appears twice.');
  }
  if (sorted.some((w) => w.weight < 0n)) throw new MoneyError('bad_weights', 'A share cannot be negative.');
  const totalWeight = sorted.reduce((s, w) => s + w.weight, 0n);
  if (totalWeight === 0n) {
    if (total === 0n) return new Map(sorted.map((w) => [w.id, 0n]));
    throw new MoneyError('bad_weights', 'At least one share must be more than zero.');
  }
  const n = sorted.length;
  const start = seedOffset(seed, n);
  const rows = sorted.map((w, index) => ({
    id: w.id,
    amount: (total * w.weight) / totalWeight,
    remainder: (total * w.weight) % totalWeight,
    turn: (index - start + n) % n,
  }));
  let left = total - rows.reduce((s, r) => s + r.amount, 0n);
  const order = [...rows].sort((x, y) =>
    x.remainder === y.remainder ? x.turn - y.turn : x.remainder > y.remainder ? -1 : 1,
  );
  for (const row of order) {
    if (left === 0n) break;
    row.amount += 1n;
    left -= 1n;
  }
  return new Map(rows.map((r) => [r.id, r.amount]));
}

const RATE = /^(\d{1,12})(?:\.(\d{1,12}))?$/;

export function isRate(rate: string): boolean {
  return RATE.test(rate) && /[1-9]/.test(rate);
}

/** Half-up conversion. `rate` is target-currency units for 1 unit of the source currency. */
export function convertMinor(amount: bigint, from: string, to: string, rate: string | null | undefined): bigint {
  if (rate == null || rate === '') {
    throw new MoneyError('missing_rate', `Enter a rate to convert ${from} to ${to}.`);
  }
  const m = RATE.exec(rate);
  if (!m || !isRate(rate)) throw new MoneyError('bad_rate', 'Enter a rate above zero, such as 83.125.');
  const fraction = m[2] ?? '';
  const numerator = amount * BigInt(m[1] + fraction) * 10n ** BigInt(decimalsOf(to));
  const denominator = 10n ** BigInt(fraction.length + decimalsOf(from));
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/** Decimal-string division for cross rates, without floating point. Keeps about 8 significant digits. */
export function divideRates(top: string, bottom: string): string {
  const parse = (r: string) => {
    const [w = '0', f = ''] = r.split('.');
    return { n: BigInt(w + f), scale: f.length };
  };
  if (!isRate(top) || !isRate(bottom)) throw new MoneyError('bad_rate', 'The rate must be above zero.');
  const a = parse(top);
  const b = parse(bottom);
  const places = 12;
  const num = a.n * 10n ** BigInt(b.scale + places);
  const den = b.n * 10n ** BigInt(a.scale);
  const q = ((num * 2n + den) / (den * 2n)).toString().padStart(places + 1, '0');
  const whole = q.slice(0, -places);
  const firstDigit = q.replace(/^0+/, '');
  const keep = Math.min(places, Math.max(4, places - Math.max(0, firstDigit.length - 8)));
  const fraction = q.slice(-places).slice(0, keep).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}
