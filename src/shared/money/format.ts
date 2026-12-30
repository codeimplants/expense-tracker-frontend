import { decimalsOf, getCurrency, MoneyError } from './currency';

const pow10 = (n: number) => 10n ** BigInt(n);

/** "1234.5" -> 123450n for a 2-decimal currency. Rejects more decimals than the currency has. */
export function parseAmount(text: string, currency: string): bigint {
  const decimals = decimalsOf(currency);
  const clean = text.replace(/[\s,]/g, '');
  const m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(clean);
  if (!m || (!m[2] && !m[3])) throw new MoneyError('bad_amount', 'Enter a number.');
  const fraction = m[3] ?? '';
  if (fraction.length > decimals) {
    throw new MoneyError(
      'bad_amount',
      decimals === 0
        ? `${currency} has no decimal places.`
        : `${currency} has only ${decimals} decimal places.`,
    );
  }
  const whole = m[2] || '0';
  if (whole.length > 13) throw new MoneyError('bad_amount', 'That amount is too large.');
  const minor = BigInt(whole) * pow10(decimals) + BigInt(fraction.padEnd(decimals, '0') || '0');
  return m[1] ? -minor : minor;
}

export function tryParseAmount(text: string, currency: string): bigint | null {
  try {
    return parseAmount(text, currency);
  } catch {
    return null;
  }
}

/** 123450n -> "1234.50". Used for form fields and CSV. */
export function toDecimalString(minor: bigint, currency: string): string {
  const decimals = decimalsOf(currency);
  const sign = minor < 0n ? '-' : '';
  const abs = minor < 0n ? -minor : minor;
  if (decimals === 0) return `${sign}${abs}`;
  const digits = abs.toString().padStart(decimals + 1, '0');
  return `${sign}${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
}

function groupDigits(whole: string, indian: boolean): string {
  if (!indian) return whole.replace(/\B(?=(\d{3})+$)/g, ',');
  if (whole.length <= 3) return whole;
  return `${whole.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',')},${whole.slice(-3)}`;
}

/** Exact display text, without decimals for whole amounts. Never goes through floating point. */
export function formatMoney(minor: bigint, currency: string, opts: { sign?: boolean } = {}): string {
  const c = getCurrency(currency);
  const abs = minor < 0n ? -minor : minor;
  const [whole = '0', fraction] = toDecimalString(abs, currency).split('.');
  const number = groupDigits(whole, currency === 'INR') + (fraction && /[1-9]/.test(fraction) ? `.${fraction}` : '');
  const gap = /[A-Za-z.]$/.test(c.symbol) ? '\u00a0' : '';
  const sign = minor < 0n ? '−' : opts.sign && minor > 0n ? '+' : '';
  return `${sign}${c.symbol}${gap}${number}`;
}

/** Fixed-point text helper for percentages (2 places) and shares (3 places). */
export function parseFixed(text: string, places: number): bigint | null {
  const m = /^(\d{1,9})?(?:\.(\d*))?$/.exec(text.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const f = m[2] ?? '';
  if (f.length > places) return null;
  return BigInt(m[1] || '0') * pow10(places) + BigInt(f.padEnd(places, '0') || '0');
}

export function formatFixed(value: bigint, places: number): string {
  const digits = value.toString().padStart(places + 1, '0');
  const f = digits.slice(-places).replace(/0+$/, '');
  return digits.slice(0, -places) + (f ? `.${f}` : '');
}
