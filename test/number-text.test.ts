import { expect, it } from 'vitest';
import { numberText } from '../src/ui/number-text';

it('leaves letters out of numbers', () => expect(['12a3', 'abc', '₹1,250.50'].map((v) => numberText(v, 'decimal'))).toEqual(['123', '', '1,250.50']));
it('keeps one decimal point', () => expect(numberText('1.2.3', 'decimal')).toBe('1.23'));
it('still takes a small sum', () => expect(numberText('120.5+80x*2.5', 'sum')).toBe('120.5+80*2.5'));
it('takes one sign at the start', () => expect(['-5', '+5-3', 'a-2'].map((v) => numberText(v, 'signed'))).toEqual(['-5', '+53', '-2']));
it('takes only what a phone number or a code has', () => expect([numberText('+91 98765-43210x', 'phone'), numberText('12 34-5.6', 'whole')]).toEqual(['+91 98765-43210', '123456']));
it('reads Indian digits', () => expect([numberText('१२३', 'decimal'), numberText('૪૫૬', 'whole')]).toEqual(['123', '456']));
