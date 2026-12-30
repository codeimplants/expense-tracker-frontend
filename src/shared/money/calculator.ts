import { decimalsOf } from './currency';

interface Fraction { n: bigint; d: bigint }
export type CalcResult = { ok: true; minor: bigint } | { ok: false; reason: 'empty' | 'incomplete' | 'divide_by_zero' | 'negative' | 'too_large' };

const MAX_MINOR = 10n ** 15n;
const normalise = (text: string): string => text.replace(/[*x]/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/[\s,]/g, '');

/** Reads numbers and + − × ÷ in the usual order with exact fractions. There is no eval here. */
function evaluate(tokens: string[]): Fraction | 'incomplete' | 'divide_by_zero' {
  let position = 0;
  const number = (): Fraction | null => {
    const token = tokens[position];
    if (token === undefined || !/^(\d+\.?\d*|\.\d+)$/.test(token)) return null;
    position += 1;
    const [whole = '', fraction = ''] = token.split('.');
    return { n: BigInt(whole + fraction || '0'), d: 10n ** BigInt(fraction.length) };
  };
  const term = (): Fraction | 'incomplete' | 'divide_by_zero' => {
    let left = number();
    if (!left) return 'incomplete';
    while (tokens[position] === '×' || tokens[position] === '÷') {
      const operator = tokens[position++];
      const right = number();
      if (!right) return 'incomplete';
      if (operator === '÷' && right.n === 0n) return 'divide_by_zero';
      left = operator === '×' ? { n: left.n * right.n, d: left.d * right.d } : { n: left.n * right.d, d: left.d * right.n };
    }
    return left;
  };
  let total = term();
  if (typeof total === 'string') return total;
  while (tokens[position] === '+' || tokens[position] === '−') {
    const operator = tokens[position++];
    const right = term();
    if (typeof right === 'string') return right;
    total = { n: total.n * right.d + (operator === '+' ? 1n : -1n) * right.n * total.d, d: total.d * right.d };
  }
  return position === tokens.length ? total : 'incomplete';
}

/** Result in minor units, rounded half up only at the very end. */
export function calculate(expression: string, currency: string): CalcResult {
  const text = normalise(expression);
  if (text === '') return { ok: false, reason: 'empty' };
  const tokens = text.match(/\d+\.?\d*|\.\d+|[+−×÷]/g) ?? [];
  if (tokens.join('') !== text) return { ok: false, reason: 'incomplete' };
  while (tokens.length > 1 && /^[+−×÷]$/.test(tokens[tokens.length - 1]!)) tokens.pop();
  const value = evaluate(tokens);
  if (typeof value === 'string') return { ok: false, reason: value };
  if (value.n < 0n) return { ok: false, reason: 'negative' };
  const scaled = value.n * 10n ** BigInt(decimalsOf(currency));
  const minor = (2n * scaled + value.d) / (2n * value.d);
  return minor > MAX_MINOR ? { ok: false, reason: 'too_large' } : { ok: true, minor };
}

export const hasOperator = (expression: string): boolean => /[+−×÷]/.test(normalise(expression));
